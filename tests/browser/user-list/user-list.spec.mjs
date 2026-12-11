import { tabKey } from '../keyboard.mjs';
import { test, expect } from '@playwright/test';

test('users without a route can be selected with the keyboard', async ({ page, browserName }) => {
  await page.goto('/user-list');
  const userButton = page.getByRole('button', { name: 'Synthetic User 1', exact: true });
  await expect(userButton).toBeVisible();
  await page.keyboard.press(tabKey(browserName));
  await expect(userButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Synthetic User 1');
});

test('users with a route retain a navigable link and emit selection', async ({ page }) => {
  await page.goto('/user-list');
  const link = page.getByRole('link', { name: 'Synthetic User 2' });
  await expect(link).toHaveAttribute('href', '/user-list');
  await expect(link).toHaveAttribute('title', 'View user');
  await link.click();
  await expect(page.getByTestId('selected')).toHaveText('Synthetic User 2');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('selected')).toHaveText('Synthetic User 2');
});

test('user list pages through users and emits the chosen user', async ({ page }) => {
  await page.goto('/user-list');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(page.getByText('Synthetic User 55', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await page.getByText('Synthetic User 55', { exact: true }).click();
  await expect(page.getByTestId('selected')).toHaveText('Synthetic User 55');
});

test('pagination can be operated with the keyboard', async ({ page }) => {
  await page.goto('/user-list');
  const pagination = page.getByRole('navigation', { name: 'Pagination navigation' });
  await expect(pagination.locator('[aria-current="page"]')).toHaveText('1');
  const next = page.getByRole('button', { name: 'Next page' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(pagination.locator('[aria-current="page"]')).toHaveText('2');
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(page.getByText('Synthetic User 55', { exact: true })).toBeVisible();
});

test('user list pages to the fifty-first user with exact bounds', async ({ page }) => {
  await page.goto('/user-list?count=51');
  const pagination = page.getByRole('navigation', { name: 'Pagination navigation' });

  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(pagination.locator('.hmcts-pagination__results')).toHaveText('Showing 1 to 50 of 51 results');
  await expect(pagination.getByRole('button', { name: /Previous/ })).toHaveCount(0);

  await pagination.getByRole('button', { name: /Next/ }).click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(page.getByTestId('page-events')).toHaveText('[2]');
  await expect(page.getByText('Synthetic User 51', { exact: true })).toBeVisible();
  await expect(page.getByText('Synthetic User 1', { exact: true })).toHaveCount(0);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(pagination.locator('.hmcts-pagination__results')).toHaveText('Showing 51 to 51 of 51 results');
  await expect(pagination.getByRole('button', { name: /Next/ })).toHaveCount(0);

  await pagination.getByRole('button', { name: /Previous/ }).click();
  await expect(page.getByTestId('page')).toHaveText('1');
  await expect(page.getByTestId('page-events')).toHaveText('[2,1]');
  await expect(page.getByText('Synthetic User 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Synthetic User 51', { exact: true })).toHaveCount(0);
  await expect(pagination.locator('.hmcts-pagination__results')).toHaveText('Showing 1 to 50 of 51 results');
});

test('user list and pagination have no automated accessibility violations', async ({ page }) => {
  await page.goto('/user-list');
  const pagination = page.getByRole('navigation', { name: 'Pagination navigation' });
  await expect(pagination).toBeVisible();
  await expect(pagination.locator('[aria-current="page"]')).toHaveText('1');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('xuilib-user-list').analyze();
  expect(result.violations).toEqual([]);
});
