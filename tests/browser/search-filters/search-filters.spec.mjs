import lzString from 'lz-string';
import { expect, test } from '@playwright/test';

const definitionsPath = '/search-filters-fixture/ccd/caseworkers/:uid/jurisdictions';
const metadataPath = '/search-filters-fixture/data/internal/case-types/CivilSearch/search-inputs';
const storageKeys = ['search-form-group-value', 'search-jurisdiction', 'search-caseType', 'search-metadata-fields'];

async function openFilters(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const definitions = page.waitForResponse(response => new URL(response.url()).pathname === definitionsPath);
  await page.goto('/search-filters');
  const read = await definitions;
  expect(read.status()).toBe(200);
  expect(read.request().method()).toBe('GET');
  expect(new URL(read.url()).search).toBe('?access=read');
  expect(read.request().headers()['x-search-filters-gallery']).toBe('host');
  await expect(page.getByRole('heading', { name: 'Case Search filters', exact: true })).toBeVisible();
  const links = page.getByRole('link', { name: 'go to case with Case reference:1111-2222-3333-4444', exact: true });
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('href', '/search-filters');
  }

  const filter = page.locator('ccd-search-filters-wrapper');
  const metadata = page.waitForResponse(response => new URL(response.url()).pathname === metadataPath);
  await filter.getByRole('combobox', { name: /^Jurisdiction/ }).selectOption({ label: 'Family' });
  const lookup = await metadata;
  expect(lookup.status()).toBe(200);
  expect(lookup.request().method()).toBe('GET');
  expect(lookup.request().headers()['x-search-filters-gallery']).toBe('host');
  expect(lookup.request().headers()['experimental']).toBe('true');
  expect(lookup.request().headers()['accept'])
    .toBe('application/vnd.uk.gov.hmcts.ccd-data-store-api.ui-search-input-details.v2+json;charset=UTF-8');
  return { filter, errors };
}

async function appliedSelection(page) {
  const text = await page.getByTestId('search-filters-selection').innerText();
  return text === 'No filters applied.' ? null : JSON.parse(text);
}

test('Case Search gallery applies list choices and clears stored filters on Reset', async ({ page }) => {
  const { filter, errors } = await openFilters(page);
  await filter.getByRole('combobox', { name: 'DFJ Area', exact: true }).selectOption({ label: 'North' });
  const first = filter.getByRole('checkbox', { name: 'Authority 1', exact: true });
  const second = filter.getByRole('checkbox', { name: 'Authority 2', exact: true });
  await first.check();
  await second.check();
  await first.uncheck();
  await filter.getByRole('button', { name: 'Apply filter', exact: true }).click();

  await expect.poll(() => appliedSelection(page)).toEqual({
    queryParams: { jurisdiction: 'Family', 'case-type': 'CivilSearch' },
    page: 1,
    metadataFields: [],
    formValues: { DfjArea: 'North', LocalAuthority: ['Authority 2'], Aliases: [{ id: 'alias-1', value: 'Original alias' }] }
  });
  await expect.poll(() => page.evaluate(keys => keys.map(key => localStorage.getItem(key) !== null), storageKeys))
    .toEqual([true, true, true, true]);

  await filter.getByRole('button', { name: 'Reset filter', exact: true }).click();
  await expect(filter.getByRole('button', { name: 'Apply filter', exact: true })).toBeDisabled();
  await expect(filter.getByRole('combobox', { name: /^Case type/ })).toBeDisabled();
  await expect(page.getByTestId('search-filters-selection')).toHaveText('No filters applied.');
  await expect.poll(() => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), storageKeys))
    .toEqual([null, null, null, null]);
  await page.getByRole('link', { name: 'go to case with Case reference:1111-2222-3333-4444', exact: true }).first().click();
  await expect(page).toHaveURL(/\/search-filters$/);
  await expect(page.getByRole('heading', { name: 'Case Search filters', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Case Search gallery applies a collection item and focuses the chosen result heading', async ({ page }) => {
  const { filter, errors } = await openFilters(page);
  const item = filter.locator('ccd-write-collection-field input[type=text]');
  await expect(item).toHaveValue('Original alias');
  const sibling = page.getByRole('region', { name: 'Other sample results', exact: true }).getByRole('heading', { name: 'Search result' });
  const chosen = page.getByRole('region', { name: 'Chosen sample results', exact: true }).getByRole('heading', { name: 'Search result' });
  await expect(sibling).toBeVisible();
  await expect(chosen).toBeVisible();

  await item.fill('Updated alias');
  await item.press('Enter');
  await expect.poll(() => appliedSelection(page)).toMatchObject({
    formValues: { Aliases: [{ id: 'alias-1', value: 'Updated alias' }] }
  });
  await expect(chosen).toBeFocused();
  await expect(sibling).not.toBeFocused();
  expect(errors).toEqual([]);
});

test('Case Search gallery recovers an unavailable saved jurisdiction and forwards its current selection', async ({ page }) => {
  const saved = lzString.compressToUTF16(JSON.stringify({ id: 'Removed', caseTypes: [{ id: 'Old' }] }));
  await page.addInitScript(value => localStorage.setItem('search-jurisdiction', value), saved);
  const errors = [];
  const requestedInputs = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/search-inputs')) requestedInputs.push(path);
  });
  const definitions = page.waitForResponse(response => new URL(response.url()).pathname === definitionsPath);
  await page.goto('/search-filters');
  expect((await definitions).status()).toBe(200);
  const filter = page.locator('ccd-search-filters-wrapper');
  await expect(filter.getByRole('button', { name: 'Apply filter', exact: true })).toBeDisabled();
  await expect(page.getByTestId('search-filters-jurisdiction')).toHaveText('None');
  expect(await page.evaluate(() => localStorage.getItem('search-jurisdiction'))).toBe(saved);

  const metadata = page.waitForResponse(response => new URL(response.url()).pathname === metadataPath);
  await filter.getByRole('combobox', { name: /^Jurisdiction/ }).selectOption({ label: 'Family' });
  expect((await metadata).status()).toBe(200);
  await expect(filter.getByRole('combobox', { name: 'DFJ Area', exact: true })).toBeVisible();
  await expect(page.getByTestId('search-filters-jurisdiction')).toHaveText('Family');
  expect(await page.evaluate(() => localStorage.getItem('search-jurisdiction'))).toBe(saved);
  await filter.getByRole('button', { name: 'Apply filter', exact: true }).click();
  await expect.poll(() => appliedSelection(page)).toMatchObject({ queryParams: { jurisdiction: 'Family', 'case-type': 'CivilSearch' } });
  expect(requestedInputs).toEqual([metadataPath]);
  expect(errors).toEqual([]);
});


