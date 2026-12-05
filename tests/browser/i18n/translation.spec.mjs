import { test, expect } from '@playwright/test';
import { cachedTranslations } from './cache.mjs';
import { holdWelshTranslation } from './translation-api.mjs';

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
    .toEqual([expect.objectContaining({ value: 'cy', path: '/', sameSite: 'Strict', expires: expect.any(Number) })]);
  const preference = (await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language');
  expect(preference.expires).toBeGreaterThan(Date.now() / 1000 + 3600 * 24 * 300);
  await page.goto('/primitives');
  expect((await context.cookies()).find(cookie => cookie.name === 'exui-preferred-language')?.value).toBe('cy');
  await page.goto('/translation');
  await page.reload();
  await expect(page.getByTestId('language')).toHaveText('cy');
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  expect(requests).toHaveLength(1);
});

test('a translation HTTP failure returns the source fallback without caching and retries successfully', async ({ page }) => {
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
  await expect.poll(() => cachedTranslations(page)).toEqual([]);
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
  ]);
  expect(requests).toEqual([{ phrases: ['Hello world'] }, { phrases: ['Hello world'] }]);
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
  const held = await holdWelshTranslation(page);
  await page.goto('/translation');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  const requested = page.waitForRequest('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await requested;
  await expect(page.getByTestId('translation')).toContainText('[Translation in progress]');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('language')).toHaveText('cy');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  held.release();
  await expect.poll(() => cachedTranslations(page)).toEqual([
    expect.objectContaining({ phrase: 'Hello world', lang: 'cy', translation: { translation: 'Helo byd' } }),
  ]);
  await expect(page.getByTestId('language')).toHaveText('en');
  await expect(page.getByTestId('translation')).toHaveText('Hello world');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByTestId('translation')).toHaveText('Helo byd');
  await expect(page.getByTestId('translation')).toHaveAttribute('lang', 'cy');
  expect(held.requests).toEqual([{ phrases: ['Hello world'] }]);
});
