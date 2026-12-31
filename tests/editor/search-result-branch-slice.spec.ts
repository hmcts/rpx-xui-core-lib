import { SimpleChange, VERSION } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';
import type { ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import type { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PlaceholderService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import {
  CaseState, CaseType, Jurisdiction, SearchResultComponent, SearchResultView, SearchResultViewItemComparatorFactory, SortOrder
} from '@hmcts/rpx-xui-core-lib/case/search-results';
import type { SearchResultViewColumn, SearchResultViewItem } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { describe, expect, it, vi } from 'vitest';

function setup() {
  const storage = new SessionStorageService();
  const removeItem = vi.spyOn(storage, 'removeItem').mockImplementation(() => {});
  const browserService = {
    isFirefox: vi.fn().mockReturnValue(false),
    isSafari: vi.fn().mockReturnValue(false),
    isIEOrEdge: vi.fn().mockReturnValue(false)
  } as unknown as BrowserService;
  const component = new SearchResultComponent(
    new SearchResultViewItemComparatorFactory(),
    { getPaginationPageSize: () => 25 } as AbstractAppConfig,
    { isEnabled: false } as ActivityService,
    new CaseReferencePipe(), new PlaceholderService(), browserService, storage
  );
  return { component, removeItem, browserService };
}

function column(id: string, type: 'Text' | 'Number' | 'Complex', order = 1): SearchResultViewColumn {
  return { case_field_id: id, case_field_type: { id: type, type }, label: id, order };
}

function results(columns: SearchResultViewColumn[], items: SearchResultViewItem[]): SearchResultView {
  return Object.assign(new SearchResultView(), { columns, results: items });
}

describe('Search result component contracts', () => {
  it('emits an empty selection and clears the event URL when no preselection was provided', async () => {
    const { component, removeItem } = setup();
    const selected = vi.fn();
    component.preSelectedCases = null;
    component.selection.subscribe(selected);

    component.ngOnInit();

    expect(removeItem).toHaveBeenCalledExactlyOnceWith('eventUrl');
    if (Number.parseInt(VERSION.major, 10) >= 22) expect(selected).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(selected).toHaveBeenCalledExactlyOnceWith([]);
    if (Number.parseInt(VERSION.major, 10) >= 22) {
      const changing = setup().component;
      const currentSelection = vi.fn();
      changing.selection.subscribe(currentSelection);
      changing.ngOnInit();
      changing.selectedCases.push({ case_id: 'newly-selected', case_fields: {} });
      await Promise.resolve();
      expect(currentSelection).toHaveBeenCalledExactlyOnceWith([{ case_id: 'newly-selected', case_fields: {} }]);
      const pending = setup().component;
      const staleSelection = vi.fn();
      pending.selection.subscribe(staleSelection);
      pending.ngOnInit();
      pending.ngOnDestroy();
      await Promise.resolve();
      expect(staleSelection).not.toHaveBeenCalled();
    }
  });

  it('changes a single shareable row by case ID and clears the remaining selection on reset', () => {
    const { component } = setup();
    const first = { case_id: '1111222233334444', case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } };
    const second = { ...first, case_id: '5555666677778888' };
    const ineligible = { case_id: '9999000011112222', case_fields: {}, supplementary_data: {} };
    const missingSharingData: SearchResultViewItem = { ...ineligible, supplementary_data: null };
    expect(component.canBeShared(first)).toBe(true);
    expect(component.canBeShared(missingSharingData)).toBe(false);
    expect(component.canBeShared(ineligible)).toBe(false);
    const selectionHistory: string[][] = [];
    component.selection.subscribe(selected => selectionHistory.push(selected.map(row => row.case_id)));

    component.changeSelection(first);
    component.changeSelection(second);
    component.changeSelection(ineligible);
    expect(component.isSelected({ ...first })).toBe(true);
    expect(component.isSelected(ineligible)).toBe(false);
    component.changeSelection({ ...second });
    expect(component.selectedCases).toEqual([first]);
    component.clearSelection();

    expect(selectionHistory).toEqual([
      [first.case_id], [first.case_id, second.case_id], [first.case_id, second.case_id], [first.case_id], []
    ]);
    expect(component.selectedCases).toEqual([]);
  });

  it('alternates delegated sort direction and resets it when the user changes column', () => {
    const { component } = setup();
    component.consumerSortingEnabled = true;
    const name = column('name', 'Text');
    const amount = column('amount', 'Number');
    const emitted: SearchResultComponent['consumerSortParameters'][] = [];
    component.sortHandler.subscribe(sort => emitted.push({ ...sort }));

    component.sort(name);
    expect(component.isSortAscending(name)).toBe(false);
    component.sort(name);
    expect(component.isSortAscending(name)).toBe(true);
    component.sort(name);
    component.sort(amount);

    expect(emitted).toEqual([
      { column: 'name', type: 'Text', order: SortOrder.DESCENDING },
      { column: 'name', type: 'Text', order: SortOrder.ASCENDING },
      { column: 'name', type: 'Text', order: SortOrder.DESCENDING },
      { column: 'amount', type: 'Number', order: SortOrder.DESCENDING }
    ]);
    expect(component.isSortAscending(name)).toBeNull();
  });

  it('keeps the current local sort when an unsupported column is selected', () => {
    const { component } = setup();
    const sort = vi.fn();
    component.sortHandler.subscribe(sort);
    component.sort(column('amount', 'Number'));
    const supportedSort = component.sortParameters;
    expect(supportedSort.sortOrder).toBe(SortOrder.DESCENDING);
    expect(supportedSort.comparator.compare(
      { case_id: 'low', case_fields: { amount: 3 } }, { case_id: 'high', case_fields: { amount: 18 } }
    )).toBe(-15);

    component.sort(column('contact', 'Complex'));

    expect(component.sortParameters).toBe(supportedSort);
    expect(sort).not.toHaveBeenCalled();
  });

  it('formats a case reference through either public column shape and preserves other numeric text', () => {
    const { component } = setup();
    const row = {
      case_id: '1234567890123456',
      case_fields: { '[CASE_REFERENCE]': '1234567890123456', numberLabel: '9876543210123456' }
    };

    expect(component.hyphenateIfCaseReferenceOrGet({ case_field_id: '[CASE_REFERENCE]' }, row)).toBe('1234-5678-9012-3456');
    expect(component.hyphenateIfCaseReferenceOrGet({ id: '[CASE_REFERENCE]' }, row)).toBe('1234-5678-9012-3456');
    expect(component.hyphenateIfCaseReferenceOrGet({ id: 'numberLabel' }, row)).toBe('9876543210123456');
  });

  it('caps the server result count and updates the pagination warning when the result total drops', () => {
    const { component } = setup();
    component.resultView = results([], [{ case_id: 'case-1', case_fields: {} }]);
    component.draftsCount = 1;
    component.paginationMetadata = { totalResultsCount: 10_050, totalPagesCount: 402 };

    expect(component.resultTotal).toBe(10_000);
    expect(component.getTotalResults()).toBe(10_000);
    expect(component.paginationLimitEnforced).toBe(true);

    component.paginationMetadata = { totalResultsCount: 9_900, totalPagesCount: 396 };
    expect(component.getTotalResults()).toBe(9_901);
    expect(component.resultTotal).toBe(9_900);
    expect(component.paginationLimitEnforced).toBe(false);
  });

  it('maintains a draft offset after delegated page data changes and resets the old sort', () => {
    const { component } = setup();
    const initial = results([], [{ case_id: 'DRAFT001', case_fields: {} }, { case_id: 'case-1', case_fields: {} }]);
    const pageTwo = results([column('second', 'Text', 2), column('first', 'Text', 1)], [{ case_id: 'case-2', case_fields: {} }]);
    component.paginationMetadata = { totalResultsCount: 26, totalPagesCount: 2 };
    component.resultView = initial;
    component.ngOnChanges({ resultView: new SimpleChange(undefined, initial, true) });
    expect(component.getFirstResult()).toBe(1);
    expect(component.getLastResult()).toBe(2);
    component.sort(column('first', 'Text'));
    component.goToPage(2);
    expect(component.hideRows).toBe(true);

    component.resultView = pageTwo;
    component.ngOnChanges({ resultView: new SimpleChange(initial, pageTwo, false) });

    expect(component.hideRows).toBe(false);
    expect(component.sortParameters).toBeUndefined();
    expect(component.resultView.columns.map(definition => definition.case_field_id)).toEqual(['first', 'second']);
    expect(pageTwo.columns.map(definition => definition.case_field_id)).toEqual(['second', 'first']);
    expect(component.getFirstResult()).toBe(27);
    expect(component.getLastResult()).toBe(27);
  });

  it('emits the current filter payload on pagination and focuses the page top', () => {
    const { component } = setup();
    const changePage = vi.fn();
    const heading = document.createElement('h2');
    heading.id = 'top';
    heading.tabIndex = -1;
    const previous = document.createElement('button');
    document.body.append(heading, previous);
    component.changePage.subscribe(changePage);
    component.caseState = Object.assign(new CaseState(), { id: 'OPEN' });
    component.caseFilterFG = new FormGroup({ reference: new FormControl('Case reference') });
    component.metadataFields = ['reference'];

    try {
      previous.focus();
      component.goToPage(2);

      expect(document.activeElement).toBe(heading);
      expect(changePage).toHaveBeenCalledExactlyOnceWith({
        selected: {
          init: false, jurisdiction: undefined, caseType: undefined, caseState: component.caseState,
          formGroup: component.caseFilterFG, metadataFields: ['reference'], page: 2
        },
        queryParams: { jurisdiction: null, 'case-type': null, 'case-state': 'OPEN' }
      });
    } finally {
      heading.remove();
      previous.remove();
    }
  });

  it('uses the configured identifiers in the case link and emits the chosen case ID', () => {
    const { component } = setup();
    const clicked = vi.fn();
    component.clickCase.subscribe(clicked);
    component.jurisdiction = Object.assign(new Jurisdiction(), { id: 'CIVIL' });
    component.caseType = Object.assign(new CaseType(), { id: 'Claim' });
    component.caseLinkUrlTemplate = '/cases/case-details/jurisdiction_id/caseType_id/case_id';

    expect(component.prepareCaseLinkUrl('1111222233334444')).toBe('/cases/case-details/CIVIL/Claim/1111222233334444');
    component.goToCase('1111222233334444');

    expect(clicked).toHaveBeenCalledExactlyOnceWith({ caseId: '1111222233334444' });
  });

  it('does not synthesize a Space selection when native checkbox handling applies', () => {
    const { component, browserService } = setup();
    const row = { case_id: '1111222233334444', case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } };

    component.onKeyUp({ key: ' ' } as KeyboardEvent, row);

    expect(browserService.isFirefox).toHaveBeenCalledOnce();
    expect(browserService.isSafari).toHaveBeenCalledOnce();
    expect(browserService.isIEOrEdge).toHaveBeenCalledOnce();
    expect(component.selectedCases).toEqual([]);
  });

  it('uses the Firefox fallback for the legacy Space key event', () => {
    const { component, browserService } = setup();
    const row = { case_id: '1111222233334444', case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } };
    vi.mocked(browserService.isFirefox).mockReturnValue(true);

    component.onKeyUp({ key: ' ' } as KeyboardEvent, row);

    expect(component.selectedCases).toEqual([row]);
    expect(browserService.isSafari).not.toHaveBeenCalled();
    expect(browserService.isIEOrEdge).not.toHaveBeenCalled();
  });

  it('uses the Safari fallback for the legacy Space key event', () => {
    const { component, browserService } = setup();
    const row = { case_id: '1111222233334444', case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } };
    vi.mocked(browserService.isSafari).mockReturnValue(true);

    component.onKeyUp({ key: ' ' } as KeyboardEvent, row);

    expect(component.selectedCases).toEqual([row]);
    expect(browserService.isFirefox).toHaveBeenCalledOnce();
    expect(browserService.isIEOrEdge).not.toHaveBeenCalled();
  });

  it('uses the IE/Edge fallback for the legacy Space key event', () => {
    const { component, browserService } = setup();
    const row = { case_id: '1111222233334444', case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } };
    vi.mocked(browserService.isIEOrEdge).mockReturnValue(true);

    component.onKeyUp({ key: ' ' } as KeyboardEvent, row);

    expect(component.selectedCases).toEqual([row]);
    expect(browserService.isFirefox).toHaveBeenCalledOnce();
    expect(browserService.isSafari).toHaveBeenCalledOnce();
  });
});
