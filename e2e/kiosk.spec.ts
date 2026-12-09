import { APIRequestContext, expect, request, test } from '@playwright/test';

// R-02, T-05 on the built app: a client takes a ticket at the kiosk or on the phone, with no
// account (D-018). The seeded admin opens the test service; the password comes from the
// environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'K';
const SERVICE_NAME = 'Serviciu chioșc E2E';

let admin: APIRequestContext;
let serviceId: string;

async function ok<T>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  expect(response.ok(), `${response.url()} answered ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

test.beforeAll(async ({ baseURL }) => {
  if (!ADMIN.password) throw new Error('SEED_ADMIN_PASSWORD is missing: seed the accounts first (see README).');
  admin = await request.newContext({ baseURL });
  await ok(await admin.post('/api/auth/login', { data: ADMIN }));
  const all = await ok<{ id: string; letter: string }[]>(await admin.get('/api/admin/services'));
  const found = all.find((service) => service.letter === LETTER);
  const body = { letter: LETTER, name: SERVICE_NAME, initialDurationSec: 300 };
  serviceId = found ? found.id : (await ok<{ id: string }>(await admin.post('/api/admin/services', { data: body }))).id;
  await ok(await admin.patch(`/api/admin/services/${serviceId}`, { data: { active: true } }));
});

test.afterAll(async () => {
  // Closed again, so the test service does not stay on the kiosk and the display.
  await admin.patch(`/api/admin/services/${serviceId}`, { data: { active: false } });
  await admin.dispose();
});

test('a client takes a ticket at the kiosk, sees its code and QR, and the display lists it under Urmează', async ({ page, context }) => {
  const display = await context.newPage();
  await display.goto('/afisaj');
  await page.goto('/chiosc');

  await page.getByRole('button', { name: new RegExp(SERVICE_NAME) }).click();

  const code = page.locator('.taken-code');
  await expect(code).toHaveText(/^K\d{3}$/);
  await expect(page.getByRole('img', { name: 'Cod QR către pagina bonului' })).toBeVisible();
  const taken = (await code.textContent()) ?? '';
  await expect(display.getByRole('region', { name: 'Urmează' }).getByText(taken)).toBeVisible();

  await page.getByRole('button', { name: 'Gata' }).click();
  await expect(page.getByRole('heading', { name: 'Alege serviciul' })).toBeVisible();
});

test('a client takes a ticket on the phone and lands on its ticket page', async ({ page }) => {
  await page.goto('/bon');

  await page.getByRole('button', { name: new RegExp(SERVICE_NAME) }).click();

  await expect(page).toHaveURL(/\/bon\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Bonul tău' })).toBeVisible();
  await page.reload();
  await expect(page.getByText(SERVICE_NAME)).toBeVisible();
});
