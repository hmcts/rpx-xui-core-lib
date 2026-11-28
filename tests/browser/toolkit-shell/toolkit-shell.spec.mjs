import { expect, test } from '@playwright/test';

test('Toolkit editor tabs select the route fragment and keep tab and panel state aligned', async ({ page }) => {
  await page.goto('/toolkit-tabs#details');

  const detailsTab = page.getByRole('tab', { name: 'Details' });
  const historyTab = page.getByRole('tab', { name: 'History' });
  const panels = page.locator('.tabs-panel');
  const detailsPanel = panels.nth(0);
  const historyPanel = panels.nth(1);

  await expect(detailsTab).toHaveAttribute('aria-selected', 'true');
  await expect(historyTab).toHaveAttribute('aria-selected', 'false');
  await expect(detailsTab).toHaveAttribute('aria-controls', 'details');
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
