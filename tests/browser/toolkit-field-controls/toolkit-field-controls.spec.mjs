import { expect, test } from '@playwright/test';

const controlsReadyTimeoutMs = 10_000;

async function openControls(page) {
  await page.goto('/toolkit-field-controls');
  // Hosted CI trace shows lazy Angular bootstrap can render this heading just after the default 5s deadline.
  await expect(page.getByRole('heading', { name: 'Toolkit field controls', exact: true })).toBeVisible({ timeout: controlsReadyTimeoutMs });
}

async function fillRequiredControls(page, omit) {
  const textFields = [
    ['Text field', '  Alice  '],
    ['Number field', '12.50'],
    ['Email field', 'alice@example.test'],
    ['Phone field', '020 7946 0000'],
    ['Text area field', 'A longer explanation']
  ];
  for (const [name, value] of textFields) {
    if (name !== omit) await page.getByRole('textbox', { name, exact: true }).fill(value);
  }
  if (omit !== 'Yes or no field') await page.getByRole('group', { name: 'Yes or no field', exact: true }).getByRole('radio', { name: 'No', exact: true }).check();
  if (omit !== 'Fixed list field') await page.getByRole('combobox', { name: 'Fixed list field', exact: true }).selectOption({ label: 'Two' });
  if (omit !== 'Fixed radio field') await page.getByRole('group', { name: 'Fixed radio field', exact: true }).getByRole('radio', { name: 'Alpha', exact: true }).check();
  if (omit !== 'Multi select field') await page.getByRole('group', { name: 'Multi select field', exact: true }).getByRole('checkbox', { name: 'Blue', exact: true }).check();
  if (omit !== 'Money amount') {
    const money = page.getByRole('textbox', { name: 'Money amount', exact: true });
    await money.fill('1.00');
    await money.blur();
  }
}

async function values(page) {
  return JSON.parse(await page.getByTestId('field-values').innerText());
}

test('Core field writers bind mandatory Toolkit control values and keep optional and read-only states distinct', async ({ page }) => {
  await openControls(page);
  await expect(page.getByRole('textbox', { name: 'Read-only note', exact: true })).toHaveCount(0);
  await expect(page.getByText('Read-only value', { exact: true })).toBeVisible();
  await expect(page.getByTestId('field-status')).toHaveText('INVALID');

  await fillRequiredControls(page);
  const email = page.getByRole('textbox', { name: 'Email field', exact: true });
  await expect(email).toHaveAttribute('type', 'email');
  await page.getByRole('textbox', { name: 'Money amount', exact: true }).fill('1250.50');
  await expect(page.getByRole('textbox', { name: 'Money amount', exact: true })).toHaveValue('1250.50');
  await page.getByRole('textbox', { name: 'Optional note (Optional)', exact: true }).fill('Optional value');

  await expect(page.getByTestId('field-status')).toHaveText('VALID');
  await expect.poll(() => values(page)).toMatchObject({
    'mandatory-text': '  Alice  ',
    'mandatory-number': '12.50',
    'mandatory-email': 'alice@example.test',
    'mandatory-phone': '020 7946 0000',
    'mandatory-text-area': 'A longer explanation',
    'mandatory-yes-no': 'No',
    'mandatory-fixed-list': 'two',
    'mandatory-fixed-radio': 'alpha',
    'mandatory-multi-select': ['blue'],
    'money-amount': '125050',
    'optional-note': 'Optional value'
  });
});

test('Core required writer controls show field errors when cleared and recover after correction', async ({ page }) => {
  await openControls(page);
  await fillRequiredControls(page);
  const controls = [
    ['Text field', 'Corrected text'],
    ['Number field', '5'],
    ['Email field', 'corrected@example.test'],
    ['Phone field', '020 7946 0000'],
    ['Text area field', 'Corrected explanation']
  ];

  for (const [name, correction] of controls) {
    const input = page.getByRole('textbox', { name, exact: true });
    await input.fill('temporary');
    await input.fill('');
    await input.blur();
    await expect(page.getByTestId('field-status')).toHaveText('INVALID');
    await expect(input.locator('..')).toHaveClass(/form-group-error/);
    await input.fill(correction);
    await expect(page.getByTestId('field-status')).toHaveText('VALID');
    await expect(input.locator('..')).not.toHaveClass(/form-group-error/);
  }
});

test('Core text field trims the rendered value on blur while retaining spaces in the bound form value', async ({ page }) => {
  await openControls(page);
  const input = page.getByRole('textbox', { name: 'Text field', exact: true });
  await input.fill('  Alice  ');
  await input.blur();

  await expect(input).toHaveValue('Alice');
  await expect.poll(() => values(page)).toMatchObject({ 'mandatory-text': '  Alice  ' });
});

