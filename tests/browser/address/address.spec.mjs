import { test, expect } from '@playwright/test';

test('blank postcode reports an error without issuing a lookup', async ({ page }) => {
  const requests = [];
  page.on('request', request => { if (request.url().includes('/external/addresses')) requests.push(request.url()); });
  await page.goto('/address');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.locator('.postcode-lookup')).toContainText('Enter a valid postcode');
  expect(requests).toEqual([]);
  await expect(page.getByTestId('selected-count')).toHaveText('0');
});

test('address lookup uses the external endpoint and writes the selected public model', async ({ page }) => {
  let requestedUrl;
  await page.route('**/external/addresses?postcode=SW1A2AA', async route => {
    requestedUrl = new URL(route.request().url()).pathname + new URL(route.request().url()).search;
    await route.fulfill({ json: { results: [{ DPA: {
      CLASSIFICATION_CODE: 'CM', BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA',
    } }] } });
  });
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('sw1a 2aa');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('10 Downing Street, London');
  await expect(page.getByLabel('Select an address')).toBeFocused();
  await page.getByLabel('Select an address').selectOption({ label: '10 Downing Street, London' });

  const selectedAddress = JSON.parse(await page.getByTestId('address-value').innerText());
  expect(selectedAddress.addressLine1).toBe('10 Downing Street');
  expect(selectedAddress.postCode).toBe('SW1A 2AA');
  expect(selectedAddress.country).toBe('United Kingdom');
  await expect(page.getByTestId('selected-count')).toHaveText('1');
  await expect(page.getByTestId('reset-count')).toHaveText('1');
  expect(requestedUrl).toBe('/external/addresses?postcode=SW1A2AA');
});

test('address lookup presents the empty state after an unsuccessful request', async ({ page }) => {
  await page.route('**/external/addresses?postcode=ZZ11ZZ', route => route.fulfill({ status: 500, body: 'unavailable' }));
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('ZZ1 1ZZ');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toContainText('No address found');
});

test('address lookup presents an explicit no-result state without emitting a selection', async ({ page }) => {
  await page.route('**/external/addresses?postcode=ZZ11ZZ', route => route.fulfill({ json: { results: [] } }));
  await page.goto('/address');
  await page.getByLabel('Enter a UK postcode').fill('ZZ1 1ZZ');
  await page.getByRole('button', { name: 'Find address' }).click();
  await expect(page.getByLabel('Select an address')).toHaveValue('');
  await expect(page.getByLabel('Select an address')).toContainText('No address found');
  expect(JSON.parse(await page.getByTestId('address-value').innerText())).toMatchObject({ addressLine1: null, postCode: null });
  await expect(page.getByTestId('selected-count')).toHaveText('0');
});

test('manual international address entry updates the nested model and switches labels', async ({ page }) => {
  await page.goto('/address');
  await page.getByRole('link', { name: "I can't enter a UK postcode" }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await page.getByLabel('Building and Street', { exact: true }).fill('20 Example Avenue');
  await page.getByLabel('Town or City', { exact: true }).fill('Paris');
  await page.getByLabel('Country', { exact: true }).fill('France');
  await expect(page.getByLabel('Postcode (Optional)', { exact: true })).toBeVisible();
  await expect(page.getByTestId('address-value')).toContainText('20 Example Avenue');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(page.getByLabel('Country', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Postcode', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Building and Street', { exact: true })).toHaveValue('20 Example Avenue');
});

test('address entry has no automated accessibility violations', async ({ page }) => {
  await page.goto('/address');
  await page.getByRole('link', { name: "I can't enter a UK postcode" }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(page.getByRole('group', { name: 'Enter address details' })).toBeVisible();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations).toEqual([]);
});
