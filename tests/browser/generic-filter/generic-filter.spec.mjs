import { collectPageDiagnostics, finishPageDiagnostics } from '../diagnostics/font-diagnostics.mjs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.afterEach(finishPageDiagnostics);

async function value(page, name) {
  return JSON.parse(await page.getByTestId(name).innerText());
}

function widgetState(page) {
  return page.evaluate(() => window.genericFilterFixture());
}

async function persistedFields(page) {
  const setting = await value(page, 'persisted');
  return setting ? Object.fromEntries(setting.fields.map(({ name, value }) => [name, value])) : null;
}

async function selectSuggestion(page, input, term, name) {
  await input.fill(term);
  await expect(page.getByRole('option', { name, exact: true })).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
}

test('Work Allocation composes scalar service, booking location, person, task and work-type fields', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter');
  const widget = page.locator('xuilib-generic-filter');
  await expect(widget.getByRole('combobox', { name: 'Service', exact: true })).toHaveValue('A');
  expect(await page.getByTestId('persisted').innerText()).toBe('null');
  expect((await widgetState(page)).taskControlTypes).toEqual({
    task: true,
    taskTypeId: true,
    taskTypeName: true,
    taskNameInput: true,
  });

  const location = widget.getByRole('combobox', { name: 'Find a work location' });
  await expect(location).toBeEnabled();
  await selectSuggestion(page, location, 'Court Alpha', 'Court Alpha');
  await expect(widget.getByRole('radio', { name: 'Search for a location', exact: true })).toBeChecked();
  await expect.poll(() => value(page, 'work-lookup')).toEqual({
    url: 'api/locations/getLocations', serviceIds: 'A', type: 'case-management', term: 'Court Alpha',
    booking: [{ service: 'A', locations: [] }],
  });

  const person = widget.getByRole('combobox', { name: 'select a person' });
  await expect(person).toHaveAttribute('id', 'inputSelectPersonperson');
  await selectSuggestion(page, person, 'Alex', 'Alex Example (alex@example.com)');
  await expect.poll(() => value(page, 'person-lookup')).toEqual({
    searchTerm: 'Alex', userRole: 'Legal Ops', services: ['A'], userIncluded: false,
  });

  const task = widget.getByRole('combobox', { name: 'select a task name' });
  await expect(task).toHaveAttribute('id', 'inputSelectTaskNametask');
  await selectSuggestion(page, task, 'Review', 'Review task');
  await expect.poll(() => value(page, 'task-service')).toBe('A');
  const workType = widget.getByRole('combobox', { name: 'Search for a work type by name' });
  await selectSuggestion(page, workType, 'routine', 'Routine work');
  await widget.getByRole('link', { name: 'Add work type' }).click();

  await widget.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('apply-count')).toHaveText('1');
  await expect.poll(() => persistedFields(page)).toMatchObject({
    service: ['A'], 'location-scope': ['search'],
    location: [{ epimms_id: 'work-1', site_name: 'Court Alpha' }],
    person: [{ domain: 'Legal Ops', email: 'alex@example.com', id: 'person-1', name: 'Alex Example', knownAs: 'Alex' }],
    task: [{ task_type_id: 'review', task_type_name: 'Review task' }],
    'work-types': [{ key: 'routine', label: 'Routine work' }],
  });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('core-generic-filter-work-default')));
  expect(stored).toMatchObject({ ownerHash: 'a'.repeat(64), reset: false });

  await task.fill('');
  await expect.poll(async () => (await widgetState(page)).form.task).toEqual({ task_type_id: null, task_type_name: null });
  await widget.getByRole('radio', { name: 'All locations' }).check();
  await expect(location).toHaveValue('');
  await expect.poll(async () => (await widgetState(page)).form.location).toEqual([]);
});

test('Generic Filter select-all checks and clears every checkbox through the rendered control', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=checkbox');
  const widget = page.locator('xuilib-generic-filter');
  const selectAll = widget.getByRole('checkbox', { name: 'All services' });
  const services = [selectAll, widget.getByRole('checkbox', { name: 'Alpha service' }), widget.getByRole('checkbox', { name: 'Beta service' })];

  await selectAll.check();
  for (const checkbox of services) await expect(checkbox).toBeChecked();
  await expect.poll(async () => (await widgetState(page)).form.services).toEqual([true, true, true]);

  await selectAll.uncheck();
  for (const checkbox of services) await expect(checkbox).not.toBeChecked();
  await expect.poll(async () => (await widgetState(page)).form.services).toEqual([false, false, false]);
});

