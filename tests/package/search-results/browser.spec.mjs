import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test } from '@playwright/test';

const shared = '1111222233334444';
const excluded = '5555666677778888';
const getPath = '/fixture/ccd/caseworkers/:uid/jurisdictions/TEST/case-types/Sample/cases';
const postPath = '/fixture/data/internal/searchCases';
const metadataPath = '/fixture/data/caseworkers/:uid/jurisdictions/TEST/case-types/Sample/cases/pagination_metadata';
const params = [['case.party', "O'Neill"], ['page', '2'], ['state', 'Open'], ['view', 'WORKBASKET']];

/** @param {import('@playwright/test').Locator} locator */
const outputJson = locator => expect.poll(async () => {
  const value = (await locator.textContent())?.trim();
  return value ? JSON.parse(value) : null;
});

test.beforeEach(async ({ page, baseURL }) => {
  await page.context().route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.fallback()
    : route.abort());
});

test('installed Case list retains keyboard selection, consumer sorting and paging outputs', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('eventUrl', '/previous-case'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Case list fixture' })).toBeVisible();
  const result = page.locator('ccd-search-result');
  const selected = page.getByTestId('selected-cases');
  const shareable = result.getByRole('checkbox', { name: `Select case ${shared}`, exact: true });
  await expect(shareable).toBeChecked();
  await outputJson(selected).toEqual([shared]);
  await expect(result.getByRole('checkbox', { name: `Select case ${excluded}`, exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eventUrl'))).toBeNull();
  await expect(result.getByRole('link', { name: /go to case.*1111-2222-3333-4444/i })).toHaveAttribute('href', /#\/cases\/case-details\/TEST\/Sample\/1111222233334444$/);
  await expect(result.getByRole('link', { name: /go to case.*DRAFT/i })).toHaveText('DRAFT');

  await shareable.press('Space');
  await outputJson(selected).toEqual([]);
  await result.getByRole('checkbox', { name: 'Select all cases in this list' }).press('Space');
  await outputJson(selected).toEqual([shared]);
  await result.getByRole('link', { name: 'Reset case selection' }).click();
  await outputJson(selected).toEqual([]);

  const sort = result.getByRole('link', { name: 'Sort Party', exact: true });
  const events = page.getByTestId('sort-events');
  const descending = { column: 'party', order: 1, type: 'Text' };
  await sort.press('Enter');
  await outputJson(events).toEqual([descending]);
  await expect(result.getByRole('columnheader', { name: /Party/ })).toHaveAttribute('aria-sort', 'descending');
  await sort.press('Enter');
  const ascending = { ...descending, order: 0 };
  await outputJson(events).toEqual([descending, ascending]);
  await page.getByRole('button', { name: 'Reset list sort' }).click();
  await outputJson(page.getByTestId('consumer-sort')).toEqual({ column: null, order: null, type: null });
  await expect.poll(() => result.getByRole('columnheader', { name: /Party/ }).getAttribute('aria-sort')).toBeNull();
  await sort.press('Enter');
  await outputJson(events).toEqual([descending, ascending, descending]);

  await result.getByLabel('Next page', { exact: true }).press('Enter');
  await outputJson(page.getByTestId('page-change')).toEqual({
    init: false,
    page: 2,
    form: { party: 'Searched person' },
    metadataFields: ['[CASE_REFERENCE]'],
    queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': 'Open' }
  });
  await expect(page.getByRole('heading', { name: 'Case list fixture' })).toBeFocused();
});

test('installed Case search sorts rows locally, follows the case route and handles empty results', async ({ page }) => {
  await page.goto('/#/cases/case-search');
  await expect(page.getByRole('heading', { name: 'Case search fixture' })).toBeVisible();
  const result = page.locator('ccd-search-result');
  const rows = result.locator('tbody > tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Zulu party');
  await result.getByRole('link', { name: 'Sort Party', exact: true }).press('Enter');
  await expect(rows.first()).toContainText('Alpha party');
  await outputJson(page.getByTestId('sort-events')).toEqual([]);

  await result.getByRole('link', { name: /go to case.*5555-6666-7777-8888/i }).click();
  await expect(page.getByRole('heading', { name: 'Opened case 5555666677778888' })).toBeVisible();
  await page.getByRole('link', { name: 'Case search', exact: true }).click();
  await page.getByRole('button', { name: 'Show empty results' }).click();
  await expect(result.getByRole('status')).toHaveText('No cases found. Try using different filters.');
});

test('installed search client and pagination builder preserve host HTTP and loading contracts', async ({ page }) => {
  const requests = [];
  /** @type {() => void} */
  let releaseLegacy = () => { throw new Error('Legacy request gate was not initialized'); };
  const heldLegacy = new Promise(resolve => { releaseLegacy = () => resolve(undefined); });
  let postCount = 0;
  await page.route('**/fixture/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push({
      path: url.pathname,
      method: request.method(),
      params: [...url.searchParams].sort(),
      host: request.headers()['x-search-host'],
      body: request.postDataJSON()
    });
    if (url.pathname === getPath) await heldLegacy;
    if (url.pathname === postPath) {
      postCount += 1;
      if (postCount > 1) return route.fulfill({ status: 500, json: { message: 'Synthetic failure' } });
      return route.fulfill({ json: { results: ['Elastic result'] } });
    }
    return route.fulfill({ json: url.pathname === metadataPath ? { totalResultsCount: 49 } : { results: ['Search result'] } });
  });

  await page.goto('/#/requests');
  const response = page.getByTestId('response');
  const loading = page.getByTestId('loading');
  try {
    await page.getByRole('button', { name: 'Run legacy search' }).click();
    await expect(loading).toHaveText('busy');
  } finally {
    releaseLegacy();
  }
  await expect(response).toHaveText('{"results":["Search result"]}');
  await expect(loading).toHaveText('idle');
  await page.getByRole('button', { name: 'Run elastic search' }).click();
  await expect(response).toHaveText('{"results":["Elastic result"]}');
  await expect(loading).toHaveText('idle');

  await page.getByRole('button', { name: 'Hold unrelated loading' }).click();
  await page.getByRole('button', { name: 'Run elastic search' }).click();
  await expect(response).toHaveText('Search failed');
  await expect(loading).toHaveText('busy');
  await page.getByRole('button', { name: 'Release unrelated loading' }).click();
  await expect(loading).toHaveText('idle');

  await page.getByRole('button', { name: 'Get pagination metadata' }).click();
  await expect(response).toHaveText('{"totalResultsCount":49}');
  const expectedPost = {
    path: postPath, method: 'POST',
    params: [...params, ['ctid', 'Sample'], ['use_case', 'WORKBASKET']].sort(),
    host: 'installed', body: { sort: { column: 'party', order: 1 }, size: 25 }
  };
  expect(requests).toEqual([
    { path: getPath, method: 'GET', params, host: 'installed', body: null },
    expectedPost,
    expectedPost,
    { path: metadataPath, method: 'GET', params: [['case.party', "O'Neill"], ['state', 'Open']], host: 'installed', body: null }
  ]);
});

test('ordinary installed results defer advanced readers and history loads without sibling or host vendor chunks', async ({ page }, testInfo) => {
  const graphPath = process.env.CORE_SEARCH_RESULTS_GRAPH;
  if (!graphPath) throw new Error('Installed search-results chunk graph is required');
  const graph = JSON.parse(readFileSync(graphPath, 'utf8'));
  const requested = new Set();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('.js')) requested.add(basename(url.pathname));
  });

  await page.goto('/');
  await expect(page.locator('ccd-search-result tbody > tr').first()).toContainText('Zulu party');
  await expect(page.locator('ccd-read-rich-text-area-field strong')).toHaveText('Safe emphasis');
  const cold = [...requested];
  expect(cold.filter(name => graph.forbiddenCold.includes(name))).toEqual([]);
  expect(cold.some(name => graph.results.includes(name))).toBe(true);

  await page.getByRole('link', { name: 'History reader' }).click();
  await expect(page.getByRole('heading', { name: 'History read fixture' })).toBeVisible();
  const history = page.locator('ccd-case-history-viewer-field');
  const event = history.getByRole('link', { name: /open event Case opened link/i });
  await expect(event).toHaveAttribute('href', /\/event\/opened\/history$/);
  const historyRequests = [...requested].filter(name => !cold.includes(name));
  const { 'history-read': historyChunks, ...siblings } = graph.readLeaves;
  const siblingChunks = Object.values(siblings).flat();
  const vendorChunks = Object.values(graph.hostVendors).flat();
  expect(historyRequests.some(name => historyChunks.includes(name))).toBe(true);
  expect(historyRequests.filter(name => [...siblingChunks, ...vendorChunks, ...graph.editors].includes(name))).toEqual([]);

  await page.getByRole('link', { name: 'Host vendor scope' }).click();
  await expect(page).toHaveURL(/#\/vendor\/1111222233334444$/);
  await expect(event).toHaveAttribute('href', /\/event\/opened\/history$/);
  const vendorRequests = [...requested].filter(name => !cold.includes(name) && !historyRequests.includes(name));
  for (const chunks of Object.values(graph.hostVendors)) {
    expect(vendorRequests.some(name => chunks.includes(name))).toBe(true);
  }
  expect(vendorRequests.filter(name => [...siblingChunks, ...graph.editors].includes(name))).toEqual([]);
  expect(errors).toEqual([]);
  const sizeByRequest = names => Object.fromEntries(names.map(name => [name, graph.outputs[name].sizes]));
  await testInfo.attach('requested browser chunks and compressed sizes', {
    body: JSON.stringify({ cold: sizeByRequest(cold), history: sizeByRequest(historyRequests), hostVendors: sizeByRequest(vendorRequests) }, null, 2),
    contentType: 'application/json'
  });
});
