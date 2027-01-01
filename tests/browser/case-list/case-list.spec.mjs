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
  const decoration = table.locator('#select-case-1001 + .govuk-checkboxes__label');
  await checkbox.focus();
  await expect.poll(() => decoration.evaluate(element => getComputedStyle(element, '::before').borderTopWidth))
    .toBe('4px');
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  await expect.poll(() => decoration.evaluate(element => getComputedStyle(element, '::after').opacity))
    .toBe('1');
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
  await expect(table.getByRole('row')).toHaveCount(5);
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

  const selectAll = selectable.getByRole('checkbox', { name: 'Select all cases', exact: true });
  const selectAllLabel = selectable.locator('thead label').filter({ hasText: 'Select all cases' });
  await expect(selectAll).toBeEnabled();
  expect(await selectAll.evaluate(input => input instanceof HTMLInputElement &&
    Array.from(input.labels ?? [], label => label.textContent?.trim()))).toEqual(['Select all cases']);
  const events = page.getByTestId('toolkit-selection-events');
  const firstRef = 'd2e373c6-4e6a-4a01-88b1-983b4a6bdbd7';
  const secondRef = '5f5f0779-a71f-49c7-991b-fb2bedd41a94';
  const selectionHistory = async () => JSON.parse(await events.innerText())
    .map(selection => selection.map(row => row.caseRef));
  await expect.poll(selectionHistory).toEqual([[], [firstRef]]);

  const firstRowLabel = firstSelectableRow.locator('.govuk-checkboxes__label');
  await firstRowLabel.click();
  await expect(selectCase).not.toBeChecked();
  await expect(unselectedCase).not.toBeChecked();
  await expect.poll(selectionHistory).toEqual([[], [firstRef], []]);
  await firstRowLabel.click();
  await expect(selectCase).toBeChecked();
  await expect(unselectedCase).not.toBeChecked();
  await expect.poll(selectionHistory).toEqual([[], [firstRef], [], [firstRef]]);

  await selectAllLabel.click();
  await expect(selectAll).toBeChecked();
  await expect(selectCase).toBeChecked();
  await expect(unselectedCase).toBeChecked();
  await expect(page.getByTestId('toolkit-selected-count')).toHaveText('2');
  await expect.poll(selectionHistory).toEqual([[], [firstRef], [], [firstRef], [firstRef, secondRef]]);

  await selectAllLabel.click();
  await expect(selectAll).not.toBeChecked();
  await expect(selectCase).not.toBeChecked();
  await expect(unselectedCase).not.toBeChecked();
  await expect.poll(selectionHistory).toEqual([[], [firstRef], [], [firstRef], [firstRef, secondRef], []]);

  await expect(readonly.getByRole('row')).toHaveCount(3);
  await expect(readonly.getByRole('columnheader')).toHaveText(expectedHeaders);
  await expect(readonly.getByRole('checkbox')).toHaveCount(0);
  await expect(readonly.getByRole('row').nth(1).getByRole('cell')).toHaveCount(8);
});

test('case list emits the page selection and displays the requested page', async ({ page }) => {
  await page.goto('/case-list?dual-pagination');
  const table = page.getByRole('table', { name: 'Primary cases' });
  const secondary = page.getByRole('table', { name: 'Secondary paginated cases' });
  const secondaryPagination = page.locator('ccd-case-list').nth(1).getByRole('navigation', { name: 'Pagination' });
  await secondaryPagination.locator('[aria-label="Next page"]').click();
  await expect(page.getByTestId('secondary-page')).toHaveText('2');
  await expect(page.getByTestId('page')).toHaveText('1');
  await expect(table.getByText('Synthetic Case One', { exact: true })).toBeVisible();
  await expect(table.getByText('Synthetic Case Three', { exact: true })).toHaveCount(0);
  await expect(secondary.getByText('Synthetic Unidentified Case', { exact: true })).toBeVisible();
  const pagination = page.locator('ccd-case-list').first().getByRole('navigation', { name: 'Pagination' });
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(page.getByTestId('secondary-page')).toHaveText('2');
  await expect(secondary.getByText('Synthetic Unidentified Case', { exact: true })).toBeVisible();
  await expect(table.getByText('Synthetic Case Three', { exact: true })).toBeVisible();
  await expect(table.getByText('Synthetic Case One', { exact: true })).toHaveCount(0);
});

