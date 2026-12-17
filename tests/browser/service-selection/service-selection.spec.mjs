import { expect, test } from '@playwright/test';

async function value(page) {
  return JSON.parse(await page.getByTestId('services-value').innerText());
}

async function choose(page, label) {
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await search.fill(label);
  await page.getByRole('option', { name: label, exact: true }).click();
}

test('service selection filters mixed case and adds the keyboard-selected service', async ({ page }) => {
  await page.goto('/service-selection');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await search.fill('CiViL');
  await expect(page.getByRole('option')).toHaveText(['Civil damages', 'Civil enforcement']);
  await search.press('ArrowDown');
  await search.press('Enter');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-enforcement', label: 'Civil enforcement' }]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Civil enforcement']);
  await expect(search).toHaveValue('');
  await expect(page.getByTestId('services-changes')).toHaveText('1');
});

test('service selection restores matching suggestions after a no-match search', async ({ page }) => {
  await page.goto('/service-selection?directSearch=true');
  const search = page.getByRole('combobox', { name: 'Search service' });
  await search.fill('unknown');
  const noResults = page.getByRole('option', { name: 'No results found', exact: true });
  await expect(noResults).toBeVisible();
  await search.fill('Family');
  await expect(noResults).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Family', exact: true })).toBeVisible();
});

test('service search preserves a preselected service and appends the pointer-selected option', async ({ page }) => {
  await page.goto('/service-selection?directSearch=preselected');
  const search = page.getByRole('combobox', { name: 'Search services', exact: true });
  const civil = page.getByRole('option', { name: 'Civil Money Claims', exact: true });
  const alpha = { key: 'alpha', label: 'Alpha service' };
  await expect.poll(() => value(page)).toEqual([alpha]);

  await search.fill('ci');
  await expect(civil).toBeVisible();
  await expect(page.getByRole('option', { name: 'Alpha service', exact: true })).toHaveCount(0);
  await search.fill('civil');
  await expect(civil).toBeVisible();
  await expect(page.getByRole('option', { name: 'Family Public Law', exact: true })).toHaveCount(0);
  await civil.click();
  await expect.poll(() => value(page)).toEqual([alpha, { key: 'civil', label: 'Civil Money Claims' }]);
});

test('service selection adds a pointer-selected service and clears the search', async ({ page }) => {
  await page.goto('/service-selection');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await search.fill('Family');
  const option = page.getByRole('option', { name: 'Family', exact: true });
  await expect(option).toBeVisible();
  await expect(option).toBeEnabled();
  await option.click();
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Family']);
  await expect(search).toHaveValue('');
  await expect(page.getByTestId('services-changes')).toHaveText('1');
});

