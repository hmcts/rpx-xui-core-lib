import { expect, test } from '@playwright/test';

const result = page => page.getByTestId('persisted');
const errors = page => page.getByTestId('errors');
const formValue = page => page.evaluate(() => window.genericFilterFixture().form);

test('advanced filter select-all persists concrete keys and supports deselection', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=default');
  const allCategories = page.getByRole('checkbox', { name: 'All categories', exact: true });
  const civil = page.getByRole('checkbox', { name: 'Civil category', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family category', exact: true });
  const apply = page.getByRole('button', { name: 'Apply', exact: true });

  await allCategories.check();
  await expect(allCategories).toBeChecked();
  await expect(civil).toBeChecked();
  await expect(family).toBeChecked();
  await apply.click();
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields)
    .toEqual([{ name: 'categories', value: ['all', 'civil', 'family'] }]);

  await family.uncheck();
  await expect(allCategories).not.toBeChecked();
  await expect(civil).toBeChecked();
  await expect(family).not.toBeChecked();
  await apply.click();
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields)
    .toEqual([{ name: 'categories', value: ['civil'] }]);
});

test('advanced filter maximum selection reports a field error and does not persist invalid values', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=limits');
  await page.getByRole('checkbox', { name: 'Civil category', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Family category', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(errors(page)).toContainText('Choose at most one category');
  await expect(result(page)).toHaveText('null');

  await page.getByRole('checkbox', { name: 'Family category', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(errors(page)).toHaveText('null');
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields)
    .toEqual([{ name: 'categories', value: ['civil'] }]);
});

test('CommonLib coverage filter requires a service before persisting to session storage', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=coverage&persistence=session');
  const civil = page.getByRole('checkbox', { name: 'Civil', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family', exact: true });
  await page.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page.locator('#services-error')).toHaveText(/Select a service/);
  await expect(result(page)).toHaveText('null');
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), 'core-generic-filter-advanced-coverage'))
    .toBeNull();

  await page.reload();
  await expect(civil).not.toBeChecked();
  await expect(family).not.toBeChecked();
  await expect(result(page)).toHaveText('null');
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), 'core-generic-filter-advanced-coverage'))
    .toBeNull();
});

test('CommonLib coverage filter persists its selected service, urgency and region together', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=coverage&persistence=session');
  const civil = page.getByRole('checkbox', { name: 'Civil', exact: true });
  const urgent = page.getByRole('radio', { name: 'Urgent', exact: true });
  const region = page.getByLabel('Region', { exact: true });
  await civil.check();
  await urgent.check();
  await region.selectOption('london');
  await page.getByRole('button', { name: 'Apply filters' }).click();

  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual([
    { name: 'services', value: ['civil'] },
    { name: 'urgency', value: ['urgent'] },
    { name: 'region', value: ['london'] },
  ]);
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), 'core-generic-filter-advanced-coverage'))
    .toContain('civil');

  await page.reload();
  await expect(civil).toBeChecked();
  await expect(urgent).toBeChecked();
  await expect(region).toHaveValue('london');
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual([
    { name: 'services', value: ['civil'] },
    { name: 'urgency', value: ['urgent'] },
    { name: 'region', value: ['london'] },
  ]);
});

test('CommonLib coverage filter persists the maximum allowed service selection after reload', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=coverage&persistence=session');
  const civil = page.getByRole('checkbox', { name: 'Civil', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family', exact: true });
  await civil.check();
  await family.check();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(result(page)).toContainText('civil');
  await expect(result(page)).toContainText('family');

  await page.reload();
  await expect(civil).toBeChecked();
  await expect(family).toBeChecked();
  await expect(result(page)).toContainText('civil');
  await expect(result(page)).toContainText('family');
});

test('CommonLib coverage filter keeps the last valid filter when an empty submission fails validation', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=coverage&persistence=session');
  const family = page.getByRole('checkbox', { name: 'Family', exact: true });
  await family.check();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(result(page)).toContainText('family');

  await family.uncheck();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('#services-error')).toHaveText(/Select a service/);
  await expect(result(page)).toContainText('family');

  await page.reload();
  await expect(family).toBeChecked();
  await expect(result(page)).toContainText('family');
});

