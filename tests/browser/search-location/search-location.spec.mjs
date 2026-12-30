import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Core SearchLocation blocks legacy-incompatible keydown input unless the host opts in', async ({ page }) => {
  await page.goto('/search-location?label=1&lookup-recovery=1');
  const input = page.getByRole('combobox', { name: 'Find a location' });
  await expect(input).toBeEnabled();
  await input.pressSequentially('12');
  await expect(input).toHaveValue('');
  await expect.poll(() => page.evaluate(() => window.locationHarness.requests().length)).toBe(0);

  await input.pressSequentially('London');
  await expect(input).toHaveValue('London');
  await input.press('Home');
  await input.press('Delete');
  await expect(input).toHaveValue('London');

  await page.goto('/search-location?label=1&lookup-recovery=1&extended-input=1');
  const extendedInput = page.getByRole('combobox', { name: 'Find a location' });
  await expect(extendedInput).toBeEnabled();
  await extendedInput.pressSequentially('1234');
  await expect(extendedInput).toHaveValue('1234');
  await expect.poll(() => page.evaluate(() => window.locationHarness.requests().map(request => request.searchTerm))).toEqual(['1234']);
  await extendedInput.press('Home');
  await extendedInput.press('Delete');
  await expect(extendedInput).toHaveValue('234');
  await expect.poll(() => page.evaluate(() => window.locationHarness.requests().map(request => request.searchTerm))).toEqual(['1234', '234']);
});

test('keyboard search presents and selects a location', async ({page}) => {
  await page.goto('/search-location?label=1');
  const search = page.getByLabel('Find a location');
  await expect(search).toBeEnabled();
  await search.focus();
  await page.keyboard.type('syn');
  await expect(page.getByRole('option', {name:'Synthetic Court'})).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Synthetic Court');
  await expect(page.getByTestId('selected-id')).toHaveText('1');

  const bookableUserLocations = [
    { service: 'IA', locations: [{ epimms_id: 'booking-east' }] },
    { service: 'CIVIL', locations: [{ epimms_id: 'booking-west' }] },
  ];
  await page.addInitScript(locations => {
    if (window.location.pathname === '/search-location' && new URLSearchParams(window.location.search).has('booking-search')) {
      window.sessionStorage.setItem('bookableServices', JSON.stringify(['SSCS']));
      window.sessionStorage.setItem('bookableUserLocations', JSON.stringify(locations));
    }
  }, bookableUserLocations);
  const bookingRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/locations/getLocations') {
      bookingRequests.push({ url: request.url(), method: request.method(), body: request.postDataJSON() });
    }
  });
  await page.route('**/api/locations/getLocations', route =>
    route.fulfill({ json: [{ site_name: 'Booking Hearing Centre', epimms_id: 'booking-east' }] }));

  await page.goto('/search-location?label=1&booking-search=1');
  const booking = page.getByRole('combobox', { name: 'Find a location', exact: true });
  await booking.fill('Booking');
  await expect(page.getByRole('option')).toHaveText(['Booking Hearing Centre']);
  await booking.press('ArrowDown');
  await booking.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Booking Hearing Centre');
  await expect(page.getByTestId('selected-id')).toHaveText('booking-east');
  expect(bookingRequests).toEqual([{
    url: new URL('/api/locations/getLocations', page.url()).href,
    method: 'POST',
    body: { serviceIds: 'IA,CIVIL', locationType: '', searchTerm: 'Booking', userLocations: bookableUserLocations },
  }]);
});