test('CommonLib source-shaped Generic Filter renders three field types and persists their session values', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=source-example');
  const widget = page.locator('xuilib-generic-filter');
  const form = widget.locator('form');
  expect(await form.evaluate(element => [...element.children]
    .filter(child => child.classList.contains('contain-classes'))
    .map(child => child.querySelector('.xui-generic-filter')?.id)))
    .toEqual(['example1', 'example2', 'example3']);
  await expect(form.locator('.govuk-checkboxes__item input')).toHaveCount(5);
  await expect(form.locator('.govuk-radios__item input')).toHaveCount(5);
  await expect(form.locator('select.govuk-select option')).toHaveCount(6);
  await expect(widget.getByRole('option', { name: 'Yellow' })).toHaveAttribute('value', 'yellow');
  expect(Object.keys((await widgetState(page)).form)).toEqual(['example1', 'example2', 'example3']);
  await expect(widget.getByRole('button', { name: 'cancel' })).toBeVisible();
  await expect(form.locator('button#cancelFilter')).toBeVisible();
  await widget.getByRole('button', { name: 'apply' }).click();
  expect((await widgetState(page)).valid).toBe(false);
  await expect(page.getByTestId('persisted')).toHaveText('null');

  await widget.getByRole('checkbox', { name: 'Fernando Alonso' }).check();
  await widget.getByRole('radio', { name: 'Tinky Winky' }).check();
  await widget.getByRole('combobox', { name: 'Sample3 title' }).selectOption('yellow');
  expect((await widgetState(page)).valid).toBe(true);
  await widget.getByRole('button', { name: 'apply' }).click();
  await expect.poll(() => persistedFields(page)).toEqual({
    example1: ['Fernando Alonso'],
    example2: ['Tinky Winky'],
    example3: ['yellow'],
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('examples') ?? 'null')))
    .toMatchObject({ id: 'examples', reset: false, fields: [
      { name: 'example1', value: ['Fernando Alonso'] },
      { name: 'example2', value: ['Tinky Winky'] },
      { name: 'example3', value: ['yellow'] },
    ] });
  await form.locator('button#cancelFilter').click();
  await expect.poll(() => persistedFields(page)).toEqual({ example1: ['Fernando Alonso'] });
  expect((await widgetState(page)).form.example1).toEqual([true, false, false, false, false]);
});

test('filter stream restores an owner-scoped setting after user details load', async ({ page }) => {
  await page.goto('/generic-filter?mode=identity');
  await expect(page.getByTestId('persisted')).toHaveText('null');
  await expect(page.getByTestId('identity-loaded')).toHaveText('false');

  await page.getByRole('button', { name: 'Load user details' }).click();

  await expect(page.getByTestId('identity-loaded')).toHaveText('true');
  await expect.poll(() => value(page, 'persisted')).toEqual({
    id: 'core-generic-filter-identity-default',
    fields: [{ name: 'service', value: ['B'] }],
    ownerHash: 'a'.repeat(64),
  });

  const savedBytes = await page.evaluate(() => localStorage.getItem('core-generic-filter-identity-default'));
  await page.getByRole('button', { name: 'Clear user details' }).click();
  await expect(page.getByTestId('persisted')).toHaveText('null');
  expect(await page.evaluate(() => localStorage.getItem('core-generic-filter-identity-default'))).toBe(savedBytes);

  await page.getByRole('button', { name: 'Load user details' }).click();
  await expect.poll(() => value(page, 'persisted')).toEqual({
    id: 'core-generic-filter-identity-default',
    fields: [{ name: 'service', value: ['B'] }],
    ownerHash: 'a'.repeat(64),
  });

  await page.getByRole('button', { name: 'Switch user' }).click();
  await expect(page.getByTestId('persisted')).toHaveText('null');
  expect(await page.evaluate(() => localStorage.getItem('core-generic-filter-identity-default'))).toBeNull();
});

