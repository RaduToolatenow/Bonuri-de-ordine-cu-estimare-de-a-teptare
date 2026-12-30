import { APIRequestContext, expect, request, test } from '@playwright/test';

// T-01 on the built app: screens follow the queue through the live stream (D-017), without a
// reload. The seeded admin sets up a service and a counter through the API; the passwords
// come from the environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
const OPERATOR = { email: 'operator@bonuri.test', password: process.env.SEED_OPERATOR_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'X';
const COUNTER_NAME = `Ghișeu live E2E ${Date.now()}`;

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
    const body = { letter: LETTER, name: 'Serviciu live E2E', initialDurationSec: 300 };
    return (await ok<{ id: string }>(await admin.post('/api/admin/services', { data: body }))).id;
  }
  if (!found.active) await ok(await admin.patch(`/api/admin/services/${found.id}`, { data: { active: true } }));
  return found.id;
}

/** A client takes a ticket of the test service, with no account. */
async function takeTicket(baseURL: string | undefined): Promise<{ code: string; publicToken: string }> {
  const client = await request.newContext({ baseURL });
  const taken = await ok<{ code: string; publicToken: string }>(await client.post('/api/tickets', { data: { serviceId } }));
  await client.dispose();
  return taken;
}

/** The operator at the test counter, through the API. */
async function operatorAtCounter(baseURL: string | undefined): Promise<APIRequestContext> {
  const operator = await request.newContext({ baseURL });
  await ok(await operator.post('/api/auth/login', { data: OPERATOR }));
  await ok(await operator.put('/api/console/counter', { data: { counterId } }));
  return operator;
}

/** Calls until `code` is at the counter; tickets left from earlier runs are served first. */
async function callUntil(operator: APIRequestContext, code: string): Promise<void> {
  for (;;) {
    const called = await ok<{ code: string }>(await operator.post('/api/console/call'));
    if (called.code === code) return;
    await ok(await operator.post('/api/console/start'));
    await ok(await operator.post('/api/console/finish'));
  }
}

/** Serves every waiting ticket of the test service, so a new one is among the next codes on the display. */
async function serveAll(operator: APIRequestContext): Promise<void> {
  for (;;) {
    const response = await operator.post('/api/console/call');
    if (response.status() === 404) return;
    await ok(response);
    await ok(await operator.post('/api/console/start'));
    await ok(await operator.post('/api/console/finish'));
  }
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
});

test.afterAll(async () => {
  await admin.patch(`/api/admin/counters/${counterId}`, { data: { active: false } });
  await admin.dispose();
});

test('the console counts a new ticket as soon as it is taken, without a reload', async ({ page, baseURL }) => {
  await page.goto('/cont');
  await page.getByLabel('Email').fill(OPERATOR.email);
  await page.getByLabel('Parolă').fill(OPERATOR.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.getByRole('button', { name: COUNTER_NAME }).click();
  const waiting = page.getByText(/în așteptare$/);
  await expect(waiting).toBeVisible();
  const before = await waiting.textContent();

  await takeTicket(baseURL);

  await expect(waiting).not.toHaveText(before ?? '');
});

test('the phone page shows the counter as soon as its ticket is called, without a reload', async ({ page, baseURL }) => {
  const taken = await takeTicket(baseURL);
  await page.goto(`/bon/${taken.publicToken}`);
  await expect(page.getByText(taken.code)).toBeVisible();
  await expect(page.getByText(/înaintea ta/)).toBeVisible();

  const operator = await operatorAtCounter(baseURL);
  await callUntil(operator, taken.code);

  await expect(page.getByText(`Ești chemat la ${COUNTER_NAME}.`)).toBeVisible();
  await ok(await operator.post('/api/console/start'));
  await expect(page.getByText(`Ești la ${COUNTER_NAME}.`)).toBeVisible();
  await ok(await operator.post('/api/console/finish'));
  await operator.dispose();
});

test('the home page needs no login, counts a new ticket without a reload, and leads to taking one (DS-013)', async ({ page, baseURL }) => {
  await takeTicket(baseURL);
  await page.goto('/');
  const row = page.getByRole('list', { name: 'Cine așteaptă acum' }).getByRole('listitem').filter({ hasText: 'Serviciu live E2E' });
  await expect(row).toContainText(/așteaptă/);
  const before = await row.textContent();

  await takeTicket(baseURL);
  await expect(row).not.toHaveText(before ?? '');

  await page.getByRole('link', { name: /Ia un bon/ }).click();
  await expect(page.getByRole('heading', { name: 'Alege serviciul' })).toBeVisible();
});

test('the display lists a new ticket under Urmează, then shows it at the counter when called, without a reload', async ({
  page,
  baseURL,
}) => {
  const operator = await operatorAtCounter(baseURL);
  await serveAll(operator);
  await page.goto('/afisaj');
  const counter = page.getByRole('listitem').filter({ hasText: COUNTER_NAME });
  await expect(counter.getByText('Liber')).toBeVisible();

  const taken = await takeTicket(baseURL);
  await expect(page.getByRole('region', { name: 'Urmează' }).getByText(taken.code)).toBeVisible();

  await ok(await operator.post('/api/console/call'));
  await expect(counter.getByText(taken.code)).toBeVisible();
  await expect(counter.getByText('Chemat')).toBeVisible();
  await ok(await operator.post('/api/console/start'));
  await ok(await operator.post('/api/console/finish'));
  await operator.dispose();
});
