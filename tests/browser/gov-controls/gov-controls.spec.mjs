import { test, expect } from '@playwright/test';

test('the combined form entries render one shared fieldset and label implementation', async ({ page }) => {
  await page.goto('/primitives');
  const caseName = page.getByRole('textbox', { name: /Case name/ });
  await expect(caseName).toBeVisible();
  await expect(caseName).toHaveAttribute('id', 'caseName');
  await expect(page.locator('label[for="caseName"]')).toContainText('Case name');
  await expect(page.getByRole('heading', { level: 1, name: /Case name/ })).toBeVisible();
  await page.getByRole('button', { name: 'Toggle label heading' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Case name/ })).toHaveCount(0);
  await expect(caseName).toBeVisible();
  await expect(page.locator('label[for="caseName"]')).toHaveAttribute('for', 'caseName');
  await page.getByRole('button', { name: 'Toggle label heading' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Case name/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Shared choices' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Shared field', exact: true })).toBeVisible();
  const sharedFieldset = page.locator('xuilib-gov-uk-fieldset').filter({ has: page.getByRole('group', { name: 'Shared choices' }) });
  await expect(sharedFieldset).toHaveCount(1);
  await expect(sharedFieldset.locator('xuilib-gov-label')).toHaveCount(1);
});

test('the shared label supports the legacy raw and translated label modes', async ({ page }) => {
  await page.goto('/primitives');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.locator('label[for="raw-label"]')).toHaveText('Synthetic name');
  await expect(page.locator('label[for="translated-label"]')).toHaveText('Enw synthetig');
  await expect(page.locator('#raw-label')).toHaveAccessibleName('Synthetic name');
  await expect(page.locator('#translated-label')).toHaveAccessibleName('Enw synthetig');
  await expect(page.locator('#input-label')).toHaveAccessibleName('Enw synthetig');
});

test('remaining GOV.UK controls update their reactive form values through real browser input', async ({ page }) => {
  await page.goto('/gov-controls');
  const radios = page.locator('xuilib-gov-uk-radios .govuk-radios');
  await expect(radios).toBeVisible();
  await expect(radios).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('Synthetic notes');
  await expect(page.getByTestId('notes-value')).toHaveText('Synthetic notes');
  await page.getByRole('checkbox', { name: 'First choice' }).check();
  await page.getByRole('checkbox', { name: 'Second choice' }).check();
  await expect(page.getByTestId('choices-value')).toHaveText('first,second');
  await page.getByRole('checkbox', { name: 'First choice' }).uncheck();
  await expect(page.getByTestId('choices-value')).toHaveText('second');
  const standaloneCheckbox = page.getByRole('checkbox', { name: 'Standalone choice', exact: true });
  await expect(standaloneCheckbox).toBeVisible();
  await expect(standaloneCheckbox).toHaveAttribute('id', 'direct-checkbox');
  await expect(standaloneCheckbox).toHaveAttribute('name', 'directCheckbox');
  await expect(standaloneCheckbox).not.toBeChecked();
  await standaloneCheckbox.check();
  await expect(standaloneCheckbox).toBeChecked();
  await expect(page.getByTestId('direct-checkbox-value')).toHaveText('true');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(page.getByTestId('radio-value')).toHaveText('no');
  await page.getByRole('radio', { name: 'No', exact: true }).press('ArrowLeft');
  await expect(page.getByTestId('radio-value')).toHaveText('yes');
  await page.getByLabel('Document', { exact: true }).setInputFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from('Synthetic document') });
  await expect(page.getByTestId('file-value')).toContainText('synthetic.txt');
});