test('CommonLib coverage filter cancel restores the last applied selection', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=coverage&persistence=session');
  await page.getByRole('checkbox', { name: 'Family', exact: true }).check();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(result(page)).toContainText('family');

  await page.getByRole('checkbox', { name: 'Civil', exact: true }).check();
  await page.getByRole('button', { name: 'Cancel changes' }).click();
  await expect(page.getByRole('checkbox', { name: 'Family', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Civil', exact: true })).not.toBeChecked();
  await expect(result(page)).toContainText('family');
});

test('advanced filter required text and email reject invalid input before saving valid values', async ({ page }) => {
  const storageKey = 'core-generic-filter-advanced-text';
  await page.goto('/generic-filter?mode=advanced&feature=text&persistence=session');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#name-error')).toContainText('Enter at least three characters');
  await expect(page.locator('#email-error')).toContainText('Enter an email');
  await expect(result(page)).toHaveText('null');
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  await page.getByLabel('Name', { exact: true }).fill('Al');
  await page.getByLabel('Email', { exact: true }).fill('not-an-email');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#name-error')).toContainText('Enter at least three characters');
  await expect(page.locator('#email-error')).toContainText('Enter a valid email');
  await expect(result(page)).toHaveText('null');
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  await page.getByLabel('Name', { exact: true }).fill('Alex');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#name-error')).toHaveCount(0);
  await expect(page.locator('#email-error')).toContainText('Enter a valid email');
  await expect(result(page)).toHaveText('null');
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  await page.getByLabel('Email', { exact: true }).fill('alex@example.test');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual([
    { name: 'name', value: ['Alex'] },
    { name: 'email', value: ['alex@example.test'] },
  ]);
  await expect(page.locator('#name-error')).toHaveCount(0);
  await expect(page.locator('#email-error')).toHaveCount(0);
  await expect(errors(page)).toHaveText('null');
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Alex');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('alex@example.test');
});

test('advanced filter conditional detail becomes required only when enabled', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=conditional');
  await expect(page.getByLabel('Detail', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Apply' }).click();
  const disabledFields = [
    { name: 'include', value: ['no'] },
    { name: 'detail', value: [''] },
  ];
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual(disabledFields);

  await page.getByRole('radio', { name: 'Include detail', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('#detail-error')).toContainText('Enter a detail');
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual(disabledFields);

  await page.getByRole('radio', { name: 'No detail', exact: true }).check();
  await expect(page.getByLabel('Detail', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(errors(page)).toHaveText('null');
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual(disabledFields);

  await page.getByRole('radio', { name: 'Include detail', exact: true }).check();
  await page.getByLabel('Detail', { exact: true }).fill('Demo hearing');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual([
    { name: 'include', value: ['yes'] },
    { name: 'detail', value: ['Demo hearing'] },
  ]);

  await page.getByLabel('Detail', { exact: true }).fill('');
  await page.getByRole('radio', { name: 'No detail', exact: true }).check();
  await expect(page.getByLabel('Detail', { exact: true })).toBeHidden();
  await expect(errors(page)).toHaveText('null');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(errors(page)).toHaveText('null');
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toEqual(disabledFields);
});

test('advanced filter conditional detail follows its controlling radio visibility', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=conditional');
  const detail = page.getByLabel('Detail', { exact: true });
  const enabled = page.getByRole('radio', { name: 'Include detail', exact: true });
  const disabled = page.getByRole('radio', { name: 'No detail', exact: true });

  await expect(detail).toBeHidden();
  await enabled.check();
  await expect(detail).toBeVisible();
  await disabled.check();
  await expect(detail).toBeHidden();
});

test('advanced filter conditional submission persists its controlling value with the detail', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=conditional');
  await page.getByRole('radio', { name: 'Include detail', exact: true }).check();
  await page.getByLabel('Detail', { exact: true }).fill('Additional case detail');
  await page.getByRole('button', { name: 'Apply' }).click();

  await expect.poll(async () => JSON.parse(await page.getByTestId('persisted').innerText())?.fields)
    .toEqual([
      { name: 'include', value: ['yes'] },
      { name: 'detail', value: ['Additional case detail'] },
    ]);
});

test('advanced filter grouped skills are restricted to the selected service', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=groups');
  await expect(page.locator('optgroup')).toHaveCount(2);
  await expect(page.locator('optgroup').nth(0)).toHaveAttribute('label', 'Civil');
  await expect(page.locator('optgroup').nth(1)).toHaveAttribute('label', 'Family');
  await expect(page.locator('optgroup option')).toHaveText(['Appeals', 'Case preparation', 'Hearings']);
  await page.getByRole('checkbox', { name: 'Civil service', exact: true }).check();
  await expect(page.locator('optgroup option')).toHaveText(['Appeals', 'Case preparation']);
  await page.getByRole('combobox', { name: 'Skills', exact: true }).selectOption('101');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('101');
});

test('advanced filter grouped skills include every selected service', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=groups');
  const civil = page.getByRole('checkbox', { name: 'Civil service', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family service', exact: true });
  const skillOptions = page.locator('optgroup option');

  await civil.check();
  await family.check();
  await expect(page.locator('optgroup')).toHaveCount(2);
  await expect(page.locator('optgroup').nth(0)).toHaveAttribute('label', 'Civil');
  await expect(page.locator('optgroup').nth(1)).toHaveAttribute('label', 'Family');
  await expect(skillOptions).toHaveText(['Appeals', 'Case preparation', 'Hearings']);
  await page.getByRole('combobox', { name: 'Skills', exact: true }).selectOption('201');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(async () => JSON.parse(await result(page).innerText())?.fields).toContainEqual({
    name: 'user-skills', value: ['201'],
  });
});

test('advanced filter person mode and role changes clear the selected person', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=person');
  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  const person = page.getByRole('combobox', { name: 'select a person' });
  const selectedPerson = { domain: 'Legal Ops', email: 'alex@example.com', id: 'person-1', name: 'Alex Example', knownAs: 'Alex' };
  const emptyPerson = { domain: null, email: null, id: null, name: null, knownAs: null };

  await expect(role).toBeVisible();
  await expect.poll(async () => (await formValue(page)).selectPerson).toBe('All');
  await expect(person).toBeEnabled();
  await page.getByRole('radio', { name: 'Assigned to a person', exact: true }).check();
  await expect(person).toBeEnabled();

  await person.fill('Alex');
  await expect(page.getByRole('option', { name: 'Alex Example (alex@example.com)', exact: true })).toBeVisible();
  await person.press('ArrowDown');
  await person.press('Enter');
  await expect.poll(async () => (await formValue(page)).person).toEqual(selectedPerson);

  await role.selectOption('Admin');
  await expect.poll(async () => (await formValue(page)).person).toEqual(emptyPerson);
  await expect.poll(async () => (await formValue(page)).findPersonControl).toBeNull();
  await expect(person).toHaveValue('');

  await person.fill('Alex');
  await expect(page.getByRole('option', { name: 'Alex Example (alex@example.com)', exact: true })).toBeVisible();
  await person.press('ArrowDown');
  await person.press('Enter');
  await expect.poll(async () => (await formValue(page)).person).toMatchObject({ email: 'alex@example.com' });
  await page.getByRole('radio', { name: 'All', exact: true }).check();
  await expect.poll(async () => (await formValue(page)).person).toEqual(emptyPerson);
  await expect.poll(async () => (await formValue(page)).findPersonControl).toBeNull();
  await expect(person).toHaveValue('');
});

test('CommonLib showCondition hides a find-person field until its controlling radio is selected', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=person-hidden&persistence=memory');
  const person = page.getByRole('combobox', { name: 'select a person' });

  await expect(page.getByRole('radio', { name: 'All', exact: true })).toBeChecked();
  await expect(person).toBeHidden();

  await page.getByRole('radio', { name: 'Specific person', exact: true }).check();
  await expect(person).toBeVisible();
});

test('advanced filter service changes restore defaults and clear dependent person state', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=person');
  const service = page.getByRole('combobox', { name: 'Service', exact: true });
  const person = page.getByRole('combobox', { name: 'select a person' });
  const form = () => formValue(page);

  await page.getByRole('radio', { name: 'Assigned to a person', exact: true }).check();
  await person.fill('Alex');
  await expect(page.getByRole('option', { name: 'Alex Example (alex@example.com)', exact: true })).toBeVisible();
  await person.press('ArrowDown');
  await person.press('Enter');
  await expect.poll(async () => (await form()).person.email).toBe('alex@example.com');

  await service.selectOption('B');
  await expect.poll(async () => (await form()).selectPerson).toBe('All');
  await expect.poll(async () => (await form()).role).toBe('Legal Ops');
  await expect.poll(async () => (await form()).person).toEqual({ domain: null, email: null, id: null, name: null, knownAs: null });
  await expect.poll(async () => (await form()).findPersonControl).toBeNull();
  await expect(person).toHaveValue('');
  await expect(page.getByRole('radio', { name: 'All', exact: true })).toBeChecked();
});

test('advanced filter nested skills retain selected identity when a service is added', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=nested');
  await page.getByRole('checkbox', { name: 'Civil service', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Appeals', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Family service', exact: true }).check();
  await expect(page.getByRole('checkbox', { name: 'Appeals', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Hearings', exact: true })).not.toBeChecked();
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Civil service', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Family service', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Appeals', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Hearings', exact: true })).not.toBeChecked();
});

