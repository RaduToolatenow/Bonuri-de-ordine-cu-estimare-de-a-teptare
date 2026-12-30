import { APIRequestContext, expect, request, test } from '@playwright/test';

// R-05 on the built app: the seeded admin sets up a service and a counter through the API,
// a client takes a ticket, and the seeded operator serves it on the console (DS-003).
// The passwords come from the environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
const OPERATOR = { email: 'operator@bonuri.test', password: process.env.SEED_OPERATOR_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'Z';
const COUNTER_NAME = `Ghișeu E2E ${Date.now()}`;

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
    const body = { letter: LETTER, name: 'Serviciu test E2E', initialDurationSec: 300 };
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
});

test.afterAll(async () => {
  await admin.patch(`/api/admin/counters/${counterId}`, { data: { active: false } });
  await admin.dispose();
});

test('an operator picks a counter, calls a ticket, starts and finishes it', async ({ page, baseURL }) => {
  const client = await request.newContext({ baseURL });
  await ok(await client.post('/api/tickets', { data: { serviceId } }));
  await client.dispose();

  await page.goto('/cont');
  await page.getByLabel('Email').fill(OPERATOR.email);
  await page.getByLabel('Parolă').fill(OPERATOR.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();

  await page.getByRole('button', { name: COUNTER_NAME }).click();
  await expect(page.getByRole('heading', { name: COUNTER_NAME })).toBeVisible();

  await page.getByRole('button', { name: 'Cheamă următorul' }).click();
  await expect(page.getByText(/^Z\d{3}$/)).toBeVisible();
  await expect(page.getByText('Chemat', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Începe' }).click();
  await expect(page.getByText('În servire')).toBeVisible();

  await page.getByRole('button', { name: 'Termină' }).click();
  await expect(page.getByRole('button', { name: 'Cheamă următorul' })).toBeVisible();
  await expect(page.getByText(/^Z\d{3}$/)).toHaveCount(0);
});
