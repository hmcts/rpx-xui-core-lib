import { expect, test } from '@playwright/test';

test('spinner displays default, updated and translated text', async ({ page }) => {
  await page.goto('/spinner');
  const spinners = page.locator('xuilib-loading-spinner');
  const defaultSpinner = spinners.nth(0);
  const spinner = spinners.nth(1);
  await expect(spinners).toHaveCount(2);
  await expect(defaultSpinner.locator('.spinner-container')).toBeVisible();
  await expect(defaultSpinner.getByRole('status')).toHaveText('Loading');
  await expect(defaultSpinner.locator('.spinner')).toHaveAttribute('aria-hidden', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(defaultSpinner.locator('.spinner')).toHaveCSS('animation-name', 'none');
  await expect(spinner.locator('p')).toHaveText('Loading');
  await page.getByRole('button', { name: 'Custom message' }).click();
  await expect(spinner.locator('p')).toHaveText('Searching');
  const response = page.waitForResponse('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await response).status()).toBe(200);
  await expect(spinner.getByRole('status')).toHaveText('Chwilio');
  await page.getByRole('button', { name: 'Stop Spinner' }).click();
  await expect(spinners).toHaveCount(0);
  await page.getByRole('button', { name: 'Start Spinner' }).click();
  await expect(spinners).toHaveCount(2);
  await expect(spinners.nth(0).getByRole('status')).toHaveText('Loading');
  await expect(spinners.nth(1).getByRole('status')).toHaveText('Chwilio');
});

test('spinner start and stop controls track the mounted component state', async ({ page }) => {
  await page.goto('/spinner?initial=hidden');
  const spinners = page.locator('xuilib-loading-spinner');
  const start = page.getByRole('button', { name: 'Start Spinner' });
  const stop = page.getByRole('button', { name: 'Stop Spinner' });

  await expect(spinners).toHaveCount(0);
  await expect(start).toBeVisible();
  await expect(stop).toHaveCount(0);
  await start.click();
  await expect(spinners).toHaveCount(2);
  await expect(start).toHaveCount(0);
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(spinners).toHaveCount(0);
  await expect(start).toBeVisible();
  await expect(stop).toHaveCount(0);
});

test('spinner stays visible until the last registered loading operation finishes', async ({ page }) => {
  await page.goto('/spinner?operations=1');
  const register = page.getByRole('button', { name: 'Register loading', exact: true });
  const unregister = page.getByRole('button', { name: 'Unregister loading', exact: true });
  const count = page.getByTestId('loading-token-count');
  const spinner = page.locator('xuilib-loading-spinner');
  const status = spinner.getByRole('status');

  await expect(count).toHaveText('0');
  await expect(spinner).toHaveCount(0);

  await register.click();
  await expect(count).toHaveText('1');
  await expect(status).toBeVisible();
  await expect(status).toHaveText('Loading');

  await register.click();
  await expect(count).toHaveText('2');
  await expect(status).toBeVisible();

  await unregister.click();
  await expect(count).toHaveText('1');
  await expect(status).toBeVisible();

  await unregister.click();
  await expect(count).toHaveText('0');
  await expect(spinner).toHaveCount(0);
});
