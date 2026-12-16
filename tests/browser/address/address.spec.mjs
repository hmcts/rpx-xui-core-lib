import { test, expect } from '@playwright/test';

test('address lookup uses the external endpoint and writes the selected public model', async ({ page }) => {
  let requestedUrl;
  await page.route('**/external/addresses?postcode=SW1A2AA', async route => {
    requestedUrl = new URL(route.request().url()).pathname + new URL(route.request().url()).search;
    await route.fulfill({ json: { results: [
      { DPA: { CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA' } },
      { DPA: { CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '11', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA' } },
      { DPA: { CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '12', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA' } },
    ] } });
  });
  await page.goto('/address');
  const lookup = page.locator('xuilib-write-address-field .postcode-lookup');
  await expect(lookup).toBeVisible();
  await expect(lookup).not.toHaveAttribute('id');
  await expect(lookup).not.toHaveAttribute('tabindex');
  await expect(page.getByRole('link', { name: "I can't enter a UK postcode", exact: true })).toBeVisible();
  await page.getByLabel('Enter a UK postcode').fill('sw1a 2aa');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('3 addresses found');
  await expect(page.getByLabel('Select an address').locator('option')).toHaveText([
    '3 addresses found', '10 Downing Street, London', '11 Downing Street, London', '12 Downing Street, London',
  ]);
  await expect(page.getByLabel('Select an address')).toContainText('10 Downing Street, London');
  await expect(page.getByLabel('Select an address')).toBeFocused();
  await expect(page.getByTestId('address-selectable')).toHaveText('true');
  await page.getByLabel('Select an address').selectOption({ label: '10 Downing Street, London' });

  const selectedAddress = JSON.parse(await page.getByTestId('address-value').innerText());
  expect(selectedAddress).toEqual({
    addressLine1: '10 Downing Street', addressLine2: '', addressLine3: '', postTown: 'London',
    county: null, postCode: 'SW1A 2AA', country: 'United Kingdom',
  });
  await expect(page.getByTestId('selected-count')).toHaveText('1');
  await expect(page.getByTestId('reset-count')).toHaveText('1');
  expect(requestedUrl).toBe('/external/addresses?postcode=SW1A2AA');
});

test('blank postcode shows an error without issuing a lookup', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/external/addresses') requests.push(request.url());
  });
  await page.goto('/address?summary=1');
  await page.route('**/external/addresses?postcode=SW1A2AA', route => route.fulfill({ json: { results: [] } }));
  const findAddress = page.getByRole('button', { name: 'Find address', exact: true });
  await findAddress.click();
  await expect(findAddress).toBeFocused();
  await expect(page.locator('xuilib-write-address-field').getByText('Enter a valid postcode')).toBeVisible();
  expect(requests).toEqual([]);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: "I can't enter a UK postcode", exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  const summary = page.getByRole('alert', { name: 'There is a problem' });
  await expect(summary.getByText('Enter a valid postcode', { exact: true })).toBeVisible();
  const errorLink = summary.getByRole('link', { name: 'Enter a valid postcode', exact: true });
  await expect(errorLink).toHaveAttribute('href', '#addressLookup');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(errorLink).toBeFocused();
  await page.keyboard.press('Enter');

  const lookup = page.locator('#addressLookup');
  await expect(lookup).toHaveCount(1);
  await expect(lookup).toBeFocused();
  const postcode = lookup.getByLabel('Enter a UK postcode', { exact: true });
  const postcodeError = lookup.getByText('Enter a valid postcode');
  await expect(postcodeError).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(postcode).toBeFocused();
  expect(requests).toEqual([]);
  await expect(page.getByTestId('address-selectable')).toHaveText('false');
  await expect(page.getByTestId('selected-count')).toHaveText('0');
  await postcode.fill('SW1A 2AA');
  await findAddress.click();
  await expect(postcodeError).toBeHidden();
  await expect(errorLink).toBeVisible();
  await expect(page.getByLabel('Select an address')).toContainText('No address found');
  await expect(page.getByTestId('selected-count')).toHaveText('0');
  expect(requests).toHaveLength(1);
});

test('address lookup presents the empty state after an unsuccessful request', async ({ page }) => {
  let failLookup = false;
  await page.route('**/external/addresses?postcode=*', route => failLookup
    ? route.fulfill({ status: 500, body: 'unavailable' })
    : route.fulfill({ json: { results: [{ DPA: {
      CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA',
    } }] } }));
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('SW1A 2AA');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('10 Downing Street, London');
  await expect(page.getByTestId('address-selectable')).toHaveText('true');

  failLookup = true;
  await page.getByLabel('Enter a UK postcode').fill('ZZ1 1ZZ');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('No address found');
  await expect(page.getByLabel('Select an address')).not.toContainText('10 Downing Street');
  await expect(page.getByTestId('address-selectable')).toHaveText('false');
  await expect(page.getByTestId('selected-count')).toHaveText('0');
});

test('address lookup recovers after an unavailable service and a later successful lookup', async ({ page }) => {
  await page.route('**/external/addresses?postcode=*', route => {
    const postcode = new URL(route.request().url()).searchParams.get('postcode');
    if (postcode === 'SW1A3AA') return route.fulfill({ status: 500, body: 'unavailable' });
    return route.fulfill({ json: { results: [{ DPA: {
      CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '1', THOROUGHFARE_NAME: 'TEST STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 1AA',
    } }] } });
  });
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('SW1A 3AA');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toHaveText('No address found');
  await expect(page.getByRole('button', { name: 'Find address' })).toBeEnabled();

  await page.getByLabel('Enter a UK postcode').fill('SW1A 1AA');
  await page.getByRole('button', { name: 'Find address' }).click();
  await page.getByLabel('Select an address').selectOption({ label: '1 Test Street, London' });
  await expect(page.getByTestId('address-value')).toContainText('1 Test Street');
  await expect(page.getByTestId('address-value')).toContainText('SW1A 1AA');
  await expect(page.getByTestId('selected-count')).toHaveText('1');
});

test('an empty lookup is not selectable and emits no address selection', async ({ page }) => {
  await page.route('**/external/addresses?postcode=*', route => route.fulfill({ json: { results: [] } }));
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('ZZ1 1ZZ');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('No address found');
  await expect(page.getByTestId('address-selectable')).toHaveText('false');
  await expect(page.getByTestId('selected-count')).toHaveText('0');
  expect(JSON.parse(await page.getByTestId('address-value').innerText())).toEqual({
    addressLine1: null, addressLine2: null, addressLine3: null, postTown: null, county: null, postCode: null, country: null,
  });
});

test('manual international entry updates the form and switches country and postcode fields', async ({ page }) => {
  await page.goto('/address');
  await page.getByRole('link', { name: "I can't enter a UK postcode", exact: true }).click();
  await expect(page.getByTestId('reset-count')).toHaveText('1');
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(page.getByLabel('Address line 3 (Optional)', { exact: true })).toBeVisible();
  await expect(page.getByLabel('County/ State/ Province (Optional)', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Country', { exact: true })).toBeVisible();
  await page.getByLabel('Building and Street', { exact: true }).fill('20 Example Avenue');
  await page.getByLabel('Address line 2 (Optional)', { exact: true }).fill('Apartment 4');
  await page.getByLabel('Town or City', { exact: true }).fill('Paris');
  await page.getByLabel('County/ State/ Province (Optional)', { exact: true }).fill('Ile-de-France');
  await page.getByLabel('Postcode (Optional)', { exact: true }).fill('75001');
  await page.getByLabel('Country', { exact: true }).fill('France');
  await expect(page.getByLabel('Postcode (Optional)', { exact: true })).toBeVisible();
  expect(JSON.parse(await page.getByTestId('address-value').innerText())).toEqual({
    addressLine1: '20 Example Avenue', addressLine2: 'Apartment 4', addressLine3: '',
    postTown: 'Paris', county: 'Ile-de-France', postCode: '75001', country: 'France',
  });

  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(page.getByLabel('Country', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('County (Optional)', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Address line 3 (Optional)', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Postcode', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Building and Street', { exact: true })).toHaveValue('20 Example Avenue');
  await expect(page.getByTestId('selected-count')).toHaveText('0');
});

test('manual address input errors follow the selected UK or international mode', async ({ page }) => {
  await page.goto('/address?inputs=1');
  const address = page.getByRole('group', { name: 'Enter address details', exact: true });
  const errors = address.locator('.govuk-error-message');
  const streetError = errors.filter({ hasText: /^Error:\s*Enter building and street$/ });
  const townError = errors.filter({ hasText: /^Error:\s*Enter town or city$/ });
  const postcodeError = errors.filter({ hasText: /^Error:\s*Enter a valid postcode$/ });
  const countryError = errors.filter({ hasText: /^Error:\s*Enter country$/ });

  await expect(address.getByLabel('Country', { exact: true })).toHaveCount(0);
  await expect(address.getByLabel('Postcode', { exact: true })).toBeVisible();
  await expect(errors).toHaveCount(0);

  await page.getByRole('button', { name: 'Toggle address errors', exact: true }).click();
  await expect(streetError).toBeVisible();
  await expect(townError).toBeVisible();
  await expect(postcodeError).toBeVisible();

  await page.getByRole('button', { name: 'Toggle international address', exact: true }).click();
  await expect(address.getByLabel('Country', { exact: true })).toBeVisible();
  await expect(address.getByLabel('Postcode (Optional)', { exact: true })).toBeVisible();
  await expect(countryError).toBeVisible();
  await expect(streetError).toBeVisible();
  await expect(townError).toBeVisible();
  await expect(postcodeError).toHaveCount(0);
});

test('address entry has no automated accessibility violations', async ({ page }) => {
  await page.goto('/address');
  await page.getByRole('link', { name: "I can't enter a UK postcode" }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(page.getByRole('group', { name: 'Enter address details' })).toBeVisible();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations).toEqual([]);
});