test('service selection excludes selected options and restores a removed option', async ({ page }) => {
  await page.goto('/service-selection');
  await choose(page, 'Civil damages');
  await page.getByRole('link', { name: 'Add service' }).click();
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await page.getByRole('combobox', { name: 'Choose services' }).fill('Civil');
  await expect(page.getByRole('option')).toHaveText(['Civil enforcement']);
  await page.getByRole('combobox', { name: 'Choose services' }).press('Escape');
  await page.locator('xuilib-find-service .selection-container a', { hasText: 'Civil damages' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Family']);
  await page.getByRole('combobox', { name: 'Choose services' }).fill('Civil');
  await expect(page.getByRole('option')).toHaveText(['Civil damages', 'Civil enforcement']);
  await choose(page, 'Civil damages');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([
    { key: 'family', label: 'Family' }, { key: 'civil-damages', label: 'Civil damages' }
  ]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Family', 'Civil damages']);
  await expect(page.getByTestId('services-changes')).toHaveText('4');
});

test('select all writes concrete unique service keys and a concrete choice replaces all', async ({ page }) => {
  await page.goto('/service-selection');
  await choose(page, 'All services');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([
    { key: 'civil-damages', label: 'Civil damages' },
    { key: 'civil-enforcement', label: 'Civil enforcement' },
    { key: 'family', label: 'Family' }
  ]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['All services']);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Family']);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
});

test('removing select all empties the form and restores suggestions', async ({ page }) => {
  await page.goto('/service-selection');
  await choose(page, 'All services');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['All services']);
  await page.locator('xuilib-find-service .selection-container a').click();
  await expect(page.getByTestId('services-value')).toHaveText('[]');
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveCount(0);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
  await page.getByRole('combobox', { name: 'Choose services' }).fill('Civil');
  await expect(page.getByRole('option')).toHaveText(['Civil damages', 'Civil enforcement']);
});

test('single selection replaces the previous value without an Add button', async ({ page }) => {
  await page.goto('/service-selection?mode=single');
  await expect(page.getByRole('link', { name: 'Add service' })).toHaveCount(0);
  await choose(page, 'Family');
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
  await choose(page, 'Civil damages');
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-damages', label: 'Civil damages' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
  await page.getByRole('button', { name: 'Submit services' }).click();
  await expect(page.getByRole('combobox', { name: 'Choose services' })).toHaveValue('Civil damages');
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-damages', label: 'Civil damages' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
});

test('service submission clears unmatched search text and preserves selection without changes', async ({ page }) => {
  await page.goto('/service-selection');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  const submit = page.getByRole('button', { name: 'Submit services' });
  await search.fill('Unknown');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(search).toHaveValue('Unknown');
  await submit.click();
  await expect(search).toHaveValue('');
  await expect.poll(() => value(page)).toEqual([]);
  await expect(page.getByTestId('services-changes')).toHaveText('0');

  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await search.fill('Unknown');
  await expect(page.getByRole('option')).toHaveCount(0);
  await submit.click();
  await expect(search).toHaveValue('');
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.locator('xuilib-find-service .selection-container a')).toHaveText(['Family']);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
});

test('single service selection restores the option displaced by replacement', async ({ page }) => {
  await page.goto('/service-selection?mode=single');
  await choose(page, 'Family');
  await choose(page, 'Civil damages');
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-damages', label: 'Civil damages' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await search.fill('Family');
  await expect(page.getByRole('option')).toHaveText(['Family']);
});

test('disabled service search cannot be focused and preserves its selection', async ({ page }) => {
  await page.goto('/service-selection?mode=single');
  await choose(page, 'Family');
  await page.getByRole('button', { name: 'Disable service search' }).click();
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await expect(search).toBeDisabled();
  await page.keyboard.press('Tab');
  await expect(search).not.toBeFocused();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
});

test('explicit disabled false permits service selection', async ({ page }) => {
  await page.goto('/service-selection?disabled=false');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await expect(search).toBeEnabled();
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
});

test('single service selection survives disabling and explicit re-enabling', async ({ page }) => {
  await page.goto('/service-selection?mode=single');
  await choose(page, 'Family');
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('1');
  await page.getByRole('button', { name: 'Disable service search' }).click();
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await expect(search).toBeDisabled();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('1');

  await page.getByRole('button', { name: 'Enable service search' }).click();
  await expect(search).toBeEnabled();
  await choose(page, 'Civil damages');
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-damages', label: 'Civil damages' }]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
});

test('multiple service selections survive disabling and re-enabling without extra changes', async ({ page }) => {
  await page.goto('/service-selection');
  const tags = page.locator('xuilib-find-service .selection-container a');
  await choose(page, 'Civil damages');
  await page.getByRole('link', { name: 'Add service' }).click();
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect(tags).toHaveText(['Civil damages', 'Family']);
  await expect.poll(() => value(page)).toEqual([
    { key: 'civil-damages', label: 'Civil damages' }, { key: 'family', label: 'Family' }
  ]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');

  await page.getByRole('button', { name: 'Disable service search' }).click();
  await expect(page.getByRole('combobox', { name: 'Choose services' })).toBeDisabled();
  await expect(tags).toHaveText(['Civil damages', 'Family']);
  await expect.poll(() => value(page)).toEqual([
    { key: 'civil-damages', label: 'Civil damages' }, { key: 'family', label: 'Family' }
  ]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');
  await page.getByRole('button', { name: 'Enable service search' }).click();
  await expect(page.getByRole('combobox', { name: 'Choose services' })).toBeEnabled();
  await expect(tags).toHaveText(['Civil damages', 'Family']);
  await expect.poll(() => value(page)).toEqual([
    { key: 'civil-damages', label: 'Civil damages' }, { key: 'family', label: 'Family' }
  ]);
  await expect(page.getByTestId('services-changes')).toHaveText('2');

  await choose(page, 'Civil enforcement');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect(tags).toHaveText(['Civil damages', 'Family', 'Civil enforcement']);
  await expect.poll(() => value(page)).toEqual([
    { key: 'civil-damages', label: 'Civil damages' },
    { key: 'family', label: 'Family' },
    { key: 'civil-enforcement', label: 'Civil enforcement' }
  ]);
  await expect(page.getByTestId('services-changes')).toHaveText('3');
});
