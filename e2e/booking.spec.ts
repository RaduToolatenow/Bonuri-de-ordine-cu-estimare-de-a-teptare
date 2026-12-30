import { expect, request, test } from '@playwright/test';

// D-031, D-032 on the built app: someone without an account opens the home page, creates one, books a
// free hour and gets a code, then cancels, so the next local run finds the hour free again.
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const SERVICE = { letter: 'R', name: 'Serviciu rezervări E2E', initialDurationSec: 300 };

/** A weekday about a week away, as YYYY-MM-DD: every hour of it is still ahead. */
function dayNextWeek(): string {
  const day = new Date(Date.now() + 7 * 86_400_000);
  while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

test.beforeAll(async ({ baseURL }) => {
  const admin = await request.newContext({ baseURL });
  expect((await admin.post('/api/auth/login', { data: ADMIN })).ok(), 'seed the accounts first (see README)').toBe(true);
  const all = (await (await admin.get('/api/admin/services')).json()) as { letter: string }[];
  if (!all.some((service) => service.letter === SERVICE.letter)) {
    expect((await admin.post('/api/admin/services', { data: SERVICE })).ok()).toBe(true);
  }
  await admin.dispose();
});

test('a visitor signs up, books a free hour, sees the code after a reload, and cancels', async ({ page }) => {
  const run = Date.now();
  await page.goto('/');
  await page.getByRole('link', { name: /Fă o programare/ }).click();
  await page.getByRole('link', { name: 'Creează cont' }).click();
  await page.getByLabel('Nume').fill('Client E2E');
  await page.getByLabel('Email').fill(`client-e2e-${run}@bonuri.test`);
  await page.getByLabel('Parolă').fill(`parola-e2e-${run}`);
  await page.getByRole('button', { name: 'Creează contul' }).click();

  await expect(page.getByRole('heading', { name: 'Programările mele' })).toBeVisible();
  await expect(page).toHaveURL(/\/cont$/);

  await page.getByLabel('Serviciul').selectOption({ label: `${SERVICE.letter} · ${SERVICE.name}` });
  await page.getByLabel('Ziua').fill(dayNextWeek());
  const hour = page.locator('.slot').first();
  const time = (await hour.textContent()) ?? '';
  await hour.click();
  await page.getByRole('button', { name: 'Fă programarea' }).click();
  const code = (await page.getByRole('status').getByText(/^[0-9A-F]{3} [0-9A-F]{3}$/).textContent()) ?? '';
  // The hour is taken now, so nobody is offered it again.
  await expect(page.locator('.slot').filter({ hasText: time })).toHaveCount(0);

  await page.reload();
  const mine = page.getByRole('listitem').filter({ hasText: code });
  await expect(mine).toContainText(time);
  await mine.getByRole('button', { name: /^Anulează/ }).click();
  await mine.getByRole('button', { name: 'Anulează programarea' }).click();
  await expect(page.getByText(/Nu ai nicio programare/)).toBeVisible();
});
