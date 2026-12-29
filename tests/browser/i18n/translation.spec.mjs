import { test, expect } from '@playwright/test';
import { cachedTranslations } from './cache.mjs';
import { holdWelshTranslation } from './translation-api.mjs';

test('defaults to English and switches to Welsh with one translation request', async ({ page, context }) => {
  const held = await holdWelshTranslation(page);
  const preference = async () => (await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value;
  const language = page.getByTestId('language');
  const phrase = page.getByTestId('translation');
  const cymraeg = page.getByRole('button', { name: 'Cymraeg' });
  const english = page.getByRole('button', { name: 'English' });
  const literal = page.getByText('Untranslated text', { exact: true });

  try {
    await page.goto('/translation');
    await expect(page.getByRole('heading', { name: 'Translation diagnostic pilot' })).toBeVisible();
    await expect(language).toHaveText('en');
    await expect(phrase).toHaveText('Hello world');
    await expect(phrase).toHaveAttribute('lang', 'en');
    await expect(literal).toBeVisible();
    await expect(cymraeg).toBeVisible();
    await expect(english).toHaveCount(0);
    await expect.poll(preference).toBe('en');
    expect(held.requests).toEqual([]);

    await cymraeg.click();
    await expect(language).toHaveText('cy');
    await expect(phrase).toHaveText('Hello world [Translation in progress]');
    await expect(phrase).toHaveAttribute('lang', 'en');
    await expect.poll(() => held.requests).toEqual([{ phrases: ['Hello world'] }]);

    held.release();
    await expect(phrase).toHaveText('Helo byd');
    await expect(phrase).toHaveAttribute('lang', 'cy');
    await expect(literal).toBeVisible();
    await expect(english).toBeVisible();
    await expect(cymraeg).toHaveCount(0);
    await expect.poll(preference).toBe('cy');
    expect(held.requests).toEqual([{ phrases: ['Hello world'] }]);
  } finally {
    held.release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('locale switches reuse persisted translations across English and page reloads', async ({ page, context }) => {
  const requests = [];
  await page.route('**/translations/cy', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
  });
  await page.goto('/translation');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
  ]);
  expect(requests).toEqual([{ phrases: ['Hello world'] }]);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  await expect.poll(async () => (await context.cookies()).filter(cookie => cookie.name === 'exui-preferred-language'))
    .toEqual([expect.objectContaining({ value: 'cy', path: '/', sameSite: 'Strict', expires: -1 })]);
  const preference = (await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language');
  expect(preference.expires, 'the legacy language preference is a browser-session cookie').toBe(-1);
  await page.goto('/primitives');
  expect((await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('cy');
  await page.goto('/translation');
  await page.reload();
  await expect(page.getByTestId('language')).toHaveText('cy');
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');

  // The source observes one full debounce interval plus scheduling allowance after the cached render.
  const unexpectedPost = await page.waitForRequest(
    request => request.method() === 'POST' && new URL(request.url()).pathname === '/translations/cy',
    { timeout: 700 },
  ).catch(error => {
    if (error.name !== 'TimeoutError') throw error;
    return null;
  });
  expect(unexpectedPost, 'a cached Welsh reload sends no translation POST').toBeNull();
  expect(requests).toEqual([{ phrases: ['Hello world'] }]);

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByTestId('language')).toHaveText('en');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Cymraeg' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('en');

  await page.reload();
  await expect(page.getByTestId('language')).toHaveText('en');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  expect(requests).toEqual([{ phrases: ['Hello world'] }]);
});

test('a translation HTTP failure caches the source fallback by default', async ({ page }) => {
  const requests = [];
  await page.route('**/translations/cy', async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) {
      await route.fulfill({ status: 503, json: { error: 'Unavailable' } });
      return;
    }
    await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
  });
  await page.goto('/translation');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('language')).toHaveText('cy');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Hello world' } }),
  ]);
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Hello world' } }),
  ]);
  expect(requests).toEqual([{ phrases: ['Hello world'] }]);
});