test('Work Allocation checkbox service lookup omits services_all and disabling clears all selected locations', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=checkbox');
  const widget = page.locator('xuilib-generic-filter');
  await widget.getByRole('checkbox', { name: 'All services' }).check();
  await expect(widget.getByRole('checkbox', { name: 'Alpha service' })).toBeChecked();
  await expect(widget.getByRole('checkbox', { name: 'Beta service' })).toBeChecked();

  const input = widget.getByRole('combobox', { name: 'Find a work location' });
  for (const name of ['Court Alpha', 'Court Beta', 'Court Gamma']) {
    await input.fill(name);
    await expect(page.getByRole('option')).toHaveText([name]);
    await input.press('ArrowDown');
    await input.press('Enter');
    await widget.getByRole('link', { name: 'Add location' }).click();
    await expect(input).toHaveValue('');
  }
  await expect.poll(() => value(page, 'work-lookup')).toEqual({
    url: 'api/locations/getLocations', serviceIds: 'A,B', type: 'case-management', term: 'Court Gamma',
    booking: [{ service: 'A', locations: [] }],
  });
  await expect(widget.locator('.location-selection a')).toHaveText(['Court Alpha', 'Court Beta', 'Court Gamma']);
  await widget.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(async () => (await persistedFields(page))?.services).toEqual(['services_all', 'A', 'B']);
  await widget.getByRole('radio', { name: 'All locations' }).check();
  await expect(widget.locator('.location-selection')).toHaveCount(0);
  await expect.poll(async () => (await widgetState(page)).form.location).toEqual([]);
  await expect(input).toBeEnabled();
});

test('Generic Filter location input requires a service and clears its warning after selection', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=staff');
  const widget = page.locator('xuilib-generic-filter');
  const service = widget.locator('#user-services exui-search-service input');
  const location = widget.getByRole('combobox', { name: 'Search for a location by name' });

  await expect(widget.getByText('Please select a service')).toHaveCount(0);
  await location.fill('x');
  await expect(widget.getByText('Please select a service')).toBeVisible();
  await location.clear();

  await service.fill('all');
  const allOption = page.getByRole('listbox').getByRole('option', { name: 'All', exact: true });
  await expect(allOption).toBeVisible();
  await allOption.click();
  await widget.getByRole('link', { name: 'Add service' }).click();
  await expect(widget.locator('#user-services .hmcts-filter__tag')).toHaveText('All');
  await expect(widget.getByText('Please select a service')).toHaveCount(0);
});

test('Staff Admin titles its combobox, filters skills, and persists venue records from option-object services', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=staff');
  const widget = page.locator('xuilib-generic-filter');
  const service = widget.locator('#user-services exui-search-service input');
  const skills = widget.getByRole('combobox', { name: 'Skills' });
  const location = widget.getByRole('combobox', { name: 'Search for a location by name' });
  await expect(service).toHaveAccessibleName('Service');
  await expect(widget.getByRole('heading', { name: 'Service', exact: true })).toHaveCount(1);
  await expect(skills.getByRole('option', { name: 'Unmatched skill' })).toHaveCount(1);

  await service.fill('all');
  await expect(page.getByRole('listbox').getByRole('option', { name: 'All', exact: true })).toBeVisible();
  await expect(service).toHaveAttribute('aria-expanded', 'true');
  const audit = await new AxeBuilder({ page }).include('#user-services').include('.cdk-overlay-container')
    .withRules(['label', 'aria-input-field-name', 'aria-required-attr', 'aria-valid-attr-value', 'duplicate-id']).analyze();
  expect(audit.violations).toEqual([]);
  const ids = await page.locator('[id]').evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(ids).size).toBe(ids.length);
  await service.press('Enter');
  await widget.getByRole('link', { name: 'Add service' }).click();
  await expect(widget.locator('#user-services .hmcts-filter__tag')).toHaveText('All');
  await expect(skills.getByRole('option', { name: 'Unmatched skill' })).toHaveCount(0);

  await location.fill('different site');
  await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible();
  await selectSuggestion(page, location, 'ciVic', 'Civic hall');
  await expect.poll(() => value(page, 'reference-codes')).toEqual(['A', 'B']);
  await expect(page.getByTestId('work-lookup')).toHaveText('null');
  await widget.getByRole('link', { name: 'Add location' }).click();
  await expect(widget.locator('#user-location .hmcts-filter__tag')).toHaveText('Civic hall');

  await widget.getByRole('button', { name: 'Search' }).click();
  await expect.poll(() => persistedFields(page)).toMatchObject({
    'user-services': [{ key: 'A', label: 'Alpha service' }, { key: 'B', label: 'Beta service' }],
    'user-location': [{ epimms_id: 'venue-1', venue_name: 'Civic hall' }],
  });
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('core-generic-filter-staff-default')));
  expect(stored.reset).toBe(false);

  await widget.locator('#user-services').getByRole('link', { name: 'All', exact: true }).click();
  await expect(widget.getByText('Please select a service')).toBeVisible();
  await expect(skills.getByRole('option', { name: 'Unmatched skill' })).toHaveCount(1);
  await widget.getByRole('button', { name: 'Search' }).click();
  await expect.poll(async () => (await persistedFields(page))?.['user-services']).toEqual([]);
});