test('GOV.UK checkbox options preserve insertion order and remove only the unchecked value', async ({ page }) => {
  await page.goto('/gov-controls?checkbox-lifecycle');
  const group = page.getByTestId('service-selections');
  const alpha = group.getByRole('checkbox', { name: 'Alpha service', exact: true });
  const beta = group.getByRole('checkbox', { name: 'Beta service', exact: true });
  const gamma = group.getByRole('checkbox', { name: 'Gamma service', exact: true });
  const formValue = async () => JSON.parse(await page.getByTestId('service-form-value').innerText());

  await expect(alpha).toBeChecked();
  await expect.poll(formValue).toEqual({ name: '', selections: ['alpha'] });
  await alpha.uncheck();
  await expect.poll(formValue).toEqual({ name: '', selections: [] });
  await page.getByRole('button', { name: 'Seed Alpha service', exact: true }).click();
  await expect(alpha).toBeChecked();
  await expect.poll(formValue).toEqual({ name: '', selections: ['alpha'] });

  await gamma.check();
  await beta.check();
  await expect.poll(formValue).toEqual({ name: '', selections: ['alpha', 'gamma', 'beta'] });

  await alpha.uncheck();
  await expect.poll(formValue).toEqual({ name: '', selections: ['gamma', 'beta'] });
  await expect(beta).toBeChecked();
  await expect(gamma).toBeChecked();

  await gamma.uncheck();
  await expect.poll(formValue).toEqual({ name: '', selections: ['beta'] });
  await beta.uncheck();
  await expect.poll(formValue).toEqual({ name: '', selections: [] });
  for (const option of [alpha, beta, gamma]) await expect(option).not.toBeChecked();
  await expect(group.locator('.govuk-checkboxes-multi-column__single')).toHaveCount(2);

  const error = group.locator('#service-selections-error');
  await expect(error).toHaveCount(0);
  await page.getByRole('button', { name: 'Show service selection error', exact: true }).click();
  await expect(group.locator('.govuk-form-group')).toHaveClass(/govuk-form-group--error/);
  await expect(error).toBeVisible();
  await expect(error).toContainText('Choose at least one service');
});

