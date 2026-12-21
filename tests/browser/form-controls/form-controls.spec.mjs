import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => page.goto('/coverage/form-controls'));

test('form controls keep select and keyboard textarea edits isolated', async ({page}) => {
  await page.getByRole('combobox', {name: 'Priority', exact: true}).selectOption('urgent');
  const notes = page.getByRole('textbox', {name: 'Case notes', exact: true});
  await notes.fill('Review documents');
  await notes.press('End');
  await notes.press('Enter');
  await notes.pressSequentially('Call witness');
  await expect(page.locator('option:checked')).toHaveText('Urgent');
  await expect.poll(async () => JSON.parse(await page.getByTestId('controls-value').innerText())).toEqual({priority: 'urgent', notes: 'Review documents\nCall witness', disabledValue: 'Unavailable value', supportingFile: '', untouched: 'preserved'});
});

test('supplied control errors render and clear', async ({page}) => {
  await page.getByRole('button', {name: 'Toggle supplied errors'}).click();
  await expect(page.locator('#priority-error')).toHaveText('Error:Choose a priority');
  await expect(page.locator('#case-notes-error')).toHaveText('Error:Enter case notes');
  await expect(page.locator('#supportingFile-error')).toHaveText('Error:Choose a supporting file');
  await page.getByRole('button', {name: 'Toggle supplied errors'}).click();
  await expect(page.locator('#priority-error, #case-notes-error, #supportingFile-error')).toHaveCount(0);
});

test('textarea edits survive supplied errors appearing and clearing', async ({page}) => {
  const notes = page.getByRole('textbox', {name: 'Case notes', exact: true});
  const value = 'Keep this edit';
  await notes.fill(value);
  await expect.poll(async () => JSON.parse(await page.getByTestId('controls-value').innerText()).notes).toBe(value);

  await page.getByRole('button', {name: 'Toggle supplied errors'}).click();
  await expect(page.locator('#case-notes-error')).toHaveText('Error:Enter case notes');
  await expect(notes).toHaveValue(value);
  await expect.poll(async () => JSON.parse(await page.getByTestId('controls-value').innerText()).notes).toBe(value);

  await page.getByRole('button', {name: 'Toggle supplied errors'}).click();
  await expect(page.locator('#case-notes-error')).toHaveCount(0);
  await expect(notes).toHaveValue(value);
  await expect.poll(async () => JSON.parse(await page.getByTestId('controls-value').innerText()).notes).toBe(value);
});

test('disabled text input can be re-enabled and edited without losing the supplied-error edit', async ({page}) => {
  const notes = page.getByRole('textbox', {name: 'Case notes', exact: true});
  const disabledValue = page.getByRole('textbox', {name: 'Disabled value', exact: true});
  const formValue = page.getByTestId('controls-value');
  await notes.fill('Keep this edit');
  await page.getByRole('button', {name: 'Toggle supplied errors', exact: true}).click();
  await expect(page.locator('#case-notes-error')).toHaveText('Error:Enter case notes');
  await expect(notes).toHaveValue('Keep this edit');
  await page.getByRole('button', {name: 'Toggle supplied errors', exact: true}).click();
  await expect(page.locator('#case-notes-error')).toHaveCount(0);
  await expect(notes).toHaveValue('Keep this edit');

  await expect(disabledValue).toBeDisabled();
  await page.getByRole('button', {name: 'Toggle disabled control', exact: true}).click();
  await expect(disabledValue).toBeEnabled();
  await disabledValue.fill('Re-enabled value');
  await expect.poll(async () => JSON.parse(await formValue.innerText())).toEqual({
    priority: 'routine', notes: 'Keep this edit', disabledValue: 'Re-enabled value', supportingFile: '', untouched: 'preserved'
  });
});