test('Gallery booking-and-base search sends stored base locations instead of bookable locations', async ({ page, baseURL }) => {
  const searchPath = '/search-location?label=1&booking-search=base';
  const endpoint = new URL('/api/locations/getLocations', baseURL);
  const userLocations = [{ service: 'IA', locations: [] }];
  const bookableUserLocations = [{ service: 'CIVIL', locations: [{ epimms_id: 'bookable-only' }] }];

  await page.addInitScript(({ origin, userLocations, bookableUserLocations }) => {
    if (window.location.origin === origin && window.location.pathname === '/search-location' &&
        new URLSearchParams(window.location.search).get('booking-search') === 'base') {
      window.sessionStorage.setItem('userLocations', JSON.stringify(userLocations));
      window.sessionStorage.setItem('bookableUserLocations', JSON.stringify(bookableUserLocations));
      window.sessionStorage.setItem('bookableServices', JSON.stringify(['SSCS']));
    }
  }, { origin: endpoint.origin, userLocations, bookableUserLocations });

  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === endpoint.pathname) requests.push(request);
  });
  await page.route(url => url.pathname === endpoint.pathname, route => {
    if (new URL(route.request().url()).origin !== endpoint.origin) return route.abort('blockedbyclient');
    return route.fulfill({
      status: 200,
      json: [{ site_name: 'My Work Hearing Centre', epimms_id: 'work-location' }],
    });
  });

  await page.goto(searchPath);
  await page.getByRole('combobox', { name: 'Find a location', exact: true }).fill('exampleString2');
  await expect(page.getByRole('option')).toHaveText(['My Work Hearing Centre']);

  expect(requests.map(request => ({
    url: request.url(),
    method: request.method(),
    body: request.postDataJSON(),
  }))).toEqual([{
    url: endpoint.href,
    method: 'POST',
    body: { serviceIds: 'IA,CIVIL', locationType: '', searchTerm: 'exampleString2', userLocations },
  }]);
});

test('location empty results recover to a new keyboard selection', async ({page}) => {
  await page.goto('/search-location?label=1&lookup-recovery=1');
  const input = page.getByRole('combobox', {name:'Find a location'});
  await input.fill('London');
  await expect(page.getByRole('option', {name:'Central London Hearing Centre'})).toBeVisible();

  await input.fill('Nobody');
  await expect(page.getByRole('option', {name:'No results found'})).toBeVisible();
  await expect(page.getByRole('option', {name:'Central London Hearing Centre'})).toHaveCount(0);

  await input.fill('Manchester');
  await expect(page.getByRole('option', {name:'Manchester Civil Justice Centre'})).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Manchester Civil Justice Centre');
  await expect(page.getByTestId('selected-id')).toHaveText('manchester');
  await expect.poll(() => page.evaluate(() => window.locationHarness.requests().map(request => ({ serviceIds: request.serviceIds, locationType: request.locationType, searchTerm: request.searchTerm })))).toEqual([
    { serviceIds: 'SSCS,IA', locationType: 'case-management', searchTerm: 'London' },
    { serviceIds: 'SSCS,IA', locationType: 'case-management', searchTerm: 'Nobody' },
    { serviceIds: 'SSCS,IA', locationType: 'case-management', searchTerm: 'Manchester' }
  ]);
});

test('location server failure clears stale results', async ({page}) => {
  const requests = [];
  await page.route('**/api/locations/getLocations', async route => {
    const { serviceIds, locationType, searchTerm } = route.request().postDataJSON();
    requests.push({ serviceIds, locationType, searchTerm });
    if (searchTerm === 'London') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ site_name: 'Central London Hearing Centre', epimms_id: 'london' }])
      });
      return;
    }
    await route.fulfill({ status: 500, body: 'controlled location failure' });
  });
  await page.goto('/search-location?label=1&lookup-recovery=1&lookup-http-failure=1');
  const input = page.getByRole('combobox', {name:'Find a location'});
  await input.fill('London');
  await expect(page.getByRole('option', {name:'Central London Hearing Centre'})).toBeVisible();

  const failedResponse = page.waitForResponse(response => {
    const body = response.request().postDataJSON();
    return new URL(response.url()).pathname === '/api/locations/getLocations' && body?.searchTerm === 'Nobody';
  });
  await input.fill('Nobody');
  expect((await failedResponse).status()).toBe(500);
  await expect(page.getByRole('option', {name:'Central London Hearing Centre'})).toHaveCount(0);
  await expect(page.getByRole('option', {name:'No results found'})).toHaveCount(0);
  expect(requests).toEqual([
    { serviceIds: 'SSCS,IA', locationType: 'case-management', searchTerm: 'London' },
    { serviceIds: 'SSCS,IA', locationType: 'case-management', searchTerm: 'Nobody' }
  ]);
});

