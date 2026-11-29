import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Toolkit body entry renders its projected content', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');

  await expect(page.getByRole('heading', { name: 'Top slot' })).toBeVisible();
  await expect(page.getByText('Right slot')).toBeVisible();
});

test('Toolkit alert entry renders its configured state and notification banner emits its link action', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');

  await expect(page.locator('cut-alert .hmcts-banner')).toHaveClass(/hmcts-banner--success/);
  await expect(page.locator('cut-alert')).toContainText('Profile saved');
  await expect(page.getByRole('region', { name: 'Profile update' })).toContainText('Your profile is ready.');
  await expect(page.getByRole('region', { name: 'Profile update' })).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.getByRole('link', { name: 'View profile' }).click();
  await expect(page.getByTestId('banner-action')).toHaveText('profile-view');
});

test('Toolkit shell entries have no serious automated accessibility violations', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  const result = await new AxeBuilder({ page }).include('#toolkit-shell-host').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  expect(result.violations).toEqual([]);
});
