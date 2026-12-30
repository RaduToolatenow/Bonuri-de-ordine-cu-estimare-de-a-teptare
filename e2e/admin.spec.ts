import { APIRequestContext, expect, request, test } from '@playwright/test';

// R-01 on the built app: the seeded admin sets up a counter on the admin screen (DS-004),
// and the seeded operator then finds it in the console's counter list (DS-003).
// The passwords come from the environment (npm run db:seed).
const ADMIN = { email: 'admin@bonuri.test', password: process.env.SEED_ADMIN_PASSWORD ?? '' };
const OPERATOR = { email: 'operator@bonuri.test', password: process.env.SEED_OPERATOR_PASSWORD ?? '' };
// One letter kept for this test; the database outlives a local run, so it is reused.
const LETTER = 'Y';
const SERVICE_NAME = 'Serviciu admin E2E';
const COUNTER_NAME = `Ghișeu admin E2E ${Date.now()}`;

let admin: APIRequestContext;

async function ok<T>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  expect(response.ok(), `${response.url()} answered ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/** The test's service, created through the API on the first run and opened again on the next ones. */
async function testService(): Promise<void> {
  const all = await ok<{ id: string; letter: string; active: boolean }[]>(await admin.get('/api/admin/services'));
  const found = all.find((service) => service.letter === LETTER);
  if (!found) {
    await ok(await admin.post('/api/admin/services', { data: { letter: LETTER, name: SERVICE_NAME, initialDurationSec: 300 } }));
  } else if (!found.active) {
    await ok(await admin.patch(`/api/admin/services/${found.id}`, { data: { active: true } }));
  }
}

test.beforeAll(async ({ baseURL }) => {
  if (!ADMIN.password || !OPERATOR.password) {
    throw new Error('SEED_ADMIN_PASSWORD or SEED_OPERATOR_PASSWORD is missing: seed the accounts first (see README).');
  }
  admin = await request.newContext({ baseURL });
  await ok(await admin.post('/api/auth/login', { data: ADMIN }));
  await testService();
});

test.afterAll(async () => {
  const counters = await ok<{ id: string; name: string }[]>(await admin.get('/api/counters'));
  const created = counters.find((counter) => counter.name === COUNTER_NAME);
  if (created) await admin.patch(`/api/admin/counters/${created.id}`, { data: { active: false } });
  await admin.dispose();
});

test('an admin adds a counter with a service on the admin screen; the operator can pick it', async ({ page, browser }) => {
  await page.goto('/cont');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Parolă').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await expect(page.getByRole('heading', { name: 'Administrare' })).toBeVisible();

  await page.getByRole('tab', { name: 'Ghișee' }).click();
  await page.getByLabel('Nume', { exact: true }).fill(COUNTER_NAME);
  await page.getByRole('button', { name: 'Adaugă ghișeul' }).click();
  const row = page.getByRole('listitem').filter({ hasText: COUNTER_NAME });
  await expect(row.getByText('Deschis')).toBeVisible();

  await row.getByRole('button', { name: 'Servicii' }).click();
  await page.getByRole('group', { name: `Serviciile ghișeului ${COUNTER_NAME}` }).getByLabel(new RegExp(`^${LETTER} · `)).check();
  await page.getByRole('button', { name: 'Salvează' }).click();
  await expect(row.getByText(new RegExp(`Servește: ${LETTER} · `))).toBeVisible();

  const operator = await browser.newPage();
  await operator.goto('/cont');
  await operator.getByLabel('Email').fill(OPERATOR.email);
  await operator.getByLabel('Parolă').fill(OPERATOR.password);
  await operator.getByRole('button', { name: 'Intră în cont' }).click();
  await expect(operator.getByRole('button', { name: COUNTER_NAME })).toBeVisible();
  await operator.close();
});

test('an admin adds a break to a counter in Bucharest time, sees it, and deletes it (D-020)', async ({ page }) => {
  const name = `Ghișeu pauze E2E ${Date.now()}`;
  const counter = await ok<{ id: string }>(await admin.post('/api/admin/counters', { data: { name } }));
  // Tomorrow in Bucharest, as the date field writes it (YYYY-MM-DD).
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(new Date(Date.now() + 86_400_000));

  await page.goto('/cont');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Parolă').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.getByRole('tab', { name: 'Ghișee' }).click();
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Pauze' }).click();

  const panel = page.getByRole('region', { name: `Pauzele ghișeului ${name}` });
  await expect(panel.getByText('Nicio pauză de azi încolo. Adaugă una mai jos.')).toBeVisible();
  await panel.getByLabel('Ziua').fill(tomorrow);
  await panel.getByLabel('De la').fill('10:00');
  await panel.getByLabel('Până la').fill('10:15');
  await panel.getByRole('button', { name: 'Adaugă pauza' }).click();
  const added = panel.getByRole('list', { name: 'Pauze' }).getByRole('listitem').filter({ hasText: '10:00–10:15' });
  await expect(added).toBeVisible();

  await added.getByRole('button', { name: 'Șterge' }).click();
  await added.getByRole('button', { name: 'Șterge pauza' }).click();
  await expect(panel.getByText('Nicio pauză de azi încolo. Adaugă una mai jos.')).toBeVisible();

  await admin.patch(`/api/admin/counters/${counter.id}`, { data: { active: false } });
});