test('advanced filter session persistence restores a changed selection after reload', async ({ page, browser }) => {
  const filterPath = '/generic-filter?mode=advanced&feature=choices&persistence=session';
  const primaryKey = 'core-generic-filter-advanced-choices';
  await page.goto(filterPath);
  const civil = page.getByRole('checkbox', { name: 'Civil category', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family category', exact: true });
  await civil.uncheck();
  await family.check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => page.evaluate(key =>
    JSON.parse(sessionStorage.getItem(key) ?? 'null')?.fields, primaryKey)).toEqual([
    { name: 'categories', value: ['family'] }
  ]);
  expect(await page.evaluate(key => localStorage.getItem(key), primaryKey)).toBeNull();

  await page.reload();
  await expect(family).toBeChecked();
  await expect(civil).not.toBeChecked();

  await page.goto(filterPath + '&key=alternate');
  await expect(civil).toBeChecked();
  await expect(family).not.toBeChecked();
  expect(await page.evaluate(key => sessionStorage.getItem(key + '-alternate'), primaryKey)).toBeNull();

  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();
    await otherPage.goto(new URL(filterPath, page.url()).href);
    await expect(otherPage.getByRole('checkbox', { name: 'Civil category', exact: true })).toBeChecked();
    await expect(otherPage.getByRole('checkbox', { name: 'Family category', exact: true })).not.toBeChecked();
    expect(await otherPage.evaluate(key => sessionStorage.getItem(key), primaryKey)).toBeNull();
  } finally {
    await otherContext.close();
  }

  await page.goto(filterPath);
  await expect(family).toBeChecked();
});