test('location cached lookup deduplicates matching site names and reuses one service request', async ({page}) => {
  await page.goto('/search-location?cache=1');
  const input = page.getByRole('combobox', { name: 'Cached location' });

  await input.fill('london');
  await expect(page.getByRole('option')).toHaveText(['Central London Hearing Centre']);
  await input.press('ArrowDown');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Add cached location' }).click();
  await expect.poll(async () => JSON.parse(await page.getByTestId('cached-selection').innerText())).toEqual([
    { site_name: 'Central London Hearing Centre', epimms_id: 'london-1' },
  ]);

  await input.fill('manchester');
  await expect(page.getByRole('option')).toHaveText(['Manchester Civil Justice Centre']);
  await input.press('ArrowDown');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Add cached location' }).click();
  await expect.poll(async () => JSON.parse(await page.getByTestId('cached-selection').innerText())).toEqual([
    { site_name: 'Central London Hearing Centre', epimms_id: 'london-1' },
    { site_name: 'Manchester Civil Justice Centre', epimms_id: 'manchester' },
  ]);
  await expect.poll(() => page.evaluate(() => window.locationHarness.cachedRequests())).toEqual(['IA']);
});

test('location search accepts punctuation, digits and Welsh characters and supports editing keys', async ({page}) => {
  await page.goto('/search-location?label=1');
  const search = page.getByRole('combobox', { name: 'Find a location' });
  await search.focus();
  await page.keyboard.type("St Albans O'Brien-Mon");
  await expect(search).toHaveValue("St Albans O'Brien-Mon");
  await page.keyboard.type('123@');
  await expect(search).toHaveValue("St Albans O'Brien-Mon");
  await page.keyboard.press('Escape');
  await page.keyboard.press('Delete');
  await expect(search).toHaveValue("St Albans O'Brien-Mon");
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect(search).toHaveValue("St Albans O'Brien-Mo");

  await page.goto('/search-location?label=1&extended-input=1');
  await search.focus();
  await page.keyboard.type('St. Albans (Ynys Môn) 2');
  await expect(search).toHaveValue('St. Albans (Ynys Môn) 2');
  await page.keyboard.press('Home');
  await page.keyboard.press('Delete');
  await expect(search).toHaveValue('t. Albans (Ynys Môn) 2');
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect(search).toHaveValue('t. Albans (Ynys Môn) ');
});

// Reproduces the current booking parent's lack of a label; this is a known gap, not an accessibility pass.
test('unlabelled booking-style host exposes the existing accessible-name gap', async ({page}) => {
  await page.goto('/search-location');
  await expect(page.locator('#inputLocationSearch')).toBeVisible();
  await expect(page.locator('#inputLocationSearch')).toHaveAccessibleName('');
  const report = await new AxeBuilder({page}).include('main').withRules(['label']).analyze();
  expect(report.violations.map(violation => violation.id)).toContain('label');
  expect(report.violations.find(violation => violation.id === 'label').nodes.some(node => node.target.includes('#inputLocationSearch'))).toBe(true);
});

test('a caller supplied label gives the location search an accessible name', async ({page}) => {
  await page.goto('/search-location?label=1');
  await expect(page.getByRole('combobox', {name:'Find a location'})).toBeVisible();
  const report = await new AxeBuilder({page}).include('main').withRules(['label']).analyze();
  expect(report.violations).toEqual([]);
});

test('explicit labels preserve caller context and distinct input identifiers', async ({page}) => {
  await page.goto('/search-location?contract=1');
  const booking = page.getByRole('combobox', {name:'Booking location'});
  await expect(booking).toHaveAttribute('id', 'inputLocationSearch');
  await expect(page.getByRole('combobox', {name:'Work location'})).toHaveAttribute('id', 'work-location');
  await expect(page.getByRole('combobox', {name:'External location'})).toHaveAttribute('id', 'external-location');
  await expect(page.locator('#external-location')).not.toHaveAttribute('aria-label');
  const report = await new AxeBuilder({page}).include('main').withRules(['label']).analyze();
  expect(report.violations).toEqual([]);
  await booking.focus(); await page.keyboard.type('syn');
  await expect(page.getByRole('option', {name:'Synthetic Court'})).toBeVisible();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Synthetic Court');
});

test('changing, clearing and removing a supplied label updates the input name', async ({page}) => {
  await page.goto('/search-location?contract=1');
  const input = page.locator('#inputLocationSearch');
  await expect(input).toHaveAccessibleName('Booking location');
  await page.getByRole('button', {name:'Change name'}).click();
  await expect(input).toHaveAccessibleName('Changed booking location');
  await page.getByRole('button', {name:'Clear name'}).click();
  await expect(input).not.toHaveAttribute('aria-label'); await expect(input).toHaveAccessibleName('');
  await page.getByRole('button', {name:'Remove name'}).click();
  await expect(input).not.toHaveAttribute('aria-label'); await expect(input).toHaveAccessibleName('');
  await expect(page.getByRole('combobox', {name:'External location'})).toBeVisible();
});

