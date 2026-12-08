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
async function takeTicket(baseURL: string | undefined) {
  const client = await request.newContext({ baseURL });
  await ok(await client.post('/api/tickets', { data: { serviceId } }));
  await client.dispose();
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
  await page.goto('/');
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
