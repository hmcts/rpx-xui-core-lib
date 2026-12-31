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

test('CommonLib validator edge states render calendar radio and checkbox transitions', async ({ page }) => {
  await page.goto('/');

  const dateStatus = page.getByTestId('date-validator-status');
  const validDate = page.getByRole('button', { name: 'Set valid date', exact: true });
  await expect(dateStatus).toHaveText('invalid');
  await validDate.click();
  await expect(dateStatus).toHaveText('valid');
  await page.getByRole('button', { name: 'Set malformed date', exact: true }).click();
  await expect(dateStatus).toHaveText('invalid');
  await validDate.click();
  await expect(dateStatus).toHaveText('valid');
  await page.getByRole('button', { name: 'Set calendar-invalid date', exact: true }).click();
  // The legacy validator accepted the rollover. Core rejects the impossible date.
  await expect(dateStatus).toHaveText('invalid');

  const radioState = page.getByRole('status', { name: 'Required radio group state', exact: true });
  const radioError = page.getByRole('status', { name: 'Required radio group error', exact: true });
  await expect(page.getByRole('status', { name: 'Empty radio group status', exact: true })).toHaveText('valid');
  await expect(radioState).toHaveText('invalid');
  await expect(radioError).toHaveText('isRadioGroupInvalid');
  await page.getByRole('button', { name: 'Disable radio controls', exact: true }).click();
  await expect(radioState).toHaveText('disabled');

  const checkboxState = page.getByRole('status', { name: 'Checkbox minimum status', exact: true });
  const setString = page.getByRole('button', { name: 'Set non-boolean checkbox value', exact: true });
  const checkTwo = page.getByRole('button', { name: 'Check two checkboxes', exact: true });
  await expect(checkboxState).toHaveText('invalid');
  await setString.click();
  await expect(checkboxState).toHaveText('invalid');
  await checkTwo.click();
  await expect(checkboxState).toHaveText('valid');
  await setString.click();
  await expect(checkboxState).toHaveText('invalid');
  await checkTwo.click();
  await expect(checkboxState).toHaveText('valid');
});
