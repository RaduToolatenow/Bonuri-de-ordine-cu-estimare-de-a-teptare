import { expect, Page, test } from '@playwright/test';

// D-025: the --color-bg values in web/src/tokens.css, as the browser reports them.
const LIGHT_BG = 'rgb(245, 248, 247)';
const DARK_BG = 'rgb(13, 22, 21)';

function background(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

test('the theme switch forces dark over a light device, keeps it after a reload, and Auto follows the device again', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/cont');
  await expect(page.getByRole('heading', { name: 'Autentificare' })).toBeVisible();
  expect(await background(page)).toBe(LIGHT_BG);

  await page.getByText('Întunecat').click();
  await expect.poll(() => background(page)).toBe(DARK_BG);

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Întunecat' })).toBeChecked();
  expect(await background(page)).toBe(DARK_BG);

  await page.getByText('Auto').click();
  await expect.poll(() => background(page)).toBe(LIGHT_BG);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => background(page)).toBe(DARK_BG);
});

test('the theme switch forces light over a dark device on the room display', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/afisaj');
  await expect(page.getByRole('heading', { name: 'Bonuri chemate' })).toBeVisible();
  expect(await background(page)).toBe(DARK_BG);

  await page.getByText('Luminos').click();
  await expect.poll(() => background(page)).toBe(LIGHT_BG);
});