test('synthetic Welsh responses update explicit names without replacing an external label', async ({page}) => {
  await page.route('**/translations/cy', async route => {
    const {phrases} = route.request().postDataJSON();
    const translations = Object.fromEntries(phrases.map(phrase => [phrase, phrase === 'Booking location' ? 'Lleoliad archebu' : phrase === 'Work location' ? 'Lleoliad gwaith' : phrase]));
    await route.fulfill({json:{translations}});
  });
  await page.goto('/search-location?contract=1');
  await expect(page.getByRole('combobox', {name:'Booking location'})).toBeVisible();
  await page.getByRole('button', {name:'Cymraeg'}).click();
  await expect(page.getByRole('combobox', {name:'Lleoliad archebu'})).toBeVisible();
  await expect(page.getByRole('combobox', {name:'Lleoliad gwaith'})).toBeVisible();
  await expect(page.getByRole('combobox', {name:'External location'})).toBeVisible();
});


test('blank opt-in preserves the external name and explicit text takes precedence', async ({page}) => {
  await page.goto('/search-location?contract=1');
  const input = page.locator('#external-location');
  await expect(input).toHaveAccessibleName('External location');
  await page.getByRole('button', {name:'Blank external name'}).click();
  await expect(input).toHaveAccessibleName('External location');
  await expect(input).not.toHaveAttribute('aria-label');
  await page.getByRole('button', {name:'Override external name'}).click();
  await expect(input).toHaveAccessibleName('Override location');
  await expect(input).toHaveAttribute('aria-label', 'Override location');
});

const locationServiceRoute = '**/api/prd/location/getLocations?*';
const locationQuery = { serviceIds: 'CIVIL', locationType: 'hearing', searchTerm: 'London' };
const hearingCentre = { site_name: 'London Hearing Centre', epimms_id: 'location-1' };

test('LocationService sends the location search GET and exposes the returned location', async ({ page }) => {
  await page.route(locationServiceRoute, route => route.fulfill({ json: [hearingCentre] }));
  await page.goto('/search-location?location-service');

  const responsePromise = page.waitForResponse(locationServiceRoute);
  await page.getByRole('button', { name: 'Search locations', exact: true }).click();
  const response = await responsePromise;

  expect(response.request().method()).toBe('GET');
  expect(Object.fromEntries(new URL(response.url()).searchParams)).toEqual(locationQuery);
  expect(response.status()).toBe(200);
  await expect(page.getByTestId('location-service-state')).toHaveText('ready');
  const results = page.getByTestId('location-service-results');
  await expect.poll(async () => JSON.parse(await results.innerText())).toEqual([hearingCentre]);
});

test('LocationService exposes a location search GET 502 and clears stale results', async ({ page }) => {
  await page.route(locationServiceRoute, route => route.fulfill({ json: [hearingCentre] }), { times: 1 });
  await page.goto('/search-location?location-service');
  const search = page.getByRole('button', { name: 'Search locations', exact: true });
  const state = page.getByTestId('location-service-state');
  const results = page.getByTestId('location-service-results');
  await search.click();
  await expect(state).toHaveText('ready');
  await expect(results).toContainText(hearingCentre.site_name);

  /** @type {(route: import('@playwright/test').Route) => void} */
  let holdLookup = () => {};
  /** @type {Promise<import('@playwright/test').Route>} */
  const pendingLookup = new Promise(resolve => { holdLookup = resolve; });
  let releaseLookup = () => {};
  const allowedToRespond = new Promise(resolve => { releaseLookup = () => resolve(undefined); });
  await page.route(locationServiceRoute, async route => {
    holdLookup(route);
    await allowedToRespond;
    await route.fulfill({ status: 502, body: 'location service unavailable' });
  }, { times: 1 });

  try {
    await search.click();
    const route = await pendingLookup;
    expect(route.request().method()).toBe('GET');
    expect(Object.fromEntries(new URL(route.request().url()).searchParams)).toEqual(locationQuery);
    await expect(state).toHaveText('loading');
    await expect(results).toContainText(hearingCentre.site_name);

    const response = page.waitForResponse(candidate => candidate.request() === route.request());
    releaseLookup();
    expect((await response).status()).toBe(502);
    await expect(state).toHaveText('error');
    await expect(results).toHaveText('[]');
  } finally {
    releaseLookup();
    await page.unrouteAll({ behavior: 'wait' });
  }
});
