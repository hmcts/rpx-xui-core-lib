import { expect, test } from '@playwright/test';

test('tiny installed validator updates form validity without loading another script', async ({ page }) => {
  const scripts = [];
  const failedRequests = [];
  const errors = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('.js')) scripts.push(url.pathname);
  });
  page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tiny validator proof' })).toBeVisible();
  await expect(page.getByTestId('validity')).toHaveText('invalid');
  const startupScripts = [...scripts];
  expect(startupScripts.length).toBeGreaterThan(0);
  await page.getByRole('checkbox', { name: 'Choice' }).check();
  await expect(page.getByTestId('validity')).toHaveText('valid');
  expect(scripts).toEqual(startupScripts);
  expect(failedRequests).toEqual([]);
  expect(errors).toEqual([]);
  await test.info().attach('tiny-validator-application-requests', {
    body: JSON.stringify({ builder: 'application', startupScripts, scripts, failedRequests, errors }, null, 2),
    contentType: 'application/json',
  });
});