test('case list preserves legacy checkbox selectors and namespaces IDs across instances', async ({ page }) => {
  await page.goto('/case-list');
  await expect(page.getByRole('checkbox', { name: 'Select all cases' })).toHaveCount(8);
  await expect(page.getByRole('checkbox', { name: 'Select case case-2001' })).toBeVisible();
  await expect(page.locator('#select-case-1001')).toHaveCount(1);
  await expect(page.locator('#select-all')).toHaveCount(1);
  await expect(page.locator('#select-secondary-case-2001')).toHaveCount(1);
  await expect(page.locator('#select-secondary-0')).toHaveAccessibleName('Select case 0');
  await expect(page.locator('#select-secondary-2')).toHaveCount(1);
  await expect(page.locator('#select-all-secondary')).toHaveCount(1);

  const checkboxIds = await page.locator('input[type="checkbox"]').evaluateAll(inputs => {
    const ids = inputs.map(input => input.id);
    return {
      missing: ids.filter(id => !id),
      duplicates: ids.filter((id, index) => ids.indexOf(id) !== index),
      unassociated: inputs.filter(input => {
        const labels = input instanceof HTMLInputElement ? input.labels : null;
        return labels?.length !== 1 || labels[0]?.control !== input;
      }).map(input => input.id),
    };
  });
  expect(checkboxIds).toEqual({ missing: [], duplicates: [], unassociated: [] });

  const sourceRows = page.getByRole('table', { name: 'Toolkit source cases', exact: true }).locator('tbody input[type="checkbox"]');
  const sourceReferences = [
    'd2e373c6-4e6a-4a01-88b1-983b4a6bdbd7',
    '5f5f0779-a71f-49c7-991b-fb2bedd41a94',
  ];
  await expect(sourceRows).toHaveCount(sourceReferences.length);
  for (const [index, reference] of sourceReferences.entries()) {
    const labels = await sourceRows.nth(index).evaluate(input =>
      input instanceof HTMLInputElement ? Array.from(input.labels ?? [], label => label.textContent?.trim()) : []);
    expect(labels).toEqual([`Select case ${reference}`]);
  }

  const secondary = page.getByRole('table', { name: 'Secondary cases' });
  const collision = page.getByRole('table', { name: 'Collision cases' });
  const clickLabel = async (table, checkbox) => {
    const id = await checkbox.getAttribute('id');
    await table.locator(`input[id="${id}"] + .govuk-checkboxes__label`).click();
  };
  for (const { table, names } of [
    { table: secondary, names: ['3', '2', 'all', '6', '7'] },
    { table: collision, names: ['secondary', '0', '3', 'all'] },
  ]) {
    for (const name of names) {
      const checkbox = table.getByRole('checkbox', { name: `Select case ${name}`, exact: true });
      await expect(checkbox).not.toBeChecked();
      await clickLabel(table, checkbox);
      await expect(checkbox).toBeChecked();
    }
  }
  const numericZero = secondary.getByRole('row', { name: /Synthetic Zero Case/ }).getByRole('checkbox', { name: 'Select case 0' });
  const stringZero = secondary.getByRole('row', { name: /Synthetic Secondary String Zero Case/ }).getByRole('checkbox', { name: 'Select case 0' });
  await clickLabel(secondary, stringZero);
  await expect(stringZero).toBeChecked();
  await expect(numericZero).not.toBeChecked();
  await clickLabel(secondary, numericZero);
  await expect(numericZero).toBeChecked();
  await expect(stringZero).toBeChecked();
  await expect(secondary.getByRole('checkbox', { name: 'Select all cases' })).not.toBeChecked();
  await expect(collision.getByRole('checkbox', { name: 'Select all cases' })).toBeChecked();
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('7');
  await expect(page.getByTestId('collision-selected-count')).toHaveText('4');

  const firstScope = page.getByRole('table', { name: 'First delimiter scope' });
  const secondScope = page.getByRole('table', { name: 'Second delimiter scope' });
  const firstScopeCheckbox = firstScope.getByRole('checkbox', { name: 'Select case c', exact: true });
  const secondScopeCheckbox = secondScope.getByRole('checkbox', { name: 'Select case b-c', exact: true });
  await clickLabel(secondScope, secondScopeCheckbox);
  await expect(secondScopeCheckbox).toBeChecked();
  await expect(firstScopeCheckbox).not.toBeChecked();
  await clickLabel(firstScope, firstScopeCheckbox);
  await expect(firstScopeCheckbox).toBeChecked();

  const primary = page.getByRole('table', { name: 'Primary cases', exact: true });
  await page.getByRole('navigation', { name: 'Pagination' }).locator('[aria-label="Next page"]').click();
  const digitStringCheckbox = primary.locator('#select-1234567890123456');
  await expect(digitStringCheckbox).toHaveAccessibleName('Select case 1234567890123456');
  await clickLabel(primary, digitStringCheckbox);
  await expect(digitStringCheckbox).toBeChecked();
  const unscopedCheckbox = primary.getByRole('checkbox', { name: 'Select case secondary-case-2001', exact: true });
  await clickLabel(primary, unscopedCheckbox);
  await expect(unscopedCheckbox).toBeChecked();
  await expect(secondary.getByRole('checkbox', { name: 'Select case case-2001', exact: true })).not.toBeChecked();

  const emptyTable = page.getByRole('table', { name: 'Empty cases' });
  const unspecifiedTable = page.getByRole('table', { name: 'Unspecified cases' });
  for (const table of [emptyTable, unspecifiedTable]) {
    const selectAll = table.getByRole('checkbox', { name: 'Select all cases' });
    await expect(selectAll).toBeDisabled();
    await expect(selectAll).not.toBeChecked();
    await expect(table.locator('tbody tr')).toHaveCount(0);
  }
  const disabledLabel = emptyTable.locator('label').filter({ hasText: 'Select all cases' });
  expect(await disabledLabel.evaluate(label =>
    label instanceof HTMLLabelElement && label.control instanceof HTMLInputElement && label.control.disabled
  )).toBe(true);
  const disabledDecoration = disabledLabel.locator('.govuk-checkboxes__label');
  await expect(disabledDecoration).toHaveCSS('cursor', 'not-allowed');
  await expect(disabledDecoration).toBeDisabled();
  const bounds = await disabledDecoration.boundingBox();
  if (!bounds) throw new Error('Disabled select-all label is not rendered');
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(emptyTable.getByRole('checkbox', { name: 'Select all cases' })).not.toBeChecked();
  await expect(page.getByTestId('empty-selection-events')).toHaveText('0');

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
  expect(phrases).toContain('Select all cases');
  await expect(page.getByRole('checkbox', { name: 'Dewis achos case-1001' })).toBeVisible();
});

