import { expect, test } from '@playwright/test';

const definitionPath = '/create-case-filters-fixture/caseworkers/:uid/jurisdictions';

test('Create Case gallery loads real definitions and resets ineligible selections', async ({ page }) => {
  const definitions = page.waitForResponse(response => new URL(response.url()).pathname === definitionPath);
  await page.goto('/create-case-filters');
  const response = await definitions;
  expect(response.status()).toBe(200);
  expect(response.request().method()).toBe('GET');
  expect(new URL(response.url()).search).toBe('?access=create');
  await expect(page.getByRole('heading', { name: 'Create Case intake', exact: true })).toBeVisible();

  const jurisdiction = page.getByRole('combobox', { name: 'Jurisdiction', exact: true });
  const caseType = page.getByRole('combobox', { name: 'Case type', exact: true });
  const event = page.getByRole('combobox', { name: 'Event', exact: true });
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await expect(caseType).toBeDisabled();
  await expect(event).toBeDisabled();
  await expect(start).toBeDisabled();

  await jurisdiction.selectOption('Family');
  await caseType.selectOption('Applications');
  await expect(event.locator('option')).toHaveText([
    '--Select a value--', 'First application', 'Later application', 'Unordered application'
  ]);
  await event.selectOption('LaterApplication');
  await expect(start).toBeEnabled();

  await caseType.selectOption('Unavailable');
  await expect(event.locator('option')).toHaveText(['--Select a value--']);
  await expect(event).toHaveValue('');
  await expect(start).toBeDisabled();
  await jurisdiction.selectOption({ value: '' });
  await expect(caseType).toBeDisabled();
  await expect(event).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('No selection started.');
});

test('Create Case gallery submits the single eligible selection and shows shared jurisdiction state', async ({ page }) => {
  await page.goto('/create-case-filters');
  await page.getByRole('combobox', { name: 'Jurisdiction', exact: true }).selectOption('Tribunal');
  await expect(page.getByRole('combobox', { name: 'Case type', exact: true })).toHaveValue('Appeals');
  await expect(page.getByRole('combobox', { name: 'Event', exact: true })).toHaveValue('StartAppeal');

  const disabled = page.getByRole('checkbox', { name: 'Disable Start', exact: true });
  const start = page.getByRole('button', { name: 'Start', exact: true });
  const status = page.getByRole('status');
  await disabled.check();
  await expect(start).toBeDisabled();
  await start.evaluate(button => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Expected the native Start button');
    button.click();
  });
  await expect(status).toHaveText('No selection started.');

  await disabled.uncheck();
  await start.press('Enter');
  await expect(page.getByTestId('intake-start-selection').locator('dd')).toHaveText(['Tribunal', 'Appeals', 'StartAppeal']);
  await expect(page.getByTestId('intake-jurisdiction-state')).toHaveText('Shared jurisdiction is Tribunal, current case type is Appeals.');
});
