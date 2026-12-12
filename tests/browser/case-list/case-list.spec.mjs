import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Europe/London' });

test('case list renders configured columns and selects a case once with the keyboard', async ({ page }) => {
  await page.goto('/case-list');
  const table = page.getByRole('table', { name: 'Primary cases' });
  await expect(table.getByRole('columnheader', { name: 'Case reference' })).toBeVisible();
  await expect(table.getByText('Synthetic Case One', { exact: true })).toBeVisible();

  const checkbox = page.getByRole('checkbox', { name: 'Select case case-1001' });
  const nextCheckbox = page.getByRole('checkbox', { name: 'Select case case-1002' });
  await expect(checkbox).toBeEnabled();
  await expect(table.locator('tbody tr').first().locator('td').first().getByRole('checkbox')).toBeVisible();
  await expect(nextCheckbox).not.toBeChecked();
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  await expect(page.getByTestId('selected-count')).toHaveText('1');
  await page.keyboard.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByTestId('selected-count')).toHaveText('0');
});

test('case list without selection renders its configured rows and no selection controls', async ({ page }) => {
  await page.goto('/case-list');
  const table = page.getByRole('table', { name: 'Read-only cases' });

  await expect(table.getByRole('columnheader', { name: 'Case reference' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Name' })).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table.getByText('Synthetic Case One', { exact: true })).toBeVisible();
  await expect(table.getByRole('checkbox')).toHaveCount(0);
  await expect(table.getByRole('cell', { name: '10 Jan 2024' })).toBeVisible();
});

test('case list renders Toolkit en-GB dates and null fallbacks', async ({ page }) => {
  await page.goto('/case-list');
  const table = page.getByRole('table', { name: 'Toolkit date formats' });
  const nullDateRow = table.getByRole('row').nth(1);
  const formattedDateRow = table.getByRole('row').nth(2);

  await expect(table.getByRole('columnheader', { name: 'Case created date' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Case submitted time' })).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(nullDateRow.getByRole('cell').nth(0)).toHaveText('-');
  await expect(nullDateRow.getByRole('cell').nth(1)).toHaveText('-');
  await expect(formattedDateRow.getByRole('cell').nth(0)).toHaveText('17 Apr 2021');
  await expect(formattedDateRow.getByRole('cell').nth(1)).toHaveText('14 Dec 2019 at 4:19 pm');
});

test('case list renders the pinned eight-column Toolkit fixture with first-column selection', async ({ page }) => {
  await page.goto('/case-list');
  const selectable = page.getByRole('table', { name: 'Toolkit source cases', exact: true });
  const readonly = page.getByRole('table', { name: 'Toolkit source cases without selection', exact: true });
  const expectedHeaders = [
    'Case created date',
    'Case due date',
    'Case reference',
    'Pet. First name',
    'Pet. Last name',
    'Resp. First name',
    'Resp. Last name',
    'Solicitor reference',
  ];

  await expect(selectable.getByRole('row')).toHaveCount(3);
  await expect(selectable.locator('thead tr').locator('> *')).toHaveCount(9);
  await expect(selectable.getByRole('columnheader')).toHaveText(expectedHeaders);
  const firstSelectableRow = selectable.getByRole('row').nth(1);
  const secondSelectableRow = selectable.getByRole('row').nth(2);
  await expect(firstSelectableRow.locator('> *')).toHaveCount(9);
  const selectCase = firstSelectableRow.getByRole('checkbox', { name: 'Select case d2e373c6-4e6a-4a01-88b1-983b4a6bdbd7' });
  const unselectedCase = secondSelectableRow.getByRole('checkbox', { name: 'Select case 5f5f0779-a71f-49c7-991b-fb2bedd41a94' });
  await expect(selectCase).toBeVisible();
  await expect(selectCase).toBeChecked();
  await expect(unselectedCase).not.toBeChecked();
  await expect(firstSelectableRow.getByRole('cell').nth(1)).toHaveText('-');
  await expect(firstSelectableRow.getByRole('cell').nth(2)).toHaveText('18 Apr 2021');
  await expect(firstSelectableRow.getByRole('cell').nth(3)).toHaveText('d2e373c6-4e6a-4a01-88b1-983b4a6bdbd7');
  await selectCase.uncheck();
  await expect(selectCase).not.toBeChecked();
  await expect(page.getByTestId('toolkit-selected-count')).toHaveText('0');
  await selectCase.check();
  await expect(selectCase).toBeChecked();
  await expect(page.getByTestId('toolkit-selected-count')).toHaveText('1');

  await expect(readonly.getByRole('row')).toHaveCount(3);
  await expect(readonly.getByRole('columnheader')).toHaveText(expectedHeaders);
  await expect(readonly.getByRole('checkbox')).toHaveCount(0);
  await expect(readonly.getByRole('row').nth(1).getByRole('cell')).toHaveCount(8);
});

test('case list emits the page selection and displays the requested page', async ({ page }) => {
  await page.goto('/case-list');
  const table = page.getByRole('table', { name: 'Primary cases' });
  const pagination = page.getByRole('navigation', { name: 'Pagination' });
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(table.getByText('Synthetic Case Three', { exact: true })).toBeVisible();
  await expect(table.getByText('Synthetic Case One', { exact: true })).toHaveCount(0);
});

test('case list preserves legacy checkbox selectors and namespaces IDs across instances', async ({ page }) => {
  await page.goto('/case-list');
  await expect(page.getByRole('checkbox', { name: 'Select all cases in this list' })).toHaveCount(5);
  await expect(page.getByRole('checkbox', { name: 'Select case case-2001' })).toBeVisible();
  await expect(page.locator('#select-case-1001')).toHaveCount(1);
  await expect(page.locator('#select-all')).toHaveCount(1);
  await expect(page.locator('#select-secondary-case-2001')).toHaveCount(1);
  await expect(page.locator('#select-secondary-1')).toHaveCount(1);
  await expect(page.locator('#select-secondary-2')).toHaveCount(1);
  await expect(page.locator('#select-all-secondary')).toHaveCount(1);

  const checkboxIds = await page.locator('input[type="checkbox"]').evaluateAll(inputs => {
    const ids = inputs.map(input => input.id);
    return { missing: ids.filter(id => !id), duplicates: ids.filter((id, index) => ids.indexOf(id) !== index) };
  });
  expect(checkboxIds).toEqual({ missing: [], duplicates: [] });

  const emptyTable = page.getByRole('table', { name: 'Empty cases' });
  const unspecifiedTable = page.getByRole('table', { name: 'Unspecified cases' });
  for (const table of [emptyTable, unspecifiedTable]) {
    const selectAll = table.getByRole('checkbox', { name: 'Select all cases in this list' });
    await expect(selectAll).toBeDisabled();
    await expect(selectAll).not.toBeChecked();
    await expect(table.locator('tbody tr')).toHaveCount(0);
  }

  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations).toEqual([]);
});

test('case identifiers stay local when translating accessible selection labels', async ({ page }) => {
  await page.goto('/case-list');
  const translationRequest = page.waitForRequest('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  const { phrases } = (await translationRequest).postDataJSON();
  expect(phrases).not.toContain('Select case case-1001');
  expect(phrases).toContain('Select case');
  await expect(page.getByRole('checkbox', { name: 'Dewis achos case-1001' })).toBeVisible();
});


test('case selection and select-all remain independent between list instances', async ({ page }) => {
  await page.goto('/case-list');
  const primary = page.getByRole('table', { name: 'Primary cases' });
  const secondary = page.getByRole('table', { name: 'Secondary cases' });
  const pagination = page.getByRole('navigation', { name: 'Pagination' });

  await secondary.getByRole('checkbox', { name: 'Select case case-2001' }).check();
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  await expect(page.getByTestId('selected-count')).toHaveText('0');

  await primary.getByRole('checkbox', { name: 'Select all cases in this list' }).check();
  await expect(page.getByTestId('selected-count')).toHaveText('3');
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  for (const caseId of ['case-1001', 'case-1002']) {
    await expect(primary.getByRole('checkbox', { name: `Select case ${caseId}` })).toBeChecked();
  }
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(primary.getByRole('checkbox', { name: 'Select case case-1003' })).toBeChecked();
  await pagination.locator('[aria-label="Previous page"]').click();

  await primary.getByRole('checkbox', { name: 'Select all cases in this list' }).uncheck();
  await expect(page.getByTestId('selected-count')).toHaveText('0');
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  for (const caseId of ['case-1001', 'case-1002']) {
    await expect(primary.getByRole('checkbox', { name: `Select case ${caseId}` })).not.toBeChecked();
  }
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(primary.getByRole('checkbox', { name: 'Select case case-1003' })).not.toBeChecked();

  const empty = page.getByRole('table', { name: 'Empty cases' });
  await expect(empty.getByRole('checkbox', { name: 'Select all cases in this list' })).toBeDisabled();
  await expect(empty.locator('tbody tr')).toHaveCount(0);
});