test('two composed service fields each have a unique input and a label that focuses only that input', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=services');
  const widget = page.locator('xuilib-generic-filter');
  for (const [name, title, option, term] of [
    ['primary-service', 'Primary service', 'Alpha service', 'alpha'],
    ['secondary-service', 'Secondary service', 'Beta service', 'beta'],
  ]) {
    const field = widget.locator('#' + name);
    const label = field.locator('h3 label');
    const input = field.getByRole('combobox');
    await expect(label).toHaveText(title);
    await expect(input).toHaveAccessibleName(title);
    await expect(label).toHaveAttribute('for', await input.getAttribute('id'));
    await label.click();
    await expect(input).toBeFocused();
    await selectSuggestion(page, input, term, option);
    await field.getByRole('link', { name: 'Add service' }).click();
    await expect(field.locator('.hmcts-filter__tag')).toHaveText(option);
  }
  const ids = await widget.locator('[id]').evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(ids).size).toBe(ids.length);
});

test('invalid Apply exposes template errors and Reset rebinds edits to the active form', async ({ page }) => {
  collectPageDiagnostics(page);
  await page.goto('/generic-filter?mode=validation');
  const widget = page.locator('xuilib-generic-filter');
  const name = widget.getByRole('textbox', { name: 'Name' });
  const email = widget.getByRole('textbox', { name: 'Email' });
  await expect(widget.locator('[id="name"]')).toHaveCount(1);
  await expect(widget.locator('[id="name-group"]')).toHaveCount(1);
  await expect(widget.locator('[id="email"]')).toHaveCount(1);
  await expect(widget.locator('[id="email-group"]')).toHaveCount(1);
  await expect(widget.getByText('Validation filters')).toBeVisible();
  await expect(name).toHaveValue('Seed name');
  await name.fill('ab');
  await email.fill('invalid');
  await widget.getByRole('checkbox', { name: 'Caseworker' }).check();
  await widget.getByRole('checkbox', { name: 'Administrator' }).check();
  await widget.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('apply-count')).toHaveText('1');
  expect(await value(page, 'errors')).toEqual([
    { name: 'name', error: 'Enter at least three characters' },
    { name: 'roles', error: 'Select only one role' },
  ]);
  await expect(widget.getByText('Select only one role')).toBeVisible();
  await expect(widget.getByText('Enter an email address')).toBeVisible();
  await expect(page.getByTestId('persisted')).toHaveText('null');

  await widget.getByRole('checkbox', { name: 'Administrator' }).uncheck();
  await widget.getByRole('button', { name: 'Reset to default' }).click();
  await expect(page.getByTestId('cancel-count')).toHaveText('1');
  await expect(name).toHaveValue('Default name');
  expect((await value(page, 'persisted')).reset).toBe(true);
  await expect(page.getByTestId('errors')).toHaveText('null');

  await widget.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(async () => (await widgetState(page)).submitted).toBe(true);
  await expect.poll(async () => (await value(page, 'persisted'))?.reset).toBe(false);
  await name.fill('next name');
  await expect.poll(async () => (await widgetState(page)).submitted).toBe(false);
});
