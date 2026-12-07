import { expect, test } from '@playwright/test';

const result = page => page.getByTestId('persisted');
const errors = page => page.getByTestId('errors');

test('advanced filter select-all persists concrete keys and supports deselection', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=default');
  await page.getByRole('checkbox', { name: 'All categories', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('civil');
  await page.getByRole('checkbox', { name: 'Family category', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('civil');
  await expect(result(page)).not.toContainText('family');
});

test('advanced filter maximum selection reports a field error and does not persist invalid values', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=limits');
  await page.getByRole('checkbox', { name: 'Civil category', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Family category', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(errors(page)).toContainText('Choose at most one category');
  await expect(result(page)).toHaveText('null');
});

test('advanced filter conditional detail becomes required only when enabled', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=conditional');
  await page.getByRole('radio', { name: 'Include detail', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#detail-error')).toContainText('Enter a detail');
  await page.getByLabel('Detail', { exact: true }).fill('Demo hearing');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('Demo hearing');
});
