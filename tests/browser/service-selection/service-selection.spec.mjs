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
  await page.getByRole('combobox', { name: 'Choose services' }).fill('Civil');
  await expect(page.getByRole('option')).toHaveText(['Civil damages', 'Civil enforcement']);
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
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
});

test('removing select all empties the form and restores suggestions', async ({ page }) => {
  await page.goto('/service-selection');
  await choose(page, 'All services');
  await page.getByRole('link', { name: 'Add service' }).click();
  await page.locator('xuilib-find-service .selection-container a').click();
  await expect(page.getByTestId('services-value')).toHaveText('[]');
  await page.getByRole('combobox', { name: 'Choose services' }).fill('Civil');
  await expect(page.getByRole('option')).toHaveText(['Civil damages', 'Civil enforcement']);
});

test('single selection replaces the previous value without an Add button', async ({ page }) => {
  await page.goto('/service-selection?mode=single');
  await expect(page.getByRole('link', { name: 'Add service' })).toHaveCount(0);
  await choose(page, 'Family');
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
  await choose(page, 'Civil damages');
  await expect.poll(() => value(page)).toEqual([{ key: 'civil-damages', label: 'Civil damages' }]);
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
});

test('explicit disabled false permits service selection', async ({ page }) => {
  await page.goto('/service-selection?disabled=false');
  const search = page.getByRole('combobox', { name: 'Choose services' });
  await expect(search).toBeEnabled();
  await choose(page, 'Family');
  await page.getByRole('link', { name: 'Add service' }).click();
  await expect.poll(() => value(page)).toEqual([{ key: 'family', label: 'Family' }]);
});