test('valid date updates parent values and validity', async ({page}) => {
  const validDateSteps = /** @type {Array<[string, string, Record<string, string>]>} */ ([
    ['Day', '29', {hearing_day: '29', hearing_month: '', hearing_year: ''}],
    ['Month', '02', {hearing_day: '29', hearing_month: '02', hearing_year: ''}],
    ['Year', '2024', {hearing_day: '29', hearing_month: '02', hearing_year: '2024'}]
  ]);
  for (const [name, value, expected] of validDateSteps) {
    await page.getByRole('textbox', {name, exact: true}).fill(value);
    await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual(expected);
    await expect(page.getByTestId('date-valid')).toHaveText(name === 'Year' ? 'true' : 'false');
  }
  await page.getByRole('textbox', {name: 'Year', exact: true}).press('Tab');
  await expect(page.getByTestId('date-valid')).toHaveText('true');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({hearing_day: '29', hearing_month: '02', hearing_year: '2024'});
  await expect(page.locator('xuilib-gov-uk-date .govuk-error-message')).toHaveCount(0);
  const thirtyDaySteps = /** @type {Array<[string, string, Record<string, string>]>} */ ([
    ['Day', '30', {hearing_day: '30', hearing_month: '02', hearing_year: '2024'}],
    ['Month', '04', {hearing_day: '30', hearing_month: '04', hearing_year: '2024'}]
  ]);
  for (const [name, value, expected] of thirtyDaySteps) {
    await page.getByRole('textbox', {name, exact: true}).fill(value);
    await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual(expected);
    await expect(page.getByTestId('date-valid')).toHaveText(name === 'Month' ? 'true' : 'false');
  }
  await expect(page.getByTestId('date-valid')).toHaveText('true');
});

test('impossible date exposes the library validation message', async ({page}) => {
  for (const [name, value] of [['Year', '2024'], ['Month', '02'], ['Day', '31']]) await page.getByRole('textbox', {name, exact: true}).fill(value);
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await expect(page.getByTestId('date-valid')).toHaveText('false');
  await expect(page.locator('xuilib-gov-uk-date .govuk-error-message')).toHaveText('Error:Enter a valid hearing date');
});

test('correcting an impossible date restores validity', async ({page}) => {
  for (const [name, value] of [['Year', '2024'], ['Month', '02'], ['Day', '31']]) await page.getByRole('textbox', {name, exact: true}).fill(value);
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await page.getByRole('textbox', {name: 'Day', exact: true}).fill('29');
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await expect(page.getByTestId('date-valid')).toHaveText('true');
  await expect(page.locator('xuilib-gov-uk-date .govuk-error-message')).toHaveCount(0);
});

test('optional date remains valid after clearing all fields', async ({page}) => {
  for (const [name, value] of [['Year', '2024'], ['Month', '11'], ['Day', '12']]) await page.getByRole('textbox', {name, exact: true}).fill(value);
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({hearing_day: '12', hearing_month: '11', hearing_year: '2024'});
  for (const name of ['Day', 'Month', 'Year']) await page.getByRole('textbox', {name, exact: true}).fill('');
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await expect(page.getByTestId('date-valid')).toHaveText('true');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({hearing_day: '', hearing_month: '', hearing_year: ''});
  await expect(page.locator('xuilib-gov-uk-date .govuk-error-message')).toHaveCount(0);
  for (const [name, value] of [['Year', '2024'], ['Month', '02'], ['Day', '31']]) await page.getByRole('textbox', {name, exact: true}).fill(value);
  await page.getByRole('textbox', {name: 'Day', exact: true}).press('Tab');
  await expect(page.getByTestId('date-valid')).toHaveText('false');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({hearing_day: '31', hearing_month: '02', hearing_year: '2024'});
  for (const [name, key] of [['Day', 'hearing_day'], ['Month', 'hearing_month'], ['Year', 'hearing_year']]) {
    await page.getByRole('textbox', {name, exact: true}).fill('');
    await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())[key]).toBe('');
    await expect(page.getByTestId('date-valid')).toHaveText(name === 'Year' ? 'true' : 'false');
  }
  await expect(page.getByTestId('date-valid')).toHaveText('true');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({hearing_day: '', hearing_month: '', hearing_year: ''});
});

test('file upload supports metadata, clear and reselect', async ({page}) => {
  const file = page.getByLabel('Supporting file', {exact: true});
  await file.setInputFiles({name: 'evidence.txt', mimeType: 'text/plain', buffer: Buffer.from('proof')});
  await expect.poll(() => file.evaluate(input => Array.from(/** @type {HTMLInputElement} */ (input).files, f => ({name: f.name, type: f.type, size: f.size})))).toEqual([{name: 'evidence.txt', type: 'text/plain', size: 5}]);
  await file.setInputFiles([]);
  await expect.poll(() => file.evaluate(input => /** @type {HTMLInputElement} */ (input).files.length)).toBe(0);
  await file.setInputFiles({name: 'replacement.txt', mimeType: 'text/plain', buffer: Buffer.from('new')});
  await expect.poll(() => file.evaluate(input => Array.from(/** @type {HTMLInputElement} */ (input).files, f => ({name: f.name, type: f.type, size: f.size})))).toEqual([{name: 'replacement.txt', type: 'text/plain', size: 3}]);
});
