import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Toolkit body entry renders its projected content', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');

  await expect(page.getByRole('heading', { name: 'Top slot' })).toBeVisible();
  await expect(page.getByText('Right slot')).toBeVisible();
});

test('Toolkit Header entry renders solicitor branding and projected navigation accessibly', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  await page.getByRole('button', { name: 'Solicitor footer' }).click();

  const header = page.getByRole('banner');
  const govUkLink = header.getByRole('link', { name: 'GOV.UK' });
  await expect(govUkLink).toHaveAttribute('href', 'https://www.gov.uk');
  await expect(govUkLink).toHaveAttribute('title', 'Go to the GOV.UK homepage');
  await expect(header.getByText('Case service')).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Case list' })).toHaveAttribute('href', '/cases');
  await expect(page.getByRole('link', { name: 'feedback' })).toHaveAttribute('target', '_blank');
  expect((await new AxeBuilder({ page }).include('#toolkit-shell-host').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()).violations).toEqual([]);
});

test('Toolkit Header entry preserves case-worker title and clears profile state before sign-out output', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');

  const header = page.getByRole('banner');
  await expect(header).toContainText('Case service');
  await expect(header).toContainText('A. Example');
  await expect(header.getByRole('link', { name: 'Go to the GOV.UK homepage' })).toHaveCount(0);
  await header.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page.getByTestId('header-evidence')).toHaveText('cache,notifier|emitted');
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

test('Toolkit callback error shows warning styling through the alert service and clears', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  await expect(page.getByRole('heading', { name: 'Toolkit shell entries' })).toBeVisible();

  const error = page.getByTestId('callback-error');
  await expect(error).toHaveCount(0);
  await page.getByRole('button', { name: 'Simulate callback error' }).click();
  await expect(error).toBeVisible();
  await expect(error).toContainText('The callback failed. Please try again.');
  await expect(error.locator('.hmcts-banner')).toHaveClass(/\bhmcts-banner--warning\b/);

  await page.getByRole('button', { name: 'Clear callback error' }).click();
  await expect(error).toHaveCount(0);
  const success = page.locator('cut-alert .hmcts-banner--success');
  await expect(success).toBeVisible();
  await expect(success).toContainText('Profile saved');
});

test('Toolkit shell entries have no serious automated accessibility violations', async ({ page }) => {
  await page.goto('/toolkit-shell-entries');
  await expect(page.locator('#toolkit-shell-host')).toBeAttached();
  const result = await new AxeBuilder({ page }).include('#toolkit-shell-host').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  expect(result.violations).toEqual([]);
});
