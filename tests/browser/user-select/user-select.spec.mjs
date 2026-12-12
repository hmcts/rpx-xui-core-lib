import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/user-select-parity');
});

test('CommonLib user selection selects a matching user by name and renders the selected email', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Select a user' }).fill('Alex');
  await page.getByRole('option', { name: 'Alex Taylor - alex@example.test', exact: true }).click();

  await expect(page.getByTestId('selected-user')).toHaveText('alex@example.test');
});

test('CommonLib user selection clears the selected user when the input is emptied', async ({ page }) => {
  const input = page.getByRole('combobox', { name: 'Select a user' });
  await input.fill('Sam');
  await page.getByRole('option', { name: 'Sam Morgan - sam@example.test', exact: true }).click();
  await expect(page.getByTestId('selected-user')).toHaveText('sam@example.test');

  await input.fill('');

  await expect(page.getByTestId('selected-user')).toHaveText('No user selected');
});

test('CommonLib user selection offers no users for an unmatched query', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Select a user' }).fill('nobody');

  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByTestId('selected-user')).toHaveText('No user selected');
});

test('CommonLib user selection selects the filtered user with keyboard actions', async ({ page }) => {
  const input = page.getByRole('combobox', { name: 'Select a user' });
  await input.fill('alex@example.test');
  await expect(page.getByRole('option', { name: 'Alex Taylor - alex@example.test', exact: true })).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');

  await expect(input).toHaveValue('Alex Taylor - alex@example.test');
  await expect(page.getByTestId('selected-user')).toHaveText('alex@example.test');
});
