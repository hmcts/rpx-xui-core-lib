import { expect, test } from '@playwright/test';

async function openQueryDetails(page) {
  await page.goto('/query-details');
  await expect(page.getByRole('heading', { name: 'Query details test gallery', exact: true })).toBeVisible({ timeout: 30_000 });
}

async function openQueryManagementWrapper(page, scenario = '') {
  await page.goto(scenario ? `/query-management-wrapper?scenario=${scenario}` : '/query-management-wrapper');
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
  const sequentialId = 'ask-follow-up-question';
  const externalId = 'ask-follow-up-question-external';
  for (const [scenario, expectedId, otherId] of [
    ['legacy-sequential', sequentialId, externalId],
    ['', externalId, sequentialId]
  ]) {
    await openQueryManagementWrapper(page, scenario);
    await page.getByRole('button', { name: 'Use professional user view', exact: true }).click();
    const evidenceRow = page.getByRole('table').getByRole('row', { name: /Evidence request/ });
    await expect(evidenceRow).toContainText('Responded');
    await evidenceRow.getByRole('button', { name: 'Evidence request', exact: true }).click();

    const response = page.getByRole('table').nth(1);
    await expect(response).toContainText('The response is complete');
    await expect(response).not.toContainText('Caseworker name');
    await expect(response).not.toContainText('Caseworker Rowan');
    const followUp = page.getByRole('button', { name: 'Ask a follow-up question', exact: true });
    await expect(followUp).toBeVisible();
    await expect(followUp).toHaveAttribute('id', expectedId);
    await expect(page.locator(`#${expectedId}`)).toHaveCount(1);
    await expect(page.locator(`#${otherId}`)).toHaveCount(0);
  }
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

test('query management sorts subjects in both directions and restores the list after hearing details', async ({ page }) => {
  await openQueryManagementWrapper(page, 'workflow');

  const queries = page.getByRole('table', { name: 'Applicant Ada', exact: true });
  const subjects = queries.getByRole('button', { name: /^(Awaiting hearing answer|Closed evidence request|Evidence request)$/ });
  const subjectHeader = queries.getByRole('columnheader', { name: /Query subject/ });
  const sortBySubject = subjectHeader.getByRole('button');
  await expect(subjectHeader).toHaveAttribute('aria-sort', 'none');
  await sortBySubject.click();
  await expect(subjects).toHaveText(['Awaiting hearing answer', 'Closed evidence request', 'Evidence request']);
  await expect(subjectHeader).toHaveAttribute('aria-sort', 'ascending');
  await sortBySubject.click();
  await expect(subjects).toHaveText(['Evidence request', 'Closed evidence request', 'Awaiting hearing answer']);
  await expect(subjectHeader).toHaveAttribute('aria-sort', 'descending');

  await queries.getByRole('button', { name: 'Awaiting hearing answer', exact: true }).click();
  const hearingDate = page.getByRole('row', { name: /What is the date of the hearing/ });
  await expect(hearingDate).toContainText('12 May 2025');
  await expect(page.getByRole('button', { name: 'hearing-notice.pdf', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Back to query list', exact: true }).click();
  await expect(subjects).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'hearing-notice.pdf', exact: true })).toHaveCount(0);
});

test('query management permits another follow-up for a configured service while the previous one awaits a response', async ({ page }) => {
  await openQueryManagementWrapper(page, 'workflow-multi-followup');
  await page.getByRole('button', { name: 'Evidence request', exact: true }).click();

  await expect(page.getByText('Please confirm receipt date', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ask a follow-up question', exact: true })).toBeVisible();
  await expect(page.getByText('Your query is under review', { exact: true })).toHaveCount(0);
});

for (const scenario of [
  {
    title: 'query management withholds follow-up while a hearing query awaits its first response',
    subject: 'Awaiting hearing answer',
    detail: 'Confirm the hearing arrangements'
  },
  {
    title: 'query management withholds follow-up while a previous follow-up awaits a response',
    subject: 'Evidence request',
    detail: 'Please confirm receipt date'
  }
]) {
  test(scenario.title, async ({ page }) => {
    await openQueryManagementWrapper(page, 'workflow');
    await page.getByRole('button', { name: scenario.subject, exact: true }).click();

    await expect(page.getByText(scenario.detail, { exact: true })).toBeVisible();
    await expect(page.getByText('Your query is under review', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask a follow-up question', exact: true })).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Caseworker name/ })).toHaveCount(0);
  });
}