test('case list labels select only their row for ambiguous and fallback case IDs', async ({ page }) => {
  await page.goto('/case-list');
  const created = '2024-04-15T12:00:00Z';
  const expectedRows = new Map([
    ['REF-2002', { case_id: 0, reference: 'REF-2002', name: 'Synthetic Zero Case', created: '2024-04-14T12:00:00Z' }],
    ['REF-2008', { case_id: '0', reference: 'REF-2008', name: 'Synthetic Secondary String Zero Case', created }],
    ['REF-2003', { reference: 'REF-2003', name: 'Synthetic Unidentified Case', created }],
    ['REF-2005', { case_id: 'all', reference: 'REF-2005', name: 'Synthetic Reserved Case', created }],
    ['REF-2006', { case_id: null, reference: 'REF-2006', name: 'Synthetic Null Case', created }],
    ['REF-2007', { case_id: '', reference: 'REF-2007', name: 'Synthetic Empty ID Case', created }],
    ['REF-3004', { case_id: 'all', reference: 'REF-3004', name: 'Synthetic Collision Reserved Case', created }],
  ]);
  const cases = [
    { tableName: 'Secondary cases', rowName: /Synthetic Zero Case/, accessibleName: 'Select case 0', index: 1, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2002' },
    { tableName: 'Secondary cases', rowName: /Synthetic Secondary String Zero Case/, accessibleName: 'Select case 0', index: 7, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2008' },
    { tableName: 'Secondary cases', rowName: /Synthetic Unidentified Case/, accessibleName: 'Select case 3', index: 2, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2003' },
    { tableName: 'Secondary cases', rowName: /Synthetic Reserved Case/, accessibleName: 'Select case all', index: 4, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2005' },
    { tableName: 'Secondary cases', rowName: /Synthetic Null Case/, accessibleName: 'Select case 6', index: 5, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2006' },
    { tableName: 'Secondary cases', rowName: /Synthetic Empty ID Case/, accessibleName: 'Select case 7', index: 6, countId: 'secondary-selected-count', rowsId: 'secondary-selected-rows', reference: 'REF-2007' },
    { tableName: 'Collision cases', rowName: /Synthetic Collision Reserved Case/, accessibleName: 'Select case all', index: 3, countId: 'collision-selected-count', rowsId: 'collision-selected-rows', reference: 'REF-3004' },
  ];

  for (const { tableName, rowName, accessibleName, index, countId, rowsId, reference } of cases) {
    const table = page.getByRole('table', { name: tableName, exact: true });
    const rowCheckboxes = table.locator('tbody input[type="checkbox"]');
    const selectAll = table.getByRole('checkbox', { name: 'Select all cases' });
    const count = page.getByTestId(countId);
    const row = table.getByRole('row', { name: rowName });
    const checkbox = row.getByRole('checkbox', { name: accessibleName, exact: true });
    const label = row.locator('.govuk-checkboxes__label');

    await expect(checkbox).not.toBeChecked();
    expect(await checkbox.evaluate(input =>
      input instanceof HTMLInputElement &&
      input.labels?.length === 1 &&
      input.labels[0]?.control === input &&
      input.labels[0]?.closest('tr') === input.closest('tr')
    )).toBe(true);

    await label.click();
    await expect(checkbox).toBeChecked();
    await expect.poll(() => rowCheckboxes.evaluateAll(inputs =>
      inputs.map(input => input instanceof HTMLInputElement && input.checked)
    )).toEqual(Array.from({ length: tableName === 'Secondary cases' ? 8 : 4 }, (_, checkboxIndex) => checkboxIndex === index));
    await expect(selectAll).not.toBeChecked();
    await expect(count).toHaveText('1');
    await expect(page.getByTestId(rowsId)).toHaveText(JSON.stringify([expectedRows.get(reference)]));

    await label.click();
    await expect(checkbox).not.toBeChecked();
    await expect.poll(() => rowCheckboxes.evaluateAll(inputs =>
      inputs.map(input => input instanceof HTMLInputElement && input.checked)
    )).toEqual(Array(tableName === 'Secondary cases' ? 8 : 4).fill(false));
    await expect(count).toHaveText('0');
    await expect(page.getByTestId(rowsId)).toHaveText('[]');
  }
});


test('case selection and select-all remain independent between list instances', async ({ page }) => {
  await page.goto('/case-list');
  const primary = page.getByRole('table', { name: 'Primary cases' });
  const secondary = page.getByRole('table', { name: 'Secondary cases' });
  const pagination = page.getByRole('navigation', { name: 'Pagination' });

  await secondary.locator('#select-secondary-case-2001 + .govuk-checkboxes__label').click();
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  await expect(page.getByTestId('selected-count')).toHaveText('0');

  const primarySelectAll = primary.getByRole('checkbox', { name: 'Select all cases' });
  const primarySelectAllLabel = primary.locator('#select-all + .govuk-checkboxes__label');
  await primarySelectAllLabel.click();
  await expect(primarySelectAll).toBeChecked();
  await expect(page.getByTestId('selected-count')).toHaveText('4');
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  for (const caseId of ['case-1001', 'case-1002']) {
    await expect(primary.getByRole('checkbox', { name: `Select case ${caseId}` })).toBeChecked();
  }
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect(primary.getByRole('checkbox', { name: 'Select case 1234567890123456' })).toBeChecked();
  await pagination.locator('[aria-label="Previous page"]').click();

  await primarySelectAllLabel.click();
  await expect(primarySelectAll).not.toBeChecked();
  await expect(page.getByTestId('selected-count')).toHaveText('0');
  await expect(page.getByTestId('secondary-selected-count')).toHaveText('1');
  for (const caseId of ['case-1001', 'case-1002']) {
    await expect(primary.getByRole('checkbox', { name: `Select case ${caseId}` })).not.toBeChecked();
  }
  await pagination.locator('[aria-label="Next page"]').click();
  await expect(primary.getByRole('checkbox', { name: 'Select case 1234567890123456' })).not.toBeChecked();

  const empty = page.getByRole('table', { name: 'Empty cases' });
  await expect(empty.getByRole('checkbox', { name: 'Select all cases' })).toBeDisabled();
  await expect(empty.locator('tbody tr')).toHaveCount(0);

  await test.step('native labels target their own controls in repeated default and named scopes', async () => {
    await page.goto('/case-list?repeated-scopes');
    const observed = [];
    for (const { scopeName, rowId, allId } of [
      { scopeName: 'default scope', rowId: 'select-1234567890123456', allId: 'select-all' },
      { scopeName: 'named scope', rowId: 'select-shared-1234567890123456', allId: 'select-all-shared' },
    ]) {
      const first = page.getByRole('table', { name: `First ${scopeName}`, exact: true });
      const second = page.getByRole('table', { name: `Second ${scopeName}`, exact: true });
      const firstRow = first.locator(`input[id="${rowId}"]`);
      const secondRow = second.locator(`input[id="${rowId}"]`);
      const firstAll = first.locator(`input[id="${allId}"]`);
      const secondAll = second.locator(`input[id="${allId}"]`);
      const rowLabel = second.locator('label').filter({ hasText: 'Select case 1234567890123456' });
      const allLabel = second.locator('label').filter({ hasText: 'Select all cases' });
      const association = [];
      for (const { label, id } of [{ label: rowLabel, id: rowId }, { label: allLabel, id: allId }]) {
        association.push(await label.evaluate((element, expectedId) => {
          const control = element instanceof HTMLLabelElement ? element.control : null;
          return control instanceof HTMLInputElement &&
            control.id === expectedId &&
            control.closest('table') === element.closest('table') &&
            control.labels?.length === 1 &&
            control.labels[0] === element;
        }, id));
      }
      const decoration = second.locator('label.govuk-checkboxes__label, label > .govuk-checkboxes__label');
      const rowDecoration = decoration.filter({ hasText: 'Select case 1234567890123456' });
      await rowDecoration.click();
      const rowChecked = [await firstRow.isChecked(), await secondRow.isChecked()];
      await rowDecoration.click();
      await decoration.filter({ hasText: 'Select all cases' }).click();
      const allChecked = [await firstAll.isChecked(), await secondAll.isChecked()];
      observed.push({ scopeName, association, rowChecked, allChecked });
    }

    expect(observed).toEqual([
      { scopeName: 'default scope', association: [true, true], rowChecked: [false, true], allChecked: [false, true] },
      { scopeName: 'named scope', association: [true, true], rowChecked: [false, true], allChecked: [false, true] },
    ]);
  });
});
