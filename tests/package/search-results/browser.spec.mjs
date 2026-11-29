import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test } from '@playwright/test';

const shared = '1111222233334444';
const excluded = '5555666677778888';
const getPath = '/fixture/ccd/caseworkers/:uid/jurisdictions/TEST/case-types/Sample/cases';
const postPath = '/fixture/data/internal/searchCases';
const metadataPath = '/fixture/data/caseworkers/:uid/jurisdictions/TEST/case-types/Sample/cases/pagination_metadata';
const params = [['case.party', "O'Neill"], ['page', '2'], ['state', 'Open'], ['view', 'WORKBASKET']];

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
  await expect(selected).toHaveText(JSON.stringify([shared]));
  await expect(result.getByRole('checkbox', { name: `Select case ${excluded}`, exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eventUrl'))).toBeNull();
  await expect(result.getByRole('link', { name: /go to case.*1111-2222-3333-4444/i })).toHaveAttribute('href', /#\/cases\/case-details\/TEST\/Sample\/1111222233334444$/);
  await expect(result.getByRole('link', { name: /go to case.*DRAFT/i })).toHaveText('DRAFT');

  await shareable.press('Space');
  await expect(selected).toHaveText('[]');
  await result.getByRole('checkbox', { name: 'Select all cases in this list' }).press('Space');
  await expect(selected).toHaveText(JSON.stringify([shared]));
  await result.getByRole('link', { name: 'Reset case selection' }).click();
  await expect(selected).toHaveText('[]');

  const sort = result.getByRole('link', { name: 'Sort Party', exact: true });
  const events = page.getByTestId('sort-events');
  const descending = { column: 'party', order: 1, type: 'Text' };
  await sort.press('Enter');
  await expect(events).toHaveText(JSON.stringify([descending]));
  await expect(result.getByRole('columnheader', { name: /Party/ })).toHaveAttribute('aria-sort', 'descending');
  await sort.press('Enter');
  const ascending = { ...descending, order: 0 };
  await expect(events).toHaveText(JSON.stringify([descending, ascending]));
  await page.getByRole('button', { name: 'Reset list sort' }).click();
  await expect.poll(() => result.getByRole('columnheader', { name: /Party/ }).getAttribute('aria-sort')).toBeNull();
  await sort.press('Enter');
  await expect(events).toHaveText(JSON.stringify([descending, ascending, descending]));

  await result.getByLabel('Page 2', { exact: true }).press('Enter');
  await expect(page.getByTestId('page-change')).toHaveText(JSON.stringify({
    init: false,
    page: 2,
    form: { party: 'Searched person' },
    metadataFields: ['[CASE_REFERENCE]'],
    queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': 'Open' }
  }));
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
  await expect(page.getByTestId('sort-events')).toHaveText('[]');

  await result.getByRole('link', { name: /go to case.*5555-6666-7777-8888/i }).click();
  await expect(page.getByRole('heading', { name: 'Opened case 5555666677778888' })).toBeVisible();
  await page.getByRole('link', { name: 'Case search', exact: true }).click();
  await page.getByRole('button', { name: 'Show empty results' }).click();
  await expect(result.getByRole('status')).toHaveText('No cases found. Try using different filters.');
});

test('installed search client and pagination builder preserve host HTTP and loading contracts', async ({ page }) => {
  const requests = [];
  let releaseLegacy;
  const heldLegacy = new Promise(resolve => { releaseLegacy = resolve; });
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

test('ordinary installed results defer the advanced and vendor chunks until the host opens its advanced route', async ({ page }, testInfo) => {
  const graph = JSON.parse(readFileSync(process.env.CORE_SEARCH_RESULTS_GRAPH, 'utf8'));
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

  await page.getByRole('link', { name: 'Advanced reader' }).click();
  await expect(page.getByRole('heading', { name: 'Advanced read fixture' })).toBeVisible();
  const history = page.locator('ccd-case-history-viewer-field');
  await expect(history.getByRole('link', { name: /open event Case opened link/i })).toHaveAttribute('href', /\/event\/opened\/history$/);
  const activated = [...requested].filter(name => !cold.includes(name));
  expect(activated.some(name => graph.advanced.includes(name))).toBe(true);
  expect(activated.some(name => graph.hostVendors.includes(name))).toBe(true);
  expect(activated.filter(name => graph.editors.includes(name))).toEqual([]);
  expect(errors).toEqual([]);
  await testInfo.attach('requested browser chunks', {
    body: JSON.stringify({ cold, activated }, null, 2),
    contentType: 'application/json'
  });
});
