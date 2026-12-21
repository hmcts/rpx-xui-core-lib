import { test, expect } from '@playwright/test';

test('standalone radios update the parent form value', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const firstRoute = page.getByRole('radio', { name: 'First route', exact: true });
  const secondRoute = page.getByRole('radio', { name: 'Second route', exact: true });
  const formValue = page.getByTestId('standalone-form-value');

  await expect(firstRoute).toBeChecked();
  await secondRoute.check();
  await expect(secondRoute).toBeChecked();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: false });
});

test('radio replacement preserves sibling request values in the parent form', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const formValue = page.getByTestId('request-support-form-value');
  const urgent = page.getByRole('radio', { name: 'Urgent', exact: true });
  const routine = page.getByRole('radio', { name: 'Routine', exact: true });

  await expect(page.getByLabel('Notes')).toHaveValue('Original notes');
  await expect(page.getByRole('checkbox', { name: 'SMS alerts', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Email alerts', exact: true })).not.toBeChecked();
  await expect(page.getByLabel('Preserved value')).toHaveValue('preserved');
  await expect(page.getByLabel('Disabled value')).toBeDisabled();
  await expect(urgent).not.toBeChecked();
  await expect(routine).toBeChecked();

  await urgent.check();
  await routine.check();

  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({
    notes: 'Original notes',
    notifications: ['sms'],
    urgency: 'routine',
    preserved: 'preserved',
    disabledField: 'Unavailable value'
  });
  await expect(routine).toBeChecked();
  await expect(urgent).not.toBeChecked();
});

test('combined notes checkbox and radio edits preserve the full parent form value', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const formValue = page.getByTestId('request-support-form-value');
  const notes = page.getByLabel('Notes');
  const emailAlerts = page.getByRole('checkbox', { name: 'Email alerts', exact: true });
  const urgent = page.getByRole('radio', { name: 'Urgent', exact: true });

  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({
    notes: 'Original notes',
    notifications: ['sms'],
    urgency: 'routine',
    preserved: 'preserved',
    disabledField: 'Unavailable value'
  });

  await notes.fill('Edited notes');
  await emailAlerts.check();
  await urgent.check();

  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({
    notes: 'Edited notes',
    notifications: ['sms', 'email'],
    urgency: 'urgent',
    preserved: 'preserved',
    disabledField: 'Unavailable value'
  });
  await expect(emailAlerts).toBeChecked();
  await expect(urgent).toBeChecked();
});

test('radio errors use the fieldset association and clear with the error state', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const radioGroup = page.locator('.govuk-form-group').filter({ has: page.locator('legend', { hasText: 'Preferred route' }) });
  const fieldset = page.getByRole('group', { name: 'Preferred route' });
  const error = page.locator('#choices-error');

  await page.getByRole('button', { name: 'Toggle radio error', exact: true }).click();
  await expect(radioGroup).toHaveClass(/govuk-form-group--error/);
  await expect(error).toContainText('Choose a route');
  await expect(fieldset).toHaveAttribute('aria-describedby', /choices-error/);

  await page.getByRole('button', { name: 'Toggle radio error', exact: true }).click();
  await expect(radioGroup).not.toHaveClass(/govuk-form-group--error/);
  await expect(error).toHaveCount(0);
  await expect(fieldset).not.toHaveAttribute('aria-describedby', /choices-error/);
});

test('standalone checkbox exposes optional label and hint and returns false with Space', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const checkbox = page.getByRole('checkbox', { name: /Email updates/ });
  const formValue = page.getByTestId('standalone-form-value');

  await expect(checkbox).toHaveAttribute('id', 'consent-checkbox');
  await expect(page.locator('label[for="consent-checkbox"]')).toContainText('Email updates');
  await expect(page.locator('.govuk-label__optional')).toHaveText('(optional)');
  await expect(page.getByText('Receive status updates.', { exact: true })).toBeVisible();
  await checkbox.check();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'first', consent: true });
  await checkbox.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'first', consent: false });
});

test('disabled checkbox and radio values persist and controls remain editable after re-enabling', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const checkbox = page.getByRole('checkbox', { name: /Email updates/ });
  const firstRoute = page.getByRole('radio', { name: 'First route', exact: true });
  const secondRoute = page.getByRole('radio', { name: 'Second route', exact: true });
  const formValue = page.getByTestId('standalone-form-value');

  await checkbox.check();
  await secondRoute.check();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: true });

  await page.getByRole('button', { name: 'Disable standalone controls', exact: true }).click();
  await expect(checkbox).toBeDisabled();
  await expect(firstRoute).toBeDisabled();
  await expect(secondRoute).toBeDisabled();
  await expect(checkbox).toBeChecked();
  await expect(secondRoute).toBeChecked();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: true });

  await page.getByRole('button', { name: 'Enable standalone controls', exact: true }).click();
  await expect(checkbox).toBeEnabled();
  await expect(firstRoute).toBeEnabled();
  await expect(secondRoute).toBeEnabled();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: true });
  await checkbox.press('Space');
  await firstRoute.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect(firstRoute).toBeChecked();
  await expect(secondRoute).not.toBeChecked();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'first', consent: false });
});

test('parent radio and checkbox values remain intact while the whole form is disabled', async ({ page }) => {
  await page.goto('/gov-controls-parity');
  const formValue = page.getByTestId('standalone-form-value');
  await page.getByRole('checkbox', { name: /Email updates/ }).check();
  await page.getByRole('radio', { name: 'Second route', exact: true }).check();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: true });
  await page.getByRole('button', { name: 'Disable standalone controls', exact: true }).click();
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({ choice: 'second', consent: true });
  await expect(page.getByRole('checkbox', { name: /Email updates/ })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Second route', exact: true })).toBeDisabled();
});
