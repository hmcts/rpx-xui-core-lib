import { expect, test } from '@playwright/test';

const regions = [{ region_id: '1', description: 'London' }, { region_id: '2', description: 'North West' }];
const services = [{
  jurisdiction: 'Civil',
  service_id: 1,
  org_unit: 'Civil Courts',
  business_area: 'Civil',
  sub_business_area: 'Money claims',
  service_code: 'CIVIL',
  service_description: 'Civil service',
  service_short_description: 'Civil',
  ccd_service_name: 'CIVIL',
  last_update: '2026-10-20',
  ccd_case_types: ['MoneyClaim'],
}];
const london = [{
  epimms_id: 'loc-london',
  site_name: 'London Civil Centre',
  court_name: 'LONDON CIVIL CENTRE',
  region_id: '1',
  region: 'London',
  postcode: 'WC2A 1AA',
}];
const manchester = [{
  epimms_id: 'loc-manchester',
  site_name: 'Manchester Civil Centre',
  court_name: 'MANCHESTER CIVIL CENTRE',
  region_id: '2',
  region: 'North West',
  postcode: 'M60 9DJ',
}];

test('reference data renders the intercepted region, service and location responses', async ({ page }) => {
  await page.route('**/api/ref-data/regions', route => route.fulfill({ status: 200, json: regions }));
  await page.route('**/api/ref-data/services', route => route.fulfill({ status: 200, json: services }));
  await page.route('**/api/ref-data/locations', route => route.fulfill({ status: 200, json: london }));

  await page.goto('/reference-data-contracts');
  const responses = Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/regions'),
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/services'),
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/locations'),
  ]);
  await page.getByRole('button', { name: 'Load reference data' }).click();
  const [regionResponse, serviceResponse, locationResponse] = await responses;

  expect(regionResponse.status()).toBe(200);
  expect(await regionResponse.json()).toEqual(regions);
  expect(serviceResponse.status()).toBe(200);
  expect(await serviceResponse.json()).toEqual(services);
  expect(locationResponse.status()).toBe(200);
  expect(await locationResponse.json()).toEqual(london);
  await expect(page.getByTestId('reference-data-state')).toHaveText('ready');
  await expect(page.getByTestId('regions')).toHaveText('London, North West');
  await expect(page.getByTestId('services')).toHaveText('Civil service');
  await expect(page.getByTestId('locations')).toHaveText('London Civil Centre');
});

test('malformed 4xx reference-data payloads render an explicit error state', async ({ page }) => {
  const malformed = { error: 'invalid reference-data response' };
  await page.route('**/api/ref-data/regions', route => route.fulfill({ status: 422, json: malformed }));
  await page.route('**/api/ref-data/services', route => route.fulfill({ status: 200, json: services }));
  await page.route('**/api/ref-data/locations', route => route.fulfill({ status: 200, json: london }));

  await page.goto('/reference-data-contracts');
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/regions');
  await page.getByRole('button', { name: 'Load reference data' }).click();
  const response = await responsePromise;

  expect(response.status()).toBe(422);
  expect(await response.json()).toEqual(malformed);
  await expect(page.getByTestId('reference-data-state')).toHaveText('error');
  await expect(page.getByTestId('reference-data-error')).toHaveText('Reference data request failed');
});

test('reference data location cache is reused and resets after page reload', async ({ page }) => {
  let requestCount = 0;
  await page.route('**/api/ref-data/locations-by-service-code*', route => {
    requestCount += 1;
    return route.fulfill({ status: 200, json: { court_venues: requestCount === 1 ? london : manchester } });
  });

  await page.goto('/reference-data-contracts');
  let responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/locations-by-service-code');
  await page.getByRole('button', { name: 'Load locations', exact: true }).click();
  let response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(new URL(response.url()).searchParams.get('service_code')).toBe('IA');
  expect(await response.json()).toEqual({ court_venues: london });
  await expect(page.getByTestId('locations-state')).toHaveText('ready');
  await expect(page.getByTestId('locations')).toHaveText('London Civil Centre');
  expect(requestCount).toBe(1);

  await page.getByRole('button', { name: 'Load locations', exact: true }).click();
  await expect(page.getByTestId('locations')).toHaveText('London Civil Centre');
  expect(requestCount).toBe(1);

  await page.reload();
  responsePromise = page.waitForResponse(candidate => new URL(candidate.url()).pathname === '/api/ref-data/locations-by-service-code');
  await page.getByRole('button', { name: 'Load locations', exact: true }).click();
  response = await responsePromise;
  expect(await response.json()).toEqual({ court_venues: manchester });
  await expect(page.getByTestId('locations')).toHaveText('Manchester Civil Centre');
  expect(requestCount).toBe(2);
});

test('reference data location cache coalesces concurrent rendered requests', async ({ page }) => {
  let requestCount = 0;
  let release = () => {};
  let signalHandlerReady = () => {};
  const handlerReady = new Promise(resolve => { signalHandlerReady = () => resolve(); });
  await page.route('**/api/ref-data/locations-by-service-code*', async route => {
    requestCount += 1;
    await new Promise(resolve => { release = () => resolve(); signalHandlerReady(); });
    await route.fulfill({ status: 200, json: { court_venues: london } });
  });

  await page.goto('/reference-data-contracts');
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/ref-data/locations-by-service-code');
  const requestPromise = page.waitForRequest(request => new URL(request.url()).pathname === '/api/ref-data/locations-by-service-code');
  await page.getByRole('button', { name: 'Load locations concurrently' }).click();
  await requestPromise;
  await handlerReady;
  release();

  expect((await responsePromise).status()).toBe(200);
  await expect(page.getByTestId('concurrent-state')).toHaveText('ready');
  await expect(page.getByTestId('concurrent-first')).toHaveText('London Civil Centre');
  await expect(page.getByTestId('concurrent-second')).toHaveText('London Civil Centre');
  expect(requestCount).toBe(1);
});

test('reference data location fallback renders successful results when another service code returns 4xx', async ({ page }) => {
  let requestCount = 0;
  await page.route('**/api/ref-data/locations-by-service-code*', route => {
    requestCount += 1;
    if (new URL(route.request().url()).searchParams.get('service_code') === 'UNKNOWN') {
      return route.fulfill({ status: 404, json: { message: 'Unknown service code' } });
    }
    return route.fulfill({ status: 200, json: { court_venues: london } });
  });

  await page.goto('/reference-data-contracts');
  await page.getByRole('button', { name: 'Load multiple locations' }).click();
  await expect(page.getByTestId('locations-state')).toHaveText('ready');
  await expect(page.getByTestId('multiple-locations')).toHaveText('London Civil Centre');
  expect(requestCount).toBe(2);

  await page.getByRole('button', { name: 'Load multiple locations' }).click();
  await expect(page.getByTestId('multiple-locations')).toHaveText('London Civil Centre');
  expect(requestCount).toBe(2);
});
