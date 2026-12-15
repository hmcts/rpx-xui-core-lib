import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { delayWelshTranslation } from '../find-person/translation-route.mjs';
import { tabKey } from '../keyboard.mjs';
import { cachedTranslations } from './cache.mjs';
import { holdWelshTranslation } from './translation-api.mjs';

test('switches English and Welsh with the keyboard after replacing the language control', async ({ page, browserName }) => {
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/translations/cy', async route => {
    const request = route.request();
    requests.push({ method: request.method(), body: request.postDataJSON() });
    await route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } });
  });
  await page.goto('/translation');
  await expect(page.getByRole('heading', { name: 'Translation diagnostic pilot' })).toBeVisible();
  const language = page.getByTestId('language');
  await expect(language).toHaveText('en');

  const serviceFailureLink = page.getByRole('link', { name: 'Try service failure' });
  const cymraeg = page.getByRole('button', { name: 'Cymraeg' });
  const originalControl = await cymraeg.elementHandle();
  expect(originalControl).not.toBeNull();
  await page.keyboard.press(tabKey(browserName));
  if (await serviceFailureLink.evaluate(link => link === document.activeElement)) {
    await expect(serviceFailureLink).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
  }
  await expect(cymraeg).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(language).toHaveText('cy');
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  await expect(cymraeg).toHaveCount(0);
  expect(await originalControl.evaluate(control => control.isConnected)).toBe(false);

  const english = page.getByRole('button', { name: 'English' });
  await page.keyboard.press(tabKey(browserName));
  if (await serviceFailureLink.evaluate(link => link === document.activeElement)) {
    await expect(serviceFailureLink).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
  }
  await expect(english).toBeFocused();
  await page.keyboard.press('Space');
  await expect(language).toHaveText('en');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect(english).toHaveCount(0);
  expect(requests).toEqual([{ method: 'POST', body: { phrases: ['Hello world'] } }]);
  expect(errors, 'unexpected page or console errors').toEqual([]);
});

test('has no Axe violations in English and translated Welsh states', async ({ page }) => {
  await page.route('**/translations/cy', route => route.fulfill({ json: { translations: { 'Hello world': 'Helo byd' } } }));
  await page.goto('/translation');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');

  const english = await new AxeBuilder({ page }).analyze();
  const evidence = results => ({
    violations: results.violations.map(({ id, impact, help, nodes }) => ({ id, impact, help, targets: nodes.map(node => node.target) })),
    incomplete: results.incomplete.map(({ id, impact, help, nodes }) => ({ id, impact, help, targets: nodes.map(node => node.target) })),
  });
  const englishEvidence = evidence(english);
  expect(englishEvidence, `English Axe evidence: ${JSON.stringify(englishEvidence)}`).toEqual({ violations: [], incomplete: [] });

  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  const welsh = await new AxeBuilder({ page }).analyze();
  const welshEvidence = evidence(welsh);
  expect(welshEvidence, `Welsh Axe evidence: ${JSON.stringify(welshEvidence)}`).toEqual({ violations: [], incomplete: [] });
});

test('uses the test-mode fallback after HTTP 500 and persists the Welsh preference without caching the fallback', async ({ page, context }) => {
  await page.goto('/translation?scenario=test-mode');
  await expect(page.getByText('Simulated service failure')).toBeVisible();
  const cymraeg = page.getByRole('button', { name: 'Cymraeg' });
  const responsePromise = page.waitForResponse('**/translations/failure/cy');
  const requestPromise = page.waitForRequest('**/translations/failure/cy');
  await cymraeg.click();
  const [response, request] = await Promise.all([responsePromise, requestPromise]);
  expect(response.status()).toBe(500);
  expect(request.postDataJSON()).toEqual({ phrases: ['Service unavailable'] });
  await expect(page.getByTestId('language')).toHaveText('cy');
  await expect(page.getByTestId('translation')).toHaveText('[Test translation for Service unavailable]');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect.poll(async () => (await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('cy');
  await expect.poll(() => cachedTranslations(page)).toEqual([]);
});

test('restores the Welsh preference from a cookie and fetches when IndexedDB is empty', async ({ page, context, baseURL }) => {
  const held = await holdWelshTranslation(page);
  await context.addCookies([{ name: 'exui-preferred-language', value: 'cy', url: baseURL }]);
  try {
    await page.goto('/translation');
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('translation')).toContainText('[Translation in progress]');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect.poll(() => cachedTranslations(page)).toEqual([]);

    held.release();
    await expect(page.getByTestId('translation')).toHaveText('Helo byd');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
    await expect.poll(() => cachedTranslations(page)).toEqual([
      expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
    ]);
    expect(held.requests).toEqual([{ phrases: ['Hello world'] }]);
  } finally {
    held.release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('keeps English after a delayed HTTP 500 and does not cache the failed Welsh fallback', async ({ page }) => {
  const requests = [];
  const release = await delayWelshTranslation(page, async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 500, json: { error: 'Synthetic unavailable' } });
  });

  try {
    await page.goto('/translation');
    const requestPromise = page.waitForRequest('**/translations/cy');
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    await requestPromise;
    await expect(page.getByTestId('language')).toHaveText('cy');
    await expect(page.getByTestId('translation')).toContainText('[Translation in progress]');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByTestId('language')).toHaveText('en');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect.poll(() => cachedTranslations(page)).toEqual([]);

    const failedResponse = page.waitForResponse('**/translations/cy');
    release();
    const response = await failedResponse;
    expect(response.status()).toBe(500);
    expect(await response.finished()).toBeNull();
    await page.evaluate(async () => {
      if (!window.whenTranslationStable) throw new Error('Translation gallery did not expose its stability probe');
      await window.whenTranslationStable();
    });
    await expect(page.getByTestId('language')).toHaveText('en');
    await expect(page.getByTestId('translation')).toHaveText('Hello world');
    await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
    await expect.poll(() => cachedTranslations(page)).toEqual([]);
    expect(requests).toEqual([{ phrases: ['Hello world'] }]);

    const retryResponse = page.waitForResponse('**/translations/cy');
    await page.getByRole('button', { name: 'Cymraeg' }).click();
    expect((await retryResponse).status()).toBe(500);
    await page.evaluate(async () => {
      if (!window.whenTranslationStable) throw new Error('Translation gallery did not expose its stability probe');
      await window.whenTranslationStable();
    });
    await expect.poll(() => cachedTranslations(page)).toEqual([]);
    expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});