test('Case Search gallery discards legacy criteria on reload while retaining saved preferences', async ({ page }) => {
  const { filter, errors } = await openFilters(page);
  const alias = filter.locator('ccd-write-collection-field input[type=text]');
  await alias.fill('Current edited alias');
  await filter.getByRole('button', { name: 'Apply filter', exact: true }).click();
  await expect.poll(() => appliedSelection(page)).toMatchObject({
    formValues: { Aliases: [{ id: 'alias-1', value: 'Current edited alias' }] }
  });
  const preferences = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), storageKeys.slice(1));
  await page.evaluate(() => {
    localStorage.setItem('unrelated-view-preference', 'keep');
    localStorage.setItem('search-form-group-value', JSON.stringify({
      DfjArea: 'South', LocalAuthority: ['Authority 2'], Aliases: [{ id: 'alias-1', value: 'Legacy subject alias' }]
    }));
    sessionStorage.clear();
  });
  const definitions = page.waitForResponse(response => new URL(response.url()).pathname === definitionsPath);
  const metadata = page.waitForResponse(response => new URL(response.url()).pathname === metadataPath);
  await page.reload();
  expect((await definitions).status()).toBe(200);
  expect((await metadata).status()).toBe(200);

  await expect(filter.getByRole('combobox', { name: /^Jurisdiction/ }).locator('option:checked')).toHaveText('Family');
  await expect(filter.getByRole('combobox', { name: /^Case type/ }).locator('option:checked')).toHaveText('Civil search');
  await expect(alias).toHaveValue('Original alias');
  await expect(filter.getByRole('combobox', { name: 'DFJ Area', exact: true }).locator('option:checked')).not.toHaveText('South');
  await expect(filter.getByRole('checkbox', { name: 'Authority 2', exact: true })).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('search-form-group-value'))).toBeNull();
  expect(await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), storageKeys.slice(1)))
    .toEqual(preferences);
  expect(await page.evaluate(() => localStorage.getItem('unrelated-view-preference'))).toBe('keep');
  expect(errors).toEqual([]);
});

test('Case Search gallery clears legacy criteria before a jurisdiction is selected', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('search-form-group-value', '{"Subject.Name":"Legacy subject"}');
    localStorage.setItem('unrelated-view-preference', 'keep');
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/search-filters');
  await expect(page.getByRole('heading', { name: 'Case Search filters', exact: true })).toBeVisible();
  const filter = page.locator('ccd-search-filters-wrapper');
  await expect(filter.getByRole('button', { name: 'Apply filter', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('search-form-group-value'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated-view-preference'))).toBe('keep');
  expect(errors).toEqual([]);
});
