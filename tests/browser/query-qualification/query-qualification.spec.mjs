import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => page.goto('/query-qualification'));

test('query qualification requires a choice and renders the selected detail', async ({ page }) => {
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.govuk-error-message')).toContainText('Select an option');
  await page.getByRole('radio', { name: 'Bilingual help' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Bilingual help' })).toBeVisible();
  await expect(page.locator('ccd-markdown')).toContainText('English guidance');
  await expect(page.getByLabel('Selected option')).toHaveText('Bilingual help');
});

test('query qualification renders Welsh content and falls back to English', async ({ page }) => {
  await page.getByRole('radio', { name: 'Bilingual help' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.locator('ccd-markdown')).toContainText('Canllawiau Cymraeg');
  await page.getByRole('button', { name: 'Back to options' }).click();
  await page.getByRole('radio', { name: 'English-only help' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('ccd-markdown')).toContainText('English-only guidance');
});

test('query qualification back navigation preserves the selected option', async ({ page }) => {
  await page.getByRole('radio', { name: 'Bilingual help' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Back to options' }).click();
  await expect(page.getByRole('radio', { name: 'Bilingual help' })).toBeChecked();
  await expect(page.getByLabel('Selected option')).toHaveText('Bilingual help');
});
