import { expect, test } from '@playwright/test';

async function openQueryDetails(page) {
  await page.goto('/query-details');
  await expect(page.getByRole('heading', { name: 'Query details test gallery', exact: true })).toBeVisible({ timeout: 30_000 });
}

test('query details presents the query, response and follow-up as readable tables', async ({ page }) => {
  await openQueryDetails(page);

  const tables = page.getByRole('table');
  await expect(tables).toHaveCount(3);
  await expect(tables.nth(0)).toContainText('Please review the application evidence');
  await expect(tables.nth(1)).toContainText('The application is complete');
  await expect(tables.nth(2)).toContainText('Please clarify the hearing date');
});

test('query details shows the caseworker response name only to HMCTS and judiciary roles', async ({ page }) => {
  await openQueryDetails(page);
  const response = page.getByRole('table').nth(1);

  await expect(response).toContainText('Caseworker name');
  await expect(response).toContainText('Caseworker Rowan - HMCTS');

  await page.getByRole('button', { name: 'Use professional user view', exact: true }).click();
  await expect(response).not.toContainText('Caseworker name');
  await expect(response).toContainText('The application is complete');

  await page.getByRole('button', { name: 'Use judiciary view', exact: true }).click();
  await expect(response).toContainText('Caseworker name');
  await expect(response).toContainText('Caseworker Rowan - HMCTS');
});
