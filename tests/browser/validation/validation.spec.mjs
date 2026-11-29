import { test, expect } from '@playwright/test';

test('keyboard checkbox toggles update real FormGroup validity and submitted errors', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Validation diagnostic pilot' })).toBeVisible();
  await expect(page.getByTestId('invite-form-validity')).toHaveText('Invalid');
  await expect(page.getByTestId('roles-validity')).toHaveText('Invalid');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('You must select at least one action');
  const permissions = page.getByRole('group', { name: 'User permissions', exact: true });
  await expect(permissions).toHaveAccessibleDescription('You must select at least one action');
  const caseManager = permissions.getByRole('checkbox', { name: 'Manage cases', exact: true });
  await caseManager.focus();
  await page.keyboard.press('Space');
  await expect(caseManager).toBeChecked();
  await expect(page.getByTestId('roles-validity')).toHaveText('Valid');
  await expect(page.getByTestId('invite-form-validity')).toHaveText('Valid');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(caseManager).not.toBeChecked();
  await expect(page.getByTestId('roles-validity')).toHaveText('Invalid');
  await expect(page.getByTestId('invite-form-validity')).toHaveText('Invalid');
  await expect(page.getByRole('alert')).toHaveText('You must select at least one action');
});
