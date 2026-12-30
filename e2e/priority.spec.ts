import { APIRequestContext, expect, request, test } from '@playwright/test';

// D-026 on the built app: a client takes two tickets, the operator marks the second one urgent
// in the console's "Bon prioritar" panel (DS-009), and the next call brings that one first.
// The passwords come from the environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
const OPERATOR = { email: 'operator@bonuri.test', password: process.env.SEED_OPERATOR_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'P';
const COUNTER_NAME = `Ghișeu prioritar E2E ${Date.now()}`;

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
    const body = { letter: LETTER, name: 'Serviciu prioritar E2E', initialDurationSec: 300 };
    return (await ok<{ id: string }>(await admin.post('/api/admin/services', { data: body }))).id;
  }
  if (!found.active) await ok(await admin.patch(`/api/admin/services/${found.id}`, { data: { active: true } }));
  return found.id;
}

/** Serves what an earlier local run left waiting today, so this run starts from an empty queue. */
async function serveLeftovers(baseURL: string | undefined) {
  const staff = await request.newContext({ baseURL });
  await ok(await staff.post('/api/auth/login', { data: ADMIN }));
  await ok(await staff.put('/api/console/counter', { data: { counterId } }));
  while ((await staff.post('/api/console/call')).ok()) {
    await ok(await staff.post('/api/console/start'));
    await ok(await staff.post('/api/console/finish'));
  }
  await staff.dispose();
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
  await serveLeftovers(baseURL);
});

test.afterAll(async () => {
  await admin.patch(`/api/admin/counters/${counterId}`, { data: { active: false } });
  await admin.dispose();
});

test('an operator marks a waiting ticket urgent, and the next call brings it first', async ({ page, baseURL }) => {
  const client = await request.newContext({ baseURL });
  await ok(await client.post('/api/tickets', { data: { serviceId } }));
  const second = await ok<{ code: string }>(await client.post('/api/tickets', { data: { serviceId } }));
  await client.dispose();

  await page.goto('/cont');
  await page.getByLabel('Email').fill(OPERATOR.email);
  await page.getByLabel('Parolă').fill(OPERATOR.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.getByRole('button', { name: COUNTER_NAME }).click();

  await page.getByRole('button', { name: 'Bon prioritar' }).click();
  await page.getByLabel('Codul bonului').fill(second.code);
  await page.getByLabel('Prioritate').selectOption({ label: 'Urgență' });
  await page.getByRole('button', { name: 'Salvează' }).click();
  await expect(page.getByText(`${second.code} este acum: Urgență.`)).toBeVisible();

  await page.getByRole('button', { name: 'Cheamă următorul' }).click();
  await expect(page.getByText(second.code, { exact: true })).toBeVisible();
});
