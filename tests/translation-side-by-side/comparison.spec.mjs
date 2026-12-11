import assert from 'node:assert/strict';
import { expect, test } from '@playwright/test';
import { readCache } from '../cache-upgrade/cache.mjs';

const implementations = [
  { name: 'legacy', path: '/legacy/' },
  { name: 'core', path: '/core/' }
];

async function openPair(browser, routeFor) {
  const pair = [];
  for (const implementation of implementations) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const requests = [];
    await page.route('**/translations/cy', async route => {
      requests.push(route.request().postDataJSON());
      await routeFor(route);
    });
    await page.goto(implementation.path);
    await expect(page.getByRole('heading', { name: 'Translation comparison host' })).toBeVisible();
    pair.push({ ...implementation, context, page, requests });
  }
  return pair;
}

async function closePair(pair) {
  await Promise.all(pair.map(({ context }) => context.close()));
}

async function cachedPhrase(page) {
  const { rows } = await readCache(page);
  return rows.filter(row => row.phrase === 'Hello world' && row.lang === 'cy')
    .map(row => ({ phrase: row.phrase, lang: row.lang, translation: row.translation.translation }));
}

test('pinned translation demo journeys match for language switching, reload and cached reuse', async ({ browser }) => {
  const pair = await openPair(browser, route => route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } }));
  try {
    for (const item of pair) {
      await expect(item.page.getByTestId('language')).toHaveText('en');
      await expect(item.page.getByTestId('translation')).toHaveText('Hello world');
      await expect.poll(async () => (await item.context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('en');
      await item.page.getByRole('button', { name: 'Cymraeg' }).click();
      await expect(item.page.getByTestId('language')).toHaveText('cy');
      await expect(item.page.getByTestId('translation')).toHaveText('Helo byd');
      await expect.poll(() => item.requests).toEqual([{ phrases: ['Hello world'] }]);
      await expect.poll(() => cachedPhrase(item.page)).toEqual([{ phrase: 'Hello world', lang: 'cy', translation: 'Helo byd' }]);
      await expect.poll(async () => (await item.context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('cy');
      await item.page.getByRole('button', { name: 'English' }).click();
      await expect(item.page.getByTestId('translation')).toHaveText('Hello world');
      await item.page.getByRole('button', { name: 'Cymraeg' }).click();
      await expect(item.page.getByTestId('translation')).toHaveText('Helo byd');
      await item.page.reload();
      await expect(item.page.getByTestId('language')).toHaveText('cy');
      await expect(item.page.getByTestId('translation')).toHaveText('Helo byd');
      expect(item.requests).toEqual([{ phrases: ['Hello world'] }]);
      await expect.poll(() => cachedPhrase(item.page)).toEqual([
        { phrase: 'Hello world', lang: 'cy', translation: 'Helo byd' }
      ]);
    }

    const outcomes = await Promise.all(pair.map(async item => ({
      implementation: item.name,
      language: await item.page.getByTestId('language').innerText(),
      text: await item.page.getByTestId('translation').innerText(),
      cookie: (await item.context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value,
      requests: item.requests,
      cache: await cachedPhrase(item.page)
    })));
    assert.deepEqual(outcomes[0].language, outcomes[1].language);
    assert.deepEqual(outcomes[0].text, outcomes[1].text);
    assert.deepEqual(outcomes[0].cookie, outcomes[1].cookie);
    assert.deepEqual(outcomes[0].requests, outcomes[1].requests);
    assert.deepEqual(outcomes[0].cache, outcomes[1].cache);
  } finally {
    await closePair(pair);
  }
});

test('pinned test-mode failure renders alike but preserves the known fallback-cache divergence', async ({ browser }) => {
  const pair = await openPair(browser, route => route.fulfill({ status: 500, json: { error: 'Synthetic unavailable' } }));
  try {
    for (const item of pair) {
      await item.page.getByRole('button', { name: 'Cymraeg' }).click();
      await expect(item.page.getByTestId('translation')).toHaveText('[Test translation for Hello world]');
      await expect.poll(() => item.requests).toEqual([{ phrases: ['Hello world'] }]);
    }

    await expect.poll(() => cachedPhrase(pair[0].page)).toEqual([
      { phrase: 'Hello world', lang: 'cy', translation: '[Test translation for Hello world]' }
    ]);
    await expect.poll(() => cachedPhrase(pair[1].page)).toEqual([]);
    assert.deepEqual(pair[0].requests, pair[1].requests);
    assert.equal(await pair[0].page.getByTestId('translation').innerText(), await pair[1].page.getByTestId('translation').innerText());
  } finally {
    await closePair(pair);
  }
});
