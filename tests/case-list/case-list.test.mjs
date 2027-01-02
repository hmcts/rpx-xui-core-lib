import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CaseListComponent, DateTimeFormatUtils, TableColumnConfig, TableConfig } from '@hmcts/rpx-xui-core-lib/ui/case-list';

const legacyBrowser = { isFirefox: () => false, isSafari: () => false, isIEOrEdge: () => false };

test('case list retains its public table configuration and date formatting contract', () => {
  const component = new CaseListComponent(legacyBrowser);
  const column = new TableColumnConfig();
  const config = new TableConfig();

  assert.equal(column.type, 'text');
  assert.equal(config.idField, '');
  assert.deepEqual(config.columnConfigs, []);
  assert.equal(DateTimeFormatUtils.formatDateAtTime(new Date('2019-12-14T16:19:29.379Z'), false), '14 Dec 2019 at 4:19 pm');
  assert.equal(component.formatDate(null), '-');
  assert.equal(component.formatDateAtTime(null), '-');
  assert.equal(component.formatDate(new Date('2021-04-17T12:00:00.000Z')), '17 Apr 2021');
});

test('case sharing preserves the pinned Toolkit availability contract', () => {
  const component = new CaseListComponent(legacyBrowser);
  const rows = [{ case_id: 'case-1' }, { case_id: 'case-2' }];
  component.cases = rows;

  assert.equal(component.canBeShared(rows[0]), true);
  assert.equal(component.canAnyBeShared(), true);
});

test('case list applies the Toolkit legacy Space-key fallback only for supported browser agents', () => {
  const row = { case_id: 'case-legacy-space' };
  const scenarios = [
    { browser: { isFirefox: true }, key: 'Space', expected: true },
    { browser: { isSafari: true }, key: 'Space', expected: true },
    { browser: { isIEOrEdge: true }, key: 'Space', expected: true },
    { browser: {}, key: 'Space', expected: false },
    { browser: { isFirefox: true }, key: ' ', expected: false },
    { browser: { isSafari: true }, key: 'Enter', expected: false },
  ];

  for (const scenario of scenarios) {
    const browserService = {
      isFirefox: () => Boolean(scenario.browser.isFirefox),
      isSafari: () => Boolean(scenario.browser.isSafari),
      isIEOrEdge: () => Boolean(scenario.browser.isIEOrEdge),
    };
    const component = new CaseListComponent(browserService);
    component.cases = [row];
    const emitted = [];
    component.selection.subscribe(value => emitted.push(value));
    const event = new Event('keyup');
    Object.defineProperty(event, 'key', { value: scenario.key });

    component.onKeyUp(/** @type {KeyboardEvent} */ (/** @type {unknown} */ (event)), row);

    assert.equal(component.isSelected(row), scenario.expected, `${JSON.stringify(scenario)}`);
    assert.equal(emitted.length, scenario.expected ? 1 : 0, `${JSON.stringify(scenario)}`);
  }
});

test('an empty case list is not reported as fully selected', () => {
  const component = new CaseListComponent(legacyBrowser);
  component.cases = [];
  assert.equal(component.canAnyBeShared(), false);
  assert.equal(component.allOnPageSelected(), false);
});

test('an undefined cases input is normalized before selection and rendering', () => {
  const component = new CaseListComponent(legacyBrowser);
  const selections = [];
  component.cases = undefined;
  component.selection.subscribe(value => selections.push(value));

  assert.deepEqual(component.cases, []);
  assert.equal(component.canAnyBeShared(), false);
  assert.equal(component.allOnPageSelected(), false);
  component.selectAll();
  assert.deepEqual(selections, [[]]);
});

test('case list emits the requested current page', () => {
  const component = new CaseListComponent(legacyBrowser);
  const pages = [];
  component.pageChange.subscribe(value => pages.push(value));
  component.goToPage(3);
  assert.equal(component.currentPageNo, 3);
  assert.deepEqual(pages, [3]);
});

test('case selection uses the configured row ID when case_id is absent', () => {
  const first = { id: 'row-1' };
  const second = { id: 'row-2' };
  const component = new CaseListComponent(legacyBrowser);
  component.tableConfig = { idField: 'id', columnConfigs: [] };
  component.cases = [first, second];

  component.changeSelection(first);
  assert.equal(component.isSelected(first), true);
  assert.equal(component.isSelected(second), false);
  component.changeSelection(second);
  assert.deepEqual(component.selectedCases, [first, second]);
  component.changeSelection(first);
  assert.deepEqual(component.selectedCases, [second]);
});

test('case selection uses Toolkit case_id identity when a configured row ID differs', () => {
  const selected = { case_id: 'ccd-case-1', '[CASE_REFERENCE]': 'REF-1' };
  const refreshed = { case_id: 'ccd-case-1', '[CASE_REFERENCE]': 'REF-2' };
  const distinct = { case_id: 'ccd-case-2', '[CASE_REFERENCE]': 'REF-1' };
  const missingCaseId = { '[CASE_REFERENCE]': 'ccd-case-1' };
  const component = new CaseListComponent(legacyBrowser);
  component.tableConfig = { idField: '[CASE_REFERENCE]', columnConfigs: [] };
  component.cases = [refreshed, distinct, missingCaseId];
  component.selectedCases = [selected];

  assert.equal(component.isSelected(refreshed), true);
  assert.equal(component.isSelected(distinct), false);
  assert.equal(component.isSelected(missingCaseId), false);

  component.changeSelection(refreshed);
  assert.deepEqual(component.selectedCases, []);
});

test('case selection keeps object identity when neither case_id nor row ID exists', () => {
  const first = { title: 'first' };
  const second = { title: 'second' };
  const component = new CaseListComponent(legacyBrowser);
  component.cases = [first, second];

  component.changeSelection(first);
  assert.equal(component.isSelected(first), true);
  assert.equal(component.isSelected(second), false);
  component.changeSelection(second);
  assert.deepEqual(component.selectedCases, [first, second]);
});

test('case selection emits the exact row arrays once per change', () => {
  const component = new CaseListComponent(legacyBrowser);
  const first = { case_id: 'case-1' };
  component.cases = [first];
  const emissions = [];
  component.selection.subscribe(selection => emissions.push(selection.slice()));

  component.changeSelection(first);
  component.changeSelection(first);

  assert.deepEqual(emissions, [[first], []]);
  assert.deepEqual(component.selectedCases, []);
});

test('select all emits the ordered selected arrays once per toggle', () => {
  const component = new CaseListComponent(legacyBrowser);
  const cases = [{ case_id: 'case-1' }, { case_id: 'case-2' }];
  component.cases = cases;
  const emissions = [];
  component.selection.subscribe(selection => emissions.push(selection.slice()));

  component.selectAll();
  component.selectAll();

  assert.deepEqual(emissions, [cases, []]);
  assert.deepEqual(component.selectedCases, []);
});
