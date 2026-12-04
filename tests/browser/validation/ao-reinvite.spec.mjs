import { test, expect } from '@playwright/test';

test('nested checkbox validator updates the diagnostic parent form validity and submitted errors', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Validation diagnostic pilot' })).toBeVisible();

  const permissions = page.getByRole('group', { name: 'User permissions', exact: true });
  const caseManager = permissions.getByRole('checkbox', { name: 'Manage cases', exact: true });
  const userManager = permissions.getByRole('checkbox', { name: 'Manage users', exact: true });
  const organisationManager = permissions.getByRole('checkbox', { name: 'Manage organisations', exact: true });
  const financeManager = permissions.getByRole('checkbox', { name: 'Manage finances', exact: true });
  const formValidity = page.getByTestId('invite-form-validity');
  const rolesValidity = page.getByTestId('roles-validity');
  const submit = page.getByRole('button', { name: 'Submit', exact: true });

  await expect(permissions).toBeVisible();
  await expect(formValidity).toHaveText('Invalid');
  await expect(rolesValidity).toHaveText('Invalid');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText('You must select at least one action');
  await expect(permissions).toHaveAccessibleDescription('You must select at least one action');
  for (const checkbox of [caseManager, userManager, organisationManager, financeManager]) {
    await expect(checkbox).toHaveAttribute('aria-invalid', 'true');
  }

  await organisationManager.check();
  await expect(organisationManager).toBeChecked();
  await expect(rolesValidity).toHaveText('Valid');
  await expect(formValidity).toHaveText('Valid');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await organisationManager.uncheck();
  await expect(rolesValidity).toHaveText('Invalid');
  await expect(formValidity).toHaveText('Invalid');
  await expect(page.getByRole('alert')).toHaveText('You must select at least one action');
});
