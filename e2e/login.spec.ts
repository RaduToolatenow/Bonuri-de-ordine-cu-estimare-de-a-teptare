import { expect, test } from '@playwright/test';

// The seeded operator account (npm run db:seed); its password comes from the environment.
const EMAIL = 'operator@bonuri.test';
const PASSWORD = process.env.SEED_OPERATOR_PASSWORD ?? '';

test.beforeAll(() => {
  if (!PASSWORD) {
    throw new Error('SEED_OPERATOR_PASSWORD is missing: seed the accounts first (see README).');
  }
});

test('an operator logs in, lands on the counter console, and logs out', async ({ page }) => {
  await page.goto('/cont');
  await expect(page.getByRole('heading', { name: 'Autentificare' })).toBeVisible();

  // Keyboard order: email, password, then the button.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(EMAIL);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Parolă')).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Intră în cont' })).toBeFocused();
  await page.keyboard.press('Enter');

  // Staff land on the console (DS-003); a new session has no counter picked yet (D-013).
  await expect(page.getByRole('heading', { name: 'Alege ghișeul' })).toBeVisible();
  await expect(page.getByText('Operator ghișeu', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Ieși din cont' }).click();
  await expect(page.getByRole('heading', { name: 'Autentificare' })).toBeVisible();
});

test('a wrong password shows the 401 message', async ({ page }) => {
  await page.goto('/cont');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Parolă').fill('o-parola-gresita-dar-lunga');
  await page.getByRole('button', { name: 'Intră în cont' }).click();

  await expect(page.getByRole('alert')).toHaveText(/Email sau parolă greșite\./);
});
