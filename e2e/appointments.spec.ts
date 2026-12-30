import { APIRequestContext, expect, request, test } from '@playwright/test';

// D-028 on the built app: the operator books an appointment for now on the Programări screen
// (DS-011), the client types its code at the kiosk, and the next call brings that ticket before
// one taken earlier. The passwords come from the environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
const OPERATOR = { email: 'operator@bonuri.test', password: process.env.SEED_OPERATOR_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'O';
const SERVICE_NAME = 'Serviciu programări E2E';
const COUNTER_NAME = `Ghișeu programări E2E ${Date.now()}`;

let admin: APIRequestContext;
let counterId: string;
let serviceId: string;

async function ok<T>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  expect(response.ok(), `${response.url()} answered ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/** The test's service, created on the first run and opened again on the next ones. */
async function testService(): Promise<string> {
  const all = await ok<{ id: string; letter: string; active: boolean }[]>(await admin.get('/api/admin/services'));
  const found = all.find((service) => service.letter === LETTER);
  if (!found) {
    const body = { letter: LETTER, name: SERVICE_NAME, initialDurationSec: 300 };
    return (await ok<{ id: string }>(await admin.post('/api/admin/services', { data: body }))).id;
  }
  if (!found.active) await ok(await admin.patch(`/api/admin/services/${found.id}`, { data: { active: true } }));
  return found.id;
}

test.beforeAll(async ({ baseURL }) => {
  if (!ADMIN.password || !OPERATOR.password) {
    throw new Error('SEED_ADMIN_PASSWORD or SEED_OPERATOR_PASSWORD is missing: seed the accounts first (see README).');
  }
  admin = await request.newContext({ baseURL });
  await ok(await admin.post('/api/auth/login', { data: ADMIN }));
  serviceId = await testService();
  counterId = (await ok<{ id: string }>(await admin.post('/api/admin/counters', { data: { name: COUNTER_NAME } }))).id;
  await ok(await admin.put(`/api/admin/counters/${counterId}/services`, { data: { serviceIds: [serviceId] } }));
  // Serves what an earlier local run left waiting today, so this run starts from an empty queue.
  await ok(await admin.put('/api/console/counter', { data: { counterId } }));
  while ((await admin.post('/api/console/call')).ok()) {
    await ok(await admin.post('/api/console/start'));
    await ok(await admin.post('/api/console/finish'));
  }
});

test.afterAll(async () => {
  await admin.patch(`/api/admin/counters/${counterId}`, { data: { active: false } });
  await admin.dispose();
});

test('staff book an appointment, the client types its code at the kiosk, and is called before an earlier ticket', async ({ page, baseURL }) => {
  const client = await request.newContext({ baseURL });
  await ok(await client.post('/api/tickets', { data: { serviceId } }));
  await client.dispose();

  await page.goto('/cont');
  await page.getByLabel('Email').fill(OPERATOR.email);
  await page.getByLabel('Parolă').fill(OPERATOR.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.getByRole('button', { name: COUNTER_NAME }).click();
  await page.getByRole('button', { name: 'Programări', exact: true }).click();

  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  await page.getByLabel('Serviciul').selectOption({ label: `${LETTER} · ${SERVICE_NAME}` });
  await page.getByLabel('De la').fill(now);
  await page.getByLabel('Până la').fill('23:59');
  await page.getByRole('button', { name: 'Adaugă programarea' }).click();
  const code = (await page.getByRole('status').getByText(/^[0-9A-F]{3} [0-9A-F]{3}$/).textContent()) ?? '';

  const kiosk = await page.context().newPage();
  await kiosk.goto('/chiosc');
  await kiosk.getByRole('button', { name: /Am programare/ }).click();
  await kiosk.getByLabel(/Codul programării/).fill(code);
  await kiosk.getByRole('button', { name: 'Ia bonul' }).click();
  const ticket = (await kiosk.getByText(new RegExp(`^${LETTER}\\d{3}$`)).textContent()) ?? '';

  await expect(page.getByRole('listitem').filter({ hasText: code })).toContainText(`bonul ${ticket}`);
  await page.getByRole('button', { name: 'Consola ghișeului' }).click();
  await page.getByRole('button', { name: 'Cheamă următorul' }).click();
  await expect(page.getByText(ticket, { exact: true })).toBeVisible();
});
