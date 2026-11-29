import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Toolkit body entry renders its projected content', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');

  await expect(page.getByRole('heading', { name: 'Top slot' })).toBeVisible();
  await expect(page.getByText('Right slot')).toBeVisible();
});

test('Toolkit footer renders solicitor content, projected links and the content information landmark', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  await page.getByRole('button', { name: 'Solicitor footer' }).click();

  const footer = page.getByRole('contentinfo');
  await expect(footer).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Solicitor navigation' })).toHaveAttribute('href', '/solicitor');
  await expect(footer.getByRole('link', { name: 'Open Government Licence', exact: true })).toBeVisible();
  await expect(footer.getByText('Crown copyright')).toBeVisible();
  expect((await new AxeBuilder({ page }).include('footer').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()).violations).toEqual([]);
});

test('Toolkit footer renders case-worker contact values and projected links', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  await page.getByRole('button', { name: 'Case-worker footer' }).click();

  const footer = page.getByRole('contentinfo');
  await expect(footer).toBeVisible();
  await expect(footer.getByRole('link', { name: 'help@example.test' })).toHaveAttribute('href', 'mailto:help@example.test');
  await expect(footer.getByText('01234 567890')).toBeVisible();
  await expect(footer.getByText('Monday to Friday, 9am to 5pm')).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Case-worker navigation' })).toHaveAttribute('href', '/caseworker');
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
