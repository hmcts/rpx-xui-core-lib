import { expect, test } from '@playwright/test';

async function openQueryWriter(page, mode, params = '') {
  page.on('console', message => {
    if (message.type() === 'error') console.error(`[query-writer browser] ${message.text()}`);
  });
  page.on('pageerror', error => console.error(`[query-writer page error] ${error.message}`));
  await page.goto(`/query-writer?mode=${mode}${params ? `&${params}` : ''}`);
  await expect(page.getByRole('heading', { name: 'Query writer test gallery', exact: true })).toBeVisible({ timeout: 30_000 });
}

test('raising a query trims its content and records the current user', async ({ page }) => {
  await openQueryWriter(page, 'raise');
  const writer = page.getByTestId('query-writer');
  await writer.getByLabel('Query subject', { exact: true }).fill('  New evidence  ');
  await writer.getByLabel('Query detail', { exact: true }).fill('  Please review the evidence  ');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();

  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [{ value: {
      subject: 'New evidence', body: 'Please review the evidence', createdBy: 'writer-user',
      name: 'Test Writer', isHearingRelated: 'No', attachments: []
    } }, {}] }
  });
});

test('a query subject at the 200-character limit is accepted and emitted unchanged', async ({ page }) => {
  await openQueryWriter(page, 'raise');
  const writer = page.getByTestId('query-writer');
  const subject = 's'.repeat(200);
  await writer.getByLabel('Query subject', { exact: true }).fill(subject);
  await writer.getByLabel('Query detail', { exact: true }).fill('Details at the subject length boundary');
  await expect(writer.getByLabel('Query subject', { exact: true })).toHaveValue(subject);
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();

  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [{ value: { subject } }, {}] }
  });
});

test('an oversized query subject is truncated before its collection payload is emitted', async ({ page }) => {
  await openQueryWriter(page, 'raise');
  const writer = page.getByTestId('query-writer');
  const subject = 's'.repeat(250);
  await writer.getByLabel('Query subject', { exact: true }).fill(subject);
  await writer.getByLabel('Query detail', { exact: true }).fill('Details after subject truncation');
  await expect(writer.getByLabel('Query subject', { exact: true })).toHaveValue('s'.repeat(200));
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();

  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [{ value: { subject: 's'.repeat(200) } }, {}] }
  });
});

test('a pre-existing oversized subject shows the length error and can be corrected', async ({ page }) => {
  await openQueryWriter(page, 'raise', 'subject=oversized');
  const writer = page.getByTestId('query-writer');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();
  await expect(writer.locator('#subject-error')).toContainText('Query subject must be less than 201 characters in length');
  await expect(writer.getByTestId('query-writer-payload')).toHaveText('null');

  await writer.getByLabel('Query subject', { exact: true }).fill('Evidence');
  await writer.getByLabel('Query detail', { exact: true }).fill('Evidence details');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();
  await expect(writer.locator('#subject-error')).toHaveCount(0);
  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [{ value: { subject: 'Evidence', body: 'Evidence details' } }, {}] }
  });
});

test('responding preserves the original query and links a closed response to it', async ({ page }) => {
  await openQueryWriter(page, 'respond');
  const writer = page.getByTestId('query-writer');
  await expect(writer.getByText('Please explain the evidence', { exact: true })).toBeVisible();
  await writer.getByLabel('Response detail', { exact: true }).fill('  Evidence accepted  ');
  await writer.getByLabel('I want to close this query').check();
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();

  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [
      { value: { id: 'writer-query', body: 'Please explain the evidence' } },
      { value: { body: 'Evidence accepted', parentId: 'writer-query', messageType: 'Respond', isClosed: 'Yes', createdBy: 'writer-user' } }
    ] }
  });
});

test('external follow-up links to the query and does not offer the close action', async ({ page }) => {
  await openQueryWriter(page, 'followup');
  const writer = page.getByTestId('query-writer');
  await expect(writer.getByLabel('I want to close this query')).toHaveCount(0);
  await writer.getByLabel('Query Body', { exact: true }).fill('Please clarify the deadline');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();

  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [
      { value: { id: 'writer-query' } },
      { value: { id: 'writer-response' } },
      { value: { body: 'Please clarify the deadline', parentId: 'writer-query', messageType: 'Followup', isClosed: 'No' } }
    ] }
  });
});

test('a new query shows required-field errors and only emits after correction', async ({ page }) => {
  await openQueryWriter(page, 'raise');
  const writer = page.getByTestId('query-writer');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();
  await expect(writer.locator('#subject-error')).toBeVisible();
  await expect(writer.locator('#body-error')).toBeVisible();
  await expect(writer.getByTestId('query-writer-payload')).toHaveText('null');

  await writer.getByLabel('Query subject', { exact: true }).fill('Evidence');
  await writer.getByLabel('Query detail', { exact: true }).fill('Evidence details');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();
  await expect(writer.locator('#subject-error')).toHaveCount(0);
  await expect(writer.locator('#body-error')).toHaveCount(0);
  await expect.poll(async () => JSON.parse(await writer.getByTestId('query-writer-payload').innerText())).toMatchObject({
    CaseQueriesCollection: { caseMessages: [{ value: { subject: 'Evidence', body: 'Evidence details' } }, {}] }
  });
});

test('an empty response is rejected while the original query remains visible', async ({ page }) => {
  await openQueryWriter(page, 'respond');
  const writer = page.getByTestId('query-writer');
  await writer.getByRole('button', { name: 'Emit query data', exact: true }).click();
  await expect(writer.locator('#body-error')).toBeVisible();
  await expect(writer.getByText('Please explain the evidence', { exact: true })).toBeVisible();
  await expect(writer.getByTestId('query-writer-payload')).toHaveText('null');
});