test('advanced filter replays session settings after reload and clears the displayed stream', async ({ page }) => {
  const filterKey = 'core-generic-filter-advanced-choices';
  const saved = { id: filterKey, fields: [{ name: 'categories', value: ['family'] }], reset: false };
  await page.goto('/generic-filter?mode=advanced&feature=choices&persistence=session');

  const civil = page.getByRole('checkbox', { name: 'Civil category', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family category', exact: true });
  const persisted = result(page);
  await expect(persisted).toHaveText('null');

  await civil.uncheck();
  await family.check();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect.poll(async () => JSON.parse(await persisted.innerText())).toEqual(saved);
  await expect.poll(() => page.evaluate(key => ({
    session: JSON.parse(sessionStorage.getItem(key) ?? 'null'),
    local: localStorage.getItem(key),
  }), filterKey)).toEqual({ session: saved, local: null });

  await page.reload();
  await expect.poll(async () => JSON.parse(await persisted.innerText())).toEqual(saved);
  await expect(family).toBeChecked();
  await expect(civil).not.toBeChecked();

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect.poll(() => page.evaluate(key => ({
    session: sessionStorage.getItem(key),
    local: localStorage.getItem(key),
  }), filterKey)).toEqual({ session: null, local: null });
  await expect(persisted, 'the filter stream publishes null after the session filter is cleared').toHaveText('null');

  await page.reload();
  await expect(persisted).toHaveText('null');
  await expect(civil).toBeChecked();
  await expect(family).not.toBeChecked();
});

test('advanced filter memory persistence does not survive a reload', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=choices&persistence=memory');
  await page.getByRole('checkbox', { name: 'Civil category', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Family category', exact: true }).check();
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('family');
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), 'core-generic-filter-advanced-choices')).toBeNull();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), 'core-generic-filter-advanced-choices')).toBeNull();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Civil category', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Family category', exact: true })).not.toBeChecked();
  await expect(result(page)).toHaveText('null');
});