test('an explicit cache opt-out keeps a delayed failure uncached and permits a later retry', async ({ page }) => {
  const requests = [];
  let releaseFailure = () => {};
  const failureHeld = new Promise(resolve => { releaseFailure = () => resolve(); });
  await page.route('**/translations/cy', async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) {
      await failureHeld;
      await route.fulfill({ status: 500, json: { error: 'Unavailable' } });
      return;
    }
    await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
  });

  try {
    await page.goto('/translation?scenario=uncached-failure');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    const firstRequest = page.waitForRequest(request => request.method() === 'POST'
      && new URL(request.url()).pathname === '/translations/cy');
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await firstRequest;
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('translation')).toContainText('[Translation in progress]');

    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByTestId('language')).toHaveText('en');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    expect(await cachedTranslations(page)).toEqual([]);

    const failedResponse = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/translations/cy');
    releaseFailure();
    expect((await failedResponse).status()).toBe(500);
    await expect(page.getByTestId('language')).toHaveText('en');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect.poll(() => cachedTranslations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('translation')).toHaveText('Helo byd');
    await expect.poll(() => cachedTranslations(page)).toEqual([
      expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
    ]);
    expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
  } finally {
    releaseFailure();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('legacy cache mode reuses a delayed Welsh HTTP failure fallback without another POST', async ({ page }) => {
  const held = await holdWelshTranslation(page, { status: 500, json: { error: 'Unavailable' } });
  const language = page.getByTestId('language');
  const phrase = page.getByTestId('translation');
  const fallback = '[Test translation for Hello world]';
  const welsh = page.getByRole('button', { name: 'Cymraeg' });
  const english = page.getByRole('button', { name: 'English' });
  const unexpectedErrors = [];
  page.on('pageerror', error => unexpectedErrors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const url = new URL(message.location().url || 'about:blank');
    if (url.pathname !== '/translations/cy') unexpectedErrors.push(message.text());
  });

  try {
    await page.goto('/translation?scenario=legacy-failure-cache');
    await expect(language).toHaveText('en');
    await expect(phrase).toHaveText('Hello world');

    const [request] = await Promise.all([
      page.waitForRequest('**/translations/cy'),
      welsh.click(),
    ]);
    expect(request.method()).toBe('POST');
    expect(request.postDataJSON()).toEqual({ phrases: ['Hello world'] });
    await expect.poll(() => held.requests).toEqual([{ phrases: ['Hello world'] }]);
    await expect(language).toHaveText('cy');
    await expect(phrase).toHaveText('Hello world [Translation in progress]');
    await english.click();
    await expect(language).toHaveText('en');
    await expect(phrase).toHaveText('Hello world');
    expect(await cachedTranslations(page)).toEqual([]);

    const responsePromise = page.waitForResponse(response => response.request() === request);
    held.release();
    const response = await responsePromise;
    expect(response.status()).toBe(500);
    expect(await response.finished()).toBeNull();
    await expect.poll(() => cachedTranslations(page)).toEqual([
      expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: fallback } }),
    ]);
    await expect(language).toHaveText('en');
    await expect(phrase).toHaveText('Hello world');

    await welsh.click();
    await expect(language).toHaveText('cy');
    await expect(phrase).toHaveText(fallback);
    await expect(phrase).toHaveAttribute('lang', 'en');

    // Keep the legacy 700 ms observation window.
    const unexpectedPost = await page.waitForRequest(
      candidate => candidate.method() === 'POST' && new URL(candidate.url()).pathname === '/translations/cy',
      { timeout: 700 },
    ).catch(error => {
      if (error.name !== 'TimeoutError') throw error;
      return null;
    });
    expect(unexpectedPost, 'cached fallback reuse sends no translation POST').toBeNull();
    expect(held.requests).toEqual([{ phrases: ['Hello world'] }]);
    expect(unexpectedErrors).toEqual([]);
  } finally {
    held.release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('a malformed Welsh response falls back without caching and retries successfully', async ({ page }) => {
  const requests = [];
  await page.route('**/translations/cy', async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) {
      await route.fulfill({ json: { translations: { 'Hello world': { translation: 42 } } } });
      return;
    }
    await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
  });
  await page.goto('/translation');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect.poll(() => cachedTranslations(page)).toEqual([]);

  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
  ]);
  expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
});

test('a late Welsh response preserves English and is reused after switching back', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const held = await holdWelshTranslation(page);

  try {
    await page.goto('/translation');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    const [originalRequest] = await Promise.all([
      page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/translations/cy'),
      page.getByRole('button', { name: 'Cymraeg' }).click(),
    ]);
    await expect(page.getByTestId('translation')).toContainText('[Translation in progress]');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('language')).toHaveText('cy');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('language')).toHaveText('en');
    const response = page.waitForResponse(candidate => candidate.request() === originalRequest);
    held.release();
    const delivered = await response;
    expect(delivered.status()).toBe(200);
    expect(await delivered.finished()).toBeNull();
    await expect.poll(() => cachedTranslations(page)).toEqual([
      expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
    ]);
    await expect(page.getByTestId('language')).toHaveText('en');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect(page.getByText('Helo byd', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('translation')).toHaveText('Helo byd');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');

    // Use the pinned source's observation window to catch requests queued after cache reuse.
    const unexpectedRequest = page.waitForRequest(request => request.method() === 'POST'
      && new URL(request.url()).pathname === '/translations/cy', { timeout: 700 })
      .catch(error => error.name === 'TimeoutError' ? null : error);
    expect(await unexpectedRequest, 'cached Welsh reuse sends no second request').toBeNull();
    expect(held.requests).toEqual([{ phrases: ['Hello world'] }]);
    expect(errors, 'unexpected page or console errors').toEqual([]);
  } finally {
    held.release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});
