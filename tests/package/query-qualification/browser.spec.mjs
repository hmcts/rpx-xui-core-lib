import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) throw new Error('Unexpected external request: ' + url.origin);
    if (url.pathname === '/translations/cy') {
      const { phrases } = route.request().postDataJSON();
      await route.fulfill({ json: { translations: Object.fromEntries(phrases.map(phrase => [phrase, { translation: phrase }])) } });
      return;
    }
    await route.continue();
  });
  await page.goto('/');
});
test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('public qualification controls raise the required error and restore the stored selection', async ({ page }) => {
  const next = page.getByRole('button', { name: 'Continue' });
  await next.click();
  await expect(page.getByText('Select an option', { exact: false })).toBeVisible();
  const option = page.getByRole('radio', { name: 'Bilingual help' });
  await option.check();
  await expect(option).toBeChecked();
  await expect(page.getByLabel('Selected option')).toHaveText('Bilingual help');
  await expect(page.getByText('Select an option', { exact: false })).toHaveCount(0);
  await next.click();
  await expect(page.getByRole('heading', { level: 2, name: 'English guidance' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to options' }).click();
  await expect(option).toBeChecked();
});
test('public qualification Markdown responds to Welsh and preserves the English-only fallback', async ({ page }) => {
  await page.getByRole('radio', { name: 'Bilingual help' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'English guidance' })).toBeVisible();
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Canllawiau Cymraeg' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to options' }).click();
  await page.getByRole('radio', { name: 'English-only help', exact: true }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'English-only guidance' })).toBeVisible();
});
