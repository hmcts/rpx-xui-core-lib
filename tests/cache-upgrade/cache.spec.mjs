import { test, expect } from '@playwright/test';
import { expireCachedTranslation, readCache } from './cache.mjs';
import { delayWelshTranslation } from '../browser/find-person/translation-route.mjs';

const transitions = [
  ['baseline: legacy to core', 'legacy', 'core-baseline'],
  ['baseline: core to legacy', 'core-baseline', 'legacy'],
  ['aligned: legacy to core', 'legacy', 'core'],
  ['aligned: core to legacy', 'core', 'legacy'],
  ['direct: baseline core to aligned core', 'core-baseline', 'core'],
  ['direct: aligned core to baseline core', 'core', 'core-baseline'],
];
for (const [label, from, to] of transitions) {
  test(`${label} preserves valid cached translation`, async ({ page }) => {
    const requests = [];
    const scripts = [];
    const errors = [];
    page.on('request', request => { if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/translations/cy', async (route) => {
      requests.push({ url: route.request().url(), body: route.request().postDataJSON() });
      await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
    });
    await page.goto(`/?app=${from}`);
    await expect(page.getByTestId('phrase')).toHaveText('Hello world');
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await expect(page.getByTestId('phrase')).toHaveText('Helo byd');
    await expect.poll(async () => (await readCache(page)).rows.length).toBe(1);
    const before = await readCache(page);
    expect(before.version).toBe(10);
    expect(before.indexes).toContain('[phrase+lang]');
    expect(requests).toHaveLength(1);

    await page.goto(`/?app=${to}`);
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('phrase')).toHaveText('Helo byd');
    const after = await readCache(page);
    // Observe beyond the host's 5 ms debounce for a delayed cache-miss request.
    await page.waitForTimeout(75);
    expect(requests).toHaveLength(1);
    expect(after).toEqual(before);
    expect(scripts).toContain(`/${from}/main.js`);
    expect(scripts).toContain(`/${to}/main.js`);
    expect(errors).toEqual([]);
  });
}

for (const [cohort, core] of [['baseline', 'core-baseline'], ['aligned', 'core']]) {
  test(`${cohort}: core replaces an expired cache row written by published legacy`, async ({ page }) => {
    const requests = [];
    const scripts = [];
    const errors = [];
    page.on('request', request => { if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname); });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/translations/cy') requests.push(request.postDataJSON());
    });
    await page.route('**/translations/cy', route => route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } }));
    await page.goto('/?app=legacy');
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await expect(page.getByTestId('phrase')).toHaveText('Helo byd');
    await expect.poll(async () => (await readCache(page)).rows.length).toBe(1);
    await expireCachedTranslation(page);
    if (cohort === 'aligned') {
      const expired = await readCache(page);
      expect(expired.rows.map((row) => ({
        phrase: row.phrase,
        lang: row.lang,
        translation: row.translation.translation,
        validity: row.validity,
      }))).toEqual([{
        phrase: 'Hello world',
        lang: 'cy',
        translation: 'Helo byd',
        validity: '2000-01-01T00:00:00.000Z',
      }]);
    }
    const release = await delayWelshTranslation(page, route => route.fulfill({ json: { translations: { 'Hello world': 'Helo newydd' } } }));
    const requested = page.waitForRequest('**/translations/cy');
    try {
      await page.goto(`/?app=${core}`);
      await requested;
      await expect(page.getByTestId('language')).toHaveText('cy');
      await expect(page.getByTestId('phrase')).toHaveText('Hello world [Translation in progress]');
      await test.info().attach('expired-cache-refresh-held', {
        body: JSON.stringify({ cohort, requests, scripts, errors, pendingText: await page.getByTestId('phrase').textContent() }),
        contentType: 'application/json'
      });
      expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
      await expect(page.getByTestId('phrase'), 'Expired text must stay absent while the refresh response is held').not.toContainText('Helo byd');
      release();
      await expect(page.getByTestId('phrase')).toHaveText('Helo newydd');
      if (cohort === 'aligned') {
        await expect.poll(async () => (await readCache(page)).rows.map((row) => ({
          phrase: row.phrase,
          lang: row.lang,
          translation: row.translation.translation,
          valid: Date.parse(row.validity) > Date.now(),
        }))).toEqual([{ phrase: 'Hello world', lang: 'cy', translation: 'Helo newydd', valid: true }]);
      } else {
        await expect.poll(async () => (await readCache(page)).rows.map((row) => row.translation.translation)).toEqual(['Helo newydd']);
      }
      expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
      expect(scripts).toContain('/legacy/main.js');
      expect(scripts).toContain(`/${core}/main.js`);
      expect(errors).toEqual([]);
    } finally {
      release();
      await page.unrouteAll({ behavior: 'wait' });
    }
  });
}

test('installed core keeps literal values out of requests and IndexedDB after reload', async ({ page }) => {
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/translations/cy', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { translations: { Details: 'Manylion', for: 'am' } } });
  });
  await page.goto('/?app=core&privacy=1');
  await expect(page.getByTestId('literal-phrase')).toHaveText('Details for Fictional Person: CASE-123 / Fictional Person');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('literal-phrase')).toHaveText('Manylion am Fictional Person: CASE-123 / Fictional Person');
  expect(requests).toEqual([{ phrases: ['Details', 'for'] }]);
  await expect.poll(async () => (await readCache(page)).rows.length).toBe(2);
  const before = await readCache(page);
  expect(before.rows.map(row => row.phrase).sort()).toEqual(['Details', 'for']);
  expect(JSON.stringify(before)).not.toMatch(/Fictional Person|CASE-123/);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByTestId('literal-phrase')).toHaveText('Details for Fictional Person: CASE-123 / Fictional Person');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await page.reload();
  await expect(page.getByTestId('literal-phrase')).toHaveText('Manylion am Fictional Person: CASE-123 / Fictional Person');
  expect(await readCache(page)).toEqual(before);
  expect(requests).toHaveLength(1);
  expect(errors).toEqual([]);
});