test('GOV.UK controls preserve CommonLib raw labels when the language changes', async ({ page }) => {
  let phrases = [];
  await page.route('**/translations/cy', async route => {
    phrases = route.request().postDataJSON().phrases;
    await route.fulfill({ json: { translations: Object.fromEntries(phrases.map(phrase => [phrase, `cy:${phrase}`])) } });
  });
  await page.goto('/gov-controls');
  const request = page.waitForRequest('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await request;

  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'First choice' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeVisible();
  for (const phrase of ['Notes', 'First choice', 'Yes', 'Document']) expect(phrases).not.toContain(phrase);
});

test('textarea instances have unique existing hint and error targets', async ({ page }) => {
  await page.goto('/gov-controls');
  const cases = [
    ['Notes', 'notes', 'Notes remain available'],
    ['Other notes', 'other', 'Empty-hint value remains available'],
    ['No hint', 'missing', 'Absent-hint value remains available']
  ];
  for (const [name, id, value] of cases) {
    const control = page.getByRole('textbox', { name, exact: true });
    await control.fill(value);
    if (id === 'notes') {
      await expect(control).toHaveAttribute('aria-describedby', `${id}-hint`);
      await expect(page.locator(`[id="${id}-hint"]`)).toHaveCount(1);
    } else {
      await expect(control).not.toHaveAttribute('aria-describedby');
    }
  }
  await page.getByRole('button', { name: 'Show errors' }).click();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveAttribute('aria-describedby', 'notes-hint notes-error');
  await expect(page.getByRole('textbox', { name: 'Other notes', exact: true })).toHaveAttribute('aria-describedby', 'other-error');
  await expect(page.getByRole('textbox', { name: 'No hint', exact: true })).toHaveAttribute('aria-describedby', 'missing-error');
  await expect(page.locator('#notes-error')).toContainText('Required');
  for (const [name, , value] of cases) await expect(page.getByRole('textbox', { name, exact: true })).toHaveValue(value);
  await page.getByRole('button', { name: 'Empty errors' }).click();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveAttribute('aria-describedby', 'notes-hint');
  for (const name of ['Other notes', 'No hint']) await expect(page.getByRole('textbox', { name, exact: true })).not.toHaveAttribute('aria-describedby');
  for (const [name, , value] of cases) await expect(page.getByRole('textbox', { name, exact: true })).toHaveValue(value);
  await page.getByRole('button', { name: 'Clear errors' }).click();
  for (const [name, , value] of cases) {
    const control = page.getByRole('textbox', { name, exact: true });
    await expect(control).not.toHaveAttribute('aria-invalid', 'true');
    await expect(control).toHaveValue(value);
  }
});

test('configured supplied errors render against their target ids with their configured messages', async ({ page }) => {
  await page.goto('/gov-controls?configured-errors');
  const suppliedErrors = page.getByTestId('supplied-error-messages');

  await expect(page.locator('xuilib-gov-uk-textarea [id="notes-error"]')).toHaveCount(0);
  await expect(suppliedErrors.locator('[id="notes-error"]')).toHaveCount(0);
  await expect(suppliedErrors.locator('[id="priority-error"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle supplied errors', exact: true }).click();

  await expect(page.locator('xuilib-gov-uk-textarea [id="notes-error"]'))
    .toHaveText('Error:Enter notes');
  await expect(suppliedErrors.locator('[id="notes-error"]')).toHaveText('Error:Enter notes');
  await expect(suppliedErrors.locator('[id="priority-error"]')).toHaveText('Error:Choose a priority');
});


test('migrated controls expose errors and remove missing error descriptions when messages clear', async ({ page }) => {
  await page.goto('/gov-controls');
  const controls = [page.getByRole('textbox', { name: 'Notes', exact: true }), page.getByLabel('Document', { exact: true }), page.getByRole('checkbox', { name: 'First choice' })];
  await page.getByRole('button', { name: 'Show errors', exact: true }).click();
  for (const control of controls) {
    await expect(control).toHaveAttribute('aria-invalid', 'true');
    await expect(control).toHaveAccessibleDescription(/Required/);
  }
  await page.getByRole('button', { name: 'Empty errors', exact: true }).click();
  for (const control of controls) {
    await expect(control).not.toHaveAttribute('aria-describedby', /-error(?:\s|$)/);
    const references = (await control.getAttribute('aria-describedby')).split(/\s+/);
    for (const id of references) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
  }
  await page.getByRole('button', { name: 'Clear errors', exact: true }).click();
  for (const control of controls) await expect(control).not.toHaveAttribute('aria-invalid', 'true');
});

test('migrated controls support form reset and have no automated accessibility violations', async ({ page }) => {
  await page.goto('/gov-controls');
  await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('Before reset');
  await page.getByRole('checkbox', { name: 'First choice' }).check();
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: 'Reset form', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue('');
  await expect(page.getByRole('checkbox', { name: 'First choice' })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).not.toBeChecked();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
});

test('the standalone GOV.UK radio entry binds the configured radio to its reactive control', async ({ page }) => {
  await page.goto('/gov-controls');
  const radio = page.getByRole('radio', { name: 'Standalone yes', exact: true });
  await expect(radio).toHaveAttribute('id', 'standalone-yes');
  await radio.check();
  await expect(page.getByTestId('standalone-radio-value')).toHaveText('yes');
});

test('radio group error descriptions follow the rendered error message state', async ({ page }) => {
  await page.goto('/gov-controls');
  const fieldset = page.getByRole('group', { name: 'Answer' });
  await expect(fieldset).toHaveAttribute('aria-describedby', 'answer-hint');
  await page.getByRole('button', { name: 'Show errors', exact: true }).click();
  await expect(fieldset).toHaveAttribute('aria-describedby', 'answer-hint answer-error');
  await expect(page.locator('#answer-error')).toContainText('Required');
  await page.getByRole('button', { name: 'Empty errors', exact: true }).click();
  await expect(fieldset).toHaveAttribute('aria-describedby', 'answer-hint');
  await expect(page.locator('#answer-error')).toHaveCount(0);
});