test('advanced filter local persistence is isolated when the owner changes', async ({ page }) => {
  const filterPath = '/generic-filter?mode=advanced&feature=choices';
  const filterId = 'core-generic-filter-advanced-choices';
  const civil = page.getByRole('checkbox', { name: 'Civil category', exact: true });
  const family = page.getByRole('checkbox', { name: 'Family category', exact: true });
  const savedSetting = {
    id: filterId,
    fields: [{ name: 'categories', value: ['family'] }],
    reset: false,
    ownerHash: 'a'.repeat(64),
  };

  await page.goto(filterPath + '&owner=first');
  await expect(civil).toBeChecked();
  await expect(family).not.toBeChecked();
  await civil.uncheck();
  await family.check();
  await page.getByRole('button', { name: 'Apply' }).click();

  await expect.poll(async () => JSON.parse(await result(page).innerText())).toEqual(savedSetting);
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem(id) ?? 'null'), filterId)).toEqual(savedSetting);
  expect(await page.evaluate(id => sessionStorage.getItem(id), filterId)).toBeNull();

  await page.reload();
  await expect(family).toBeChecked();
  await expect(civil).not.toBeChecked();
  await expect.poll(async () => JSON.parse(await result(page).innerText())).toEqual(savedSetting);
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem(id) ?? 'null'), filterId)).toEqual(savedSetting);
  expect(await page.evaluate(id => sessionStorage.getItem(id), filterId)).toBeNull();

  await page.goto(filterPath + '&owner=second');
  await expect(civil).toBeChecked();
  await expect(family).not.toBeChecked();
  await expect(result(page)).toHaveText('null');
  expect(await page.evaluate(id => localStorage.getItem(id), filterId)).toBeNull();
  expect(await page.evaluate(id => sessionStorage.getItem(id), filterId)).toBeNull();
});

test('advanced filter cancel restores defaults and clear removes persisted state', async ({ page }) => {
  await page.goto('/generic-filter?mode=advanced&feature=text-defaults');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Default reviewer');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('default@example.test');
  await page.getByLabel('Name', { exact: true }).fill('Alex');
  await page.getByLabel('Email', { exact: true }).fill('alex@example.test');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(result(page)).toContainText('Alex');
  await page.getByLabel('Name', { exact: true }).fill('Unapplied edit');
  await page.getByLabel('Email', { exact: true }).fill('draft@example.test');
  await page.getByRole('button', { name: 'Reset to default' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Default reviewer');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('default@example.test');
  await expect.poll(async () => JSON.parse(await result(page).innerText())).toEqual({
    id: 'core-generic-filter-advanced-text-defaults',
    fields: [
      { name: 'name', value: ['Default reviewer'] },
      { name: 'email', value: ['default@example.test'] },
    ],
    ownerHash: 'a'.repeat(64),
    reset: true,
  });
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Default reviewer');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('default@example.test');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(result(page)).toHaveText('null');
});