test('Core MoneyGBP writer rejects malformed and empty mandatory amounts then accepts valid pence', async ({ page }) => {
  await openControls(page);
  await fillRequiredControls(page);
  const input = page.getByRole('textbox', { name: 'Money amount', exact: true });
  await input.fill('12.345');
  await input.blur();
  await expect(page.getByTestId('field-status')).toHaveText('INVALID');
  await expect(input.locator('..').locator('..').locator('..')).toHaveClass(/form-group-error/);

  await input.fill('12.34');
  await input.blur();
  await expect(page.getByTestId('field-status')).toHaveText('VALID');
  await expect(input).toHaveValue('12.34');
  await expect.poll(() => values(page)).toMatchObject({ 'money-amount': '1234' });

  await input.fill('');
  await input.blur();
  await expect(page.getByTestId('field-status')).toHaveText('INVALID');
});

/** @type {Array<[string, (page: import('@playwright/test').Page) => Promise<unknown>]>} */
const requiredChoiceCorrections = [
  ['Yes or no field', async page => page.getByRole('group', { name: 'Yes or no field', exact: true }).getByRole('radio', { name: 'No', exact: true }).check()],
  ['Fixed list field', async page => page.getByRole('combobox', { name: 'Fixed list field', exact: true }).selectOption({ label: 'Two' })],
  ['Fixed radio field', async page => page.getByRole('group', { name: 'Fixed radio field', exact: true }).getByRole('radio', { name: 'Alpha', exact: true }).check()],
  ['Multi select field', async page => page.getByRole('group', { name: 'Multi select field', exact: true }).getByRole('checkbox', { name: 'Blue', exact: true }).check()]
];

for (const [name, correct] of requiredChoiceCorrections) {
  test(`Core mandatory ${name} remains invalid until a choice is selected`, async ({ page }) => {
    await openControls(page);
    await fillRequiredControls(page, name);
    await expect(page.getByTestId('field-status')).toHaveText('INVALID');
    await correct(page);
    await expect(page.getByTestId('field-status')).toHaveText('VALID');
  });
}

test('Core mandatory multi select becomes invalid when its selection is removed and recovers when restored', async ({ page }) => {
  await openControls(page);
  await fillRequiredControls(page);
  const blue = page.getByRole('group', { name: 'Multi select field', exact: true }).getByRole('checkbox', { name: 'Blue', exact: true });
  await blue.uncheck();
  await expect(page.getByTestId('field-status')).toHaveText('INVALID');
  await blue.check();
  await expect(page.getByTestId('field-status')).toHaveText('VALID');
  await expect.poll(() => values(page)).toMatchObject({ 'mandatory-multi-select': ['blue'] });
});

test('Core renders the palette fallback for unsupported types and unknown launchers in both modes', async ({ page }) => {
  await page.goto('/toolkit-field-controls?palette-dispatch');
  const fallbackIds = [
    'palette-unsupported-read', 'palette-unsupported-write', 'palette-unknown-launcher-read', 'palette-unknown-launcher-write'
  ];
  for (const id of fallbackIds) {
    const field = page.getByTestId(id);
    await expect(field.getByText('Field type not supported', { exact: true }), id).toBeVisible({ timeout: controlsReadyTimeoutMs });
    await expect(field.getByRole('textbox'), id).toHaveCount(0);
  }
});

test('Core complex writer clears a nested value while retaining its sibling and parent values', async ({ page }) => {
  await page.goto('/toolkit-field-controls?structured-fields');
  const fields = page.getByTestId('structured-fields');
  await expect(fields.getByRole('heading', { name: 'Structured field controls', exact: true })).toBeVisible({ timeout: controlsReadyTimeoutMs });

  const parentLine = fields.getByRole('textbox', { name: 'Complex line (Optional)', exact: true });
  const city = fields.getByRole('textbox', { name: 'City (Optional)', exact: true });
  const country = fields.getByRole('textbox', { name: 'Country (Optional)', exact: true });
  const values = fields.getByTestId('structured-values');
  await parentLine.fill('Retained parent');
  await city.fill('London');
  await country.fill('UK');

  await expect.poll(async () => JSON.parse(await values.innerText())).toEqual({
    'structured-complex': {
      'complex-line': 'Retained parent',
      'complex-address': { 'complex-city': 'London', 'complex-country': 'UK' }
    }
  });

  await city.fill('');
  await city.blur();
  await expect.poll(async () => JSON.parse(await values.innerText())).toEqual({
    'structured-complex': {
      'complex-line': 'Retained parent',
      'complex-address': { 'complex-city': '', 'complex-country': 'UK' }
    }
  });
  await expect(city).toHaveValue('');
  await expect(country).toHaveValue('UK');
  await expect(parentLine).toHaveValue('Retained parent');
});

