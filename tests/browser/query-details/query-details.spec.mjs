import { expect, test } from '@playwright/test';

async function openQueryDetails(page) {
  await page.goto('/query-details');
  await expect(page.getByRole('heading', { name: 'Query details test gallery', exact: true })).toBeVisible({ timeout: 30_000 });
}

async function openQueryManagementWrapper(page) {
  await page.goto('/query-management-wrapper');
  await expect(page.getByRole('heading', { name: 'Query management wrapper test gallery', exact: true })).toBeVisible({ timeout: 30_000 });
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

test('query management preserves internal response details and blocks follow-up for a closed thread', async ({ page }) => {
  await openQueryManagementWrapper(page);
  const queries = page.getByRole('table');
  const evidenceRow = queries.getByRole('row', { name: /Evidence request/ });
  await expect(evidenceRow).toContainText('Responded');
  await queries.getByRole('button', { name: 'Evidence request', exact: true }).click();
  const response = page.getByRole('table').nth(1);
  await expect(response).toContainText('The response is complete');
  await expect(response).toContainText('Caseworker name');
  await expect(response).toContainText('Caseworker Rowan - HMCTS');

  await page.getByRole('button', { name: 'Back to query list' }).click();
  await page.getByRole('table').getByRole('button', { name: 'Closed evidence request', exact: true }).click();
  await expect(page.getByText('This query has been closed by HMCTS staff.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ask a follow-up question' })).toHaveCount(0);
});

test('query management keeps follow-up available to professional users and withholds responder identity', async ({ page }) => {
  await openQueryManagementWrapper(page);
  await page.getByRole('button', { name: 'Use professional user view', exact: true }).click();
  const evidenceRow = page.getByRole('table').getByRole('row', { name: /Evidence request/ });
  await expect(evidenceRow).toContainText('Responded');
  await evidenceRow.getByRole('button', { name: 'Evidence request', exact: true }).click();

  const response = page.getByRole('table').nth(1);
  await expect(response).toContainText('The response is complete');
  await expect(response).not.toContainText('Caseworker name');
  await expect(response).not.toContainText('Caseworker Rowan');
  await expect(page.getByRole('button', { name: 'Ask a follow-up question' })).toBeVisible();
});

test('query management hides follow-up from judiciary users', async ({ page }) => {
  await openQueryManagementWrapper(page);
  await page.getByRole('button', { name: 'Use judiciary view', exact: true }).click();
  await page.getByRole('table').getByRole('button', { name: 'Evidence request', exact: true }).click();

  const response = page.getByRole('table').nth(1);
  await expect(response).toContainText('The response is complete');
  await expect(response).toContainText('Caseworker Rowan - HMCTS');
  await expect(page.getByRole('button', { name: 'Ask a follow-up question' })).toHaveCount(0);
});
