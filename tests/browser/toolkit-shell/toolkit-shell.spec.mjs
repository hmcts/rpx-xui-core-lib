import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Toolkit editor tabs select the route fragment and keep tab and panel state aligned', async ({ page }) => {
  await page.goto('/toolkit-tabs#details');

  const detailsTab = page.getByRole('tab', { name: 'Details' });
  const historyTab = page.getByRole('tab', { name: 'History' });
  const panels = page.locator('.tabs-panel');
  const detailsPanel = panels.nth(0);
  const historyPanel = panels.nth(1);

  await expect(detailsTab).toHaveAttribute('aria-selected', 'true');
  await expect(historyTab).toHaveAttribute('aria-selected', 'false');
  await expect(detailsTab).toHaveAttribute('aria-controls', 'details-panel');
  await expect(detailsPanel).toHaveAttribute('aria-hidden', 'false');
  await expect(historyPanel).toHaveAttribute('aria-hidden', 'true');

  await historyTab.click();

  await expect(page).toHaveURL(/#history$/);
  await expect(historyTab).toHaveAttribute('aria-selected', 'true');
  await expect(detailsTab).toHaveAttribute('aria-selected', 'false');
  await expect(historyPanel).toHaveAttribute('aria-hidden', 'false');
  await expect(detailsPanel).toHaveAttribute('aria-hidden', 'true');
});

test('Toolkit editor tabs default to the first panel for absent and invalid fragments', async ({ page }) => {
  await page.goto('/toolkit-tabs');
  await expect(page.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.tabs-panel').nth(0)).toHaveAttribute('aria-hidden', 'false');

  await page.goto('/toolkit-tabs#missing');
  await expect(page.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'false');
  await expect(page.locator('.tabs-panel').nth(0)).toHaveAttribute('aria-hidden', 'false');
});

test('Toolkit editor tabs expose accessible semantics and support keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/toolkit-tabs#details');

  const tablist = page.getByRole('tablist', { name: 'Case sections' });
  const detailsTab = tablist.getByRole('tab', { name: 'Details' });
  const historyTab = tablist.getByRole('tab', { name: 'History' });

  await expect(tablist).toBeVisible();
  await expect(detailsTab).toHaveAttribute('tabindex', '0');
  await expect(historyTab).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('#details')).toHaveCount(1);
  await expect(detailsTab).toHaveAttribute('aria-controls', 'details-panel');
  await expect(page.getByRole('tabpanel', { name: 'Details' })).toHaveAttribute('aria-labelledby', 'details-tab');
  await expect(page.getByRole('tabpanel', { name: 'Details' })).toHaveAttribute('id', 'details-panel');
  expect((await new AxeBuilder({ page }).include('.tabs').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()).violations).toEqual([]);

  await detailsTab.focus();
  await expect(detailsTab).toHaveCSS('box-shadow', /rgb\(255, 191, 71\)/);
  await detailsTab.press('ArrowRight');
  await expect(historyTab).toBeFocused();
  await expect(historyTab).toHaveAttribute('aria-selected', 'true');
  await expect(historyTab).toHaveAttribute('tabindex', '0');
  await expect(detailsTab).toHaveAttribute('tabindex', '-1');
  await expect(page).toHaveURL(/#history$/);

  await historyTab.press('ArrowRight');
  await expect(detailsTab).toBeFocused();
  await expect(page).toHaveURL(/#details$/);

  await detailsTab.press('ArrowLeft');
  await expect(historyTab).toBeFocused();
  await expect(page).toHaveURL(/#history$/);

  await historyTab.press('End');
  await expect(historyTab).toBeFocused();
  await historyTab.press('Home');
  await expect(detailsTab).toBeFocused();
});