test('Core complex writer propagates a nested required field’s validity to its parent form', async ({ page }) => {
  await page.goto('/toolkit-field-controls?required-structured-field');
  const fixture = page.getByTestId('required-structured-field');
  await expect(fixture.getByRole('heading', { name: 'Mandatory structured field controls', exact: true })).toBeVisible({
    timeout: controlsReadyTimeoutMs
  });

  const line = fixture.getByRole('textbox', { name: 'Required line', exact: true });
  const formStatus = fixture.getByTestId('required-structured-status');
  const complexStatus = fixture.getByTestId('required-complex-status');
  const values = fixture.getByTestId('required-structured-values');

  await expect(line).toHaveValue('');
  await expect(complexStatus).toHaveText('INVALID');
  await expect(formStatus).toHaveText('INVALID');
  await expect(line).toHaveClass(/\bng-invalid\b/);

  await line.fill('Required value');
  await expect(complexStatus).toHaveText('VALID');
  await expect(formStatus).toHaveText('VALID');
  await expect(line).toHaveClass(/\bng-valid\b/);
  await expect.poll(async () => JSON.parse(await values.innerText())).toEqual({
    'required-complex': { 'required-line': 'Required value' }
  });

  await line.fill('');
  await line.blur();
  await expect(complexStatus).toHaveText('INVALID');
  await expect(formStatus).toHaveText('INVALID');
  await expect(line).toHaveClass(/\bng-invalid\b/);
  await expect.poll(async () => JSON.parse(await values.innerText())).toEqual({
    'required-complex': { 'required-line': '' }
  });

  await line.fill('Corrected value');
  await expect(complexStatus).toHaveText('VALID');
  await expect(formStatus).toHaveText('VALID');
  await expect(line).toHaveClass(/\bng-valid\b/);
  await expect.poll(async () => JSON.parse(await values.innerText())).toEqual({
    'required-complex': { 'required-line': 'Corrected value' }
  });
});

test('Core required rich text validates supplied document body text without counting its title', async ({ page }) => {
  const fields = page.getByTestId('document-rich-text');
  const preview = fields.locator('ccd-field-read ccd-read-rich-text-area-field');
  const notes = fields.getByRole('textbox', { name: 'Required document notes', exact: true });
  const status = fields.getByTestId('document-notes-status');
  const value = fields.getByTestId('document-notes-value');

  await test.step('text in the document body satisfies required validation', async () => {
    await page.goto('/toolkit-field-controls?document-rich-text=body');
    await expect(fields.getByRole('heading', { name: 'Document rich text', exact: true })).toBeVisible({ timeout: controlsReadyTimeoutMs });
    await expect(preview.locator('p').filter({ hasText: /\S/u })).toHaveText(['Draft document title', 'Second paragraph']);
    await expect(notes.locator('p').filter({ hasText: /\S/u })).toHaveText(['Draft document title', 'Second paragraph']);
    await expect(status).toHaveText('VALID');
  });

  for (const form of ['blank', 'head', 'title', 'metadata']) {
    await test.step(`a title alone does not satisfy required validation (${form})`, async () => {
      await page.goto(`/toolkit-field-controls?document-rich-text=${form}`);
      await expect(fields.getByRole('heading', { name: 'Document rich text', exact: true })).toBeVisible({ timeout: controlsReadyTimeoutMs });
      await expect(preview).toBeAttached();
      await expect(preview).toHaveText('');
      await expect(notes).toHaveAttribute('aria-required', 'true');
      await expect(status).toHaveText('INVALID');
      await expect(notes).toHaveText('');
      await expect.poll(async () => JSON.parse(await value.innerText())).toEqual({ 'document-notes': '' });
    });
  }

  await test.step('an ordinary body fragment keeps both paragraphs', async () => {
    await page.goto('/toolkit-field-controls?document-rich-text=fragment');
    await expect(fields.getByRole('heading', { name: 'Document rich text', exact: true })).toBeVisible({ timeout: controlsReadyTimeoutMs });
    await expect(notes.locator('p')).toHaveText(['Draft document title', 'Second paragraph']);
    await expect(status).toHaveText('VALID');
  });
});
