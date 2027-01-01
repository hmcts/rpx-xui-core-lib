import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef, Component, DebugElement, ViewChild, ViewContainerRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Store, StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { FormGroup } from '@angular/forms';
import { MARKED_OPTIONS, MarkdownService } from 'ngx-markdown';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { AbstractAppConfig, AuthService, CaseField, CasesService, CurrentUserService, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentManagementService, PALETTE_REGISTRY, READ_FIELD_RESOLVER, WindowService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { ActivityPollingService, ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseState, SearchResultComponent, SearchResultModule, SearchResultView } from '@hmcts/rpx-xui-core-lib/case/search-results';

import { PaletteModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.module';
import { WorkbasketFiltersModule as LegacyWorkbasketFiltersModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/workbasket-filters/workbasket-filters.module';
import { connectFixtureViewer } from './search-viewer-session';
import { WorkbasketFiltersComponent, WorkbasketFiltersModule, WORKBASKET_ALERTS, WORKBASKET_FILTER_STORAGE, WORKBASKET_INPUT_SOURCE, WORKBASKET_JURISDICTION } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketApplyEvent, WorkbasketInput, WorkbasketJurisdiction } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { ConditionalShowFormDirective } from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/conditional-show-form.directive';
import { FieldWriteComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/base-field/field-write.component';
import { PaletteService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.service';

const shareable = '1111222233334444';
const locked = '5555666677778888';
const fullSuiteHeavyTestTimeoutMs = 45_000;

@Component({
  standalone: false,
  template: `
    <ng-container #writer></ng-container>
    @if (showWorkbasket) {
      @if (legacyWorkbasket) {
        <ccd-workbasket-filters [jurisdictions]="workbasketJurisdictions" [defaults]="workbasketDefaults" [resultsHeadingId]="workbasketHeadingId" (onApply)="appliedWorkbasketEvents.push($event)"></ccd-workbasket-filters>
      } @else {
        <rpx-workbasket-filters [jurisdictions]="workbasketJurisdictions" [defaults]="workbasketDefaults" [resultsHeadingId]="workbasketHeadingId"></rpx-workbasket-filters>
      }
    }
    @for (id of tables; track id) {
      <ccd-search-result [selectionEnabled]="true" [consumerSortingEnabled]="pages[id]?.delegated ?? true" [page]="pages[id]?.page ?? 1"
        [jurisdiction]="jurisdiction" [caseType]="caseType" [caseState]="pages[id]?.caseState ?? undefined"
        [preSelectedCases]="preSelectedCases" caseLinkUrlTemplate="/cases/case_id"
        [paginationMetadata]="pages[id]?.metadata ?? pagination" [resultView]="pages[id]?.view ?? view"
        (selection)="recordSelection($event)"></ccd-search-result>
    }
  `
})
class ResultsHost {
  showWorkbasket = false;
  legacyWorkbasket = false;
  workbasketHeadingId?: string;
  workbasketJurisdictions: WorkbasketJurisdiction[] = [];
  workbasketDefaults?: { jurisdiction_id?: string; case_type_id?: string };
  appliedWorkbasketEvents: WorkbasketApplyEvent[] = [];
  @ViewChild('writer', { read: ViewContainerRef, static: true }) writer: ViewContainerRef;
  tables = [0];
  pages: {
    page: number;
    delegated: boolean;
    metadata: { totalPagesCount: number; totalResultsCount: number };
    view?: SearchResultView;
    caseState?: SearchResultComponent['caseState'];
  }[] = [];
  preSelectedCases: SearchResultComponent['preSelectedCases'] = [];
  selectionEvents: string[][] = [];
  jurisdiction = { id: 'TEST' } as SearchResultComponent['jurisdiction'];
  caseType = { id: 'Sample' } as SearchResultComponent['caseType'];
  pagination = { totalPagesCount: 1, totalResultsCount: 2 };
  recordSelection(cases: SearchResultComponent['selectedCases']): void {
    this.selectionEvents.push(cases.map(aCase => aCase.case_id));
  }
  view: SearchResultView = Object.assign(new SearchResultView(), {
    columns: [{ case_field_id: 'reference', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 }],
    results: [
      { case_id: shareable, case_fields: {}, supplementary_data: { orgs_assigned_users: [] as string[] } },
      { case_id: locked, case_fields: {}, supplementary_data: {} }
    ]
  });
}

@Component({
  imports: [SearchResultModule],
  template: `<ccd-search-result [page]="1" [jurisdiction]="jurisdiction" [caseType]="caseType"
    caseLinkUrlTemplate="/cases/case_id" [paginationMetadata]="pagination" [resultView]="view"></ccd-search-result>`
})
class StandaloneResultsHost extends ResultsHost {}

async function createTables({ count = 1, view, total = 2, activityUrl = '', withEditor = false, pages = [], preSelectedCases = [], workbasketInputs = [], captureFixture }: {
  captureFixture?: (fixture: ComponentFixture<ResultsHost>) => void;
  count?: number; view?: SearchResultView; total?: number; activityUrl?: string; withEditor?: boolean; pages?: ResultsHost['pages']; workbasketInputs?: WorkbasketInput[];
  preSelectedCases?: SearchResultComponent['preSelectedCases'];
} = {}) {
  await TestBed.configureTestingModule({
    imports: [SearchResultModule, WorkbasketFiltersModule, LegacyWorkbasketFiltersModule, StoreModule.forRoot({}), EffectsModule.forRoot([]), ...(withEditor ? [PaletteModule] : [])],
    declarations: [ResultsHost],
    providers: [
      { provide: WORKBASKET_INPUT_SOURCE, useValue: { getWorkbasketInputs: () => of(workbasketInputs.map(input => ({ ...input, field: { ...input.field } }))) } },
      { provide: WORKBASKET_JURISDICTION, useValue: { announceSelectedJurisdiction: (): void => undefined } },
      { provide: WORKBASKET_ALERTS, useValue: { isPreserveAlerts: () => false, setPreserveAlerts: (): void => undefined } },
      { provide: WORKBASKET_FILTER_STORAGE, useValue: {
        getLocalStorage: (): string | null => null, setLocalStorage: (): void => undefined,
        removeLocalStorage: (): void => undefined
      } },
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      CaseReferencePipe, AuthService, HttpService, HttpErrorService, LoadingService, DocumentManagementService,
      { provide: CasesService, useValue: {} },
      { provide: WindowService, useValue: {
        openOnNewTabWithMessage: vi.fn(), getLocalStorage: (): string | null => null,
        setLocalStorage: vi.fn(), removeLocalStorage: vi.fn()
      } },
      { provide: RpxTranslationService, useValue: {
        language$: new BehaviorSubject('en'),
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string, replacements: Record<string, string> = {},
          literals: Record<string, string> = {}) => of(value.replace(/%([\w]+)%/g, (_token: string, key: string) =>
          literals[key] ?? replacements[key] ?? `%${key}%`))
      } },
      { provide: AbstractAppConfig, useValue: {
        getActivityUrl: () => activityUrl, getActivityBatchCollectionDelayMs: () => 60_000,
        getActivityNexPollRequestMs: () => 60_000, getActivityMaxRequestPerBatch: () => 30, getActivityRetry: () => 0,
        getPaginationPageSize: () => 25, getRemoteHrsUrl: () => '^/remote-hrs', getHrsUrl: () => '/hrs',
        getRemoteDocumentManagementUrl: () => '^/remote-dm', getCdamExclusionList: () => '',
        getDocumentManagementUrl: () => '/documents', getDocumentManagementUrlV2: () => '/documents', getAnnotationApiUrl: () => '/annotations'
      } }
    ]
  }).compileComponents();
  connectFixtureViewer(TestBed.inject(Store));
  const fixture = TestBed.createComponent(ResultsHost);
  fixture.componentInstance.tables = Array.from({ length: count }, (_, i) => i);
  if (view) fixture.componentInstance.view = view;
  fixture.componentInstance.pages = pages;
  fixture.componentInstance.preSelectedCases = preSelectedCases;
  fixture.componentInstance.pagination = { totalPagesCount: Math.ceil(total / 25), totalResultsCount: total };
  fixture.detectChanges();
  await fixture.whenStable();
  captureFixture?.(fixture);
  return fixture.debugElement.queryAll(By.directive(SearchResultComponent));
}

describe('Search result table accessibility', () => {
  it('renders projected workbasket fields, binds the core form and applies on Enter through the legacy adapter', async () => {
    let fixture!: ComponentFixture<ResultsHost>;
    const inputs: WorkbasketInput[] = [
      {
        label: 'Mode', order: 1,
        field: { id: 'Mode', label: 'Mode', field_type: { id: 'Text', type: 'Text' }, value: '' }
      },
      {
        label: 'District', order: 2,
        field: { id: 'District', label: 'District', show_condition: 'Mode="expanded"',
          field_type: { id: 'Text', type: 'Text' }, value: '' }
      }
    ];
    await createTables({ withEditor: true, workbasketInputs: inputs, captureFixture: created => { fixture = created; } });
    fixture.componentInstance.legacyWorkbasket = true;
    fixture.componentInstance.showWorkbasket = true;
    fixture.componentInstance.workbasketJurisdictions = [{
      id: 'PROBATE', name: 'Probate', caseTypes: [{ id: 'Grant', name: 'Grant' }]
    }];
    fixture.componentInstance.workbasketDefaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant' };
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).injector.get(ChangeDetectorRef).markForCheck();
    for (const writer of fixture.debugElement.queryAll(By.directive(FieldWriteComponent))) {
      writer.injector.get(ChangeDetectorRef).markForCheck();
    }
    fixture.detectChanges();

    const coreFilters = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    const conditionalNode = fixture.debugElement.queryAllNodes(By.directive(ConditionalShowFormDirective))[0];
    expect(conditionalNode).toBeDefined();
    const conditional = conditionalNode.injector.get(ConditionalShowFormDirective);
    expect(conditional.formGroup).toBe(coreFilters.formGroup);
    expect(conditional.contextFields.map(field => [field.id, field.show_condition])).toEqual([
      ['Mode', undefined], ['District', 'Mode="expanded"']
    ]);
    const evaluatedFormValues: unknown[] = [];
    const originalEvaluation = conditional.evalAllShowHideConditions.bind(conditional);
    vi.spyOn(conditional, 'evalAllShowHideConditions').mockImplementation(() => {
      evaluatedFormValues.push(conditional.formGroup.getRawValue());
      originalEvaluation();
    });
    let fields = Array.from(fixture.nativeElement.querySelectorAll('ccd-write-text-field input')) as HTMLInputElement[];
    expect(fields).toHaveLength(2);
    const conditionalControl = coreFilters.formGroup.get('District') as unknown as { caseField?: { hidden?: boolean } };
    const conditionalField = fields[1].closest('ccd-field-write')?.firstElementChild as HTMLElement;
    const districtWriter = fixture.debugElement.queryAll(By.directive(FieldWriteComponent))
      .map(node => node.componentInstance as FieldWriteComponent).find(writer => writer.caseField.id === 'District');
    expect(districtWriter?.caseField).toBe(conditionalControl.caseField);
    expect(conditionalControl.caseField?.hidden).toBe(true);
    expect(conditionalField.hidden).toBe(true);
    const evaluationsBeforeInput = evaluatedFormValues.length;
    await userEvent.fill(fields[0], 'expanded');
    expect(coreFilters.formGroup.getRawValue()).toMatchObject({ Mode: 'expanded' });
    await vi.waitFor(() => {
      expect(evaluatedFormValues.slice(evaluationsBeforeInput)).toContainEqual(expect.objectContaining({ Mode: 'expanded' }));
    }, { timeout: 1000 });
    await vi.waitFor(() => expect(conditionalControl.caseField?.hidden).toBe(false), { timeout: 1000 });
    fixture.changeDetectorRef.markForCheck();
    fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).injector.get(ChangeDetectorRef).markForCheck();
    for (const writer of fixture.debugElement.queryAll(By.directive(FieldWriteComponent))) {
      writer.injector.get(ChangeDetectorRef).markForCheck();
    }
    fixture.detectChanges();
    await fixture.whenStable();
    expect(conditionalField.hidden).toBe(false);
    fields = Array.from(fixture.nativeElement.querySelectorAll('ccd-write-text-field input')) as HTMLInputElement[];
    expect(fields).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('District');
    expect(coreFilters.formGroup.get('District')).not.toBeNull();

    fixture.componentInstance.appliedWorkbasketEvents.length = 0;
    await userEvent.fill(fields[1], 'Local district');
    await userEvent.keyboard('[Enter]');

    expect(fixture.componentInstance.appliedWorkbasketEvents).toHaveLength(1);
    const applied = fixture.componentInstance.appliedWorkbasketEvents[0];
    expect(applied.selected.formGroup?.getRawValue()).toEqual({
      Mode: 'expanded', District: 'Local district', dateFrom: null, dateTo: null
    });
    expect(coreFilters.formGroup.getRawValue()).toEqual({
      Mode: 'expanded', District: 'Local district', dateFrom: null, dateTo: null
    });
  }, fullSuiteHeavyTestTimeoutMs);

  it('defaults Workbasket Apply focus to a rendered Core results heading', async () => {
    let fixture!: ComponentFixture<ResultsHost>;
    await createTables({ count: 1, captureFixture: created => { fixture = created; } });
    fixture.componentInstance.showWorkbasket = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();

    const heading = fixture.nativeElement.querySelector('caption h2') as HTMLElement;
    expect(heading).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#search-result-heading__text')).toBeNull();
    const filters = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    filters.selected.jurisdiction = { id: 'TEST', name: 'Test', caseTypes: [] };
    filters.selected.caseType = { id: 'Sample', name: 'Sample', states: [] };
    filters.selected.formGroup = new FormGroup({});
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.workbasket-filters-apply') as HTMLButtonElement;
    button.focus();
    await userEvent.keyboard('[Enter]');

    expect(document.activeElement).toBe(heading);
  });

  it.each([false, true])('moves workbasket keyboard Apply focus to the chosen real results heading with legacy adapter %s', async legacy => {
    let fixture!: ComponentFixture<ResultsHost>;
    await createTables({ count: 2, withEditor: legacy, captureFixture: created => { fixture = created; } });
    fixture.componentInstance.legacyWorkbasket = legacy;
    fixture.componentInstance.showWorkbasket = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const headings = Array.from(fixture.nativeElement.querySelectorAll('caption h2')) as HTMLElement[];
    expect(headings).toHaveLength(2);
    const filters = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    fixture.componentInstance.workbasketHeadingId = headings[1].id;
    filters.selected.jurisdiction = { id: 'TEST', name: 'Test', caseTypes: [] };
    filters.selected.caseType = { id: 'Sample', name: 'Sample', states: [] };
    filters.selected.formGroup = new FormGroup({});
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.workbasket-filters-apply') as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.focus();
    await userEvent.keyboard('[Enter]');
    expect(document.activeElement).toBe(headings[1]);
    expect(document.activeElement).not.toBe(headings[0]);
  });

  it('names case selection and disables ineligible rows', async () => {
    const [fixture] = await createTables();
    const table = page.elementLocator(fixture.nativeElement);
    expect(table.getByRole('checkbox', { name: 'Select all cases', exact: true }).elements()).toHaveLength(1);
    expect(table.getByRole('checkbox', { name: 'Select case ' + shareable }).elements()).toHaveLength(1);
    expect((table.getByRole('checkbox', { name: 'Select case ' + locked }).element() as HTMLInputElement).disabled).toBe(true);
  });

  it('emits one consumer sort for one keyboard activation', async () => {
    const [fixture] = await createTables();
    const sort = vi.fn();
    fixture.componentInstance.sortHandler.subscribe(sort);
    (fixture.nativeElement.querySelector('.sort-widget') as HTMLElement).focus();
    await userEvent.keyboard('[Enter]');
    expect(sort).toHaveBeenCalledTimes(1);
  });

  it('toggles local Toolkit sort direction and exposes it through aria-sort', async () => {
    const view = Object.assign(new SearchResultView(), {
      columns: [{ case_field_id: 'reference', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 }],
      results: [
        { case_id: 'CASE-A', case_fields: { reference: 'A' }, supplementary_data: {} },
        { case_id: 'CASE-B', case_fields: { reference: 'B' }, supplementary_data: {} }
      ]
    });
    const [fixture] = await createTables({ pages: [
      { page: 1, delegated: false, metadata: { totalPagesCount: 1, totalResultsCount: 2 }, view }
    ] });
    const sort = page.elementLocator(fixture.nativeElement).getByRole('link', { name: 'Sort Reference' });
    const header = fixture.nativeElement.querySelector('th[scope="col"]') as HTMLElement;

    await userEvent.click(sort.element());
    expect(header.getAttribute('aria-sort')).toBe('descending');
    await userEvent.click(sort.element());
    expect(header.getAttribute('aria-sort')).toBe('ascending');
  }, fullSuiteHeavyTestTimeoutMs);

  it('recognises the standardized space key in the legacy browser selection fallback', async () => {
    let host!: ComponentFixture<ResultsHost>;
    const [result] = await createTables({
      pages: [{ page: 1, delegated: false, metadata: { totalPagesCount: 1, totalResultsCount: 2 } }],
      captureFixture: fixture => { host = fixture; }
    });
    const component = result.componentInstance as SearchResultComponent;
    Object.defineProperty(component, 'browserService', {
      value: { isFirefox: () => true, isSafari: () => false, isIEOrEdge: () => false }
    });
    const checkbox = page.elementLocator(result.nativeElement as HTMLElement).getByRole('checkbox', {
      name: `Select case ${shareable}`, exact: true
    });
    const input = checkbox.element() as HTMLInputElement;
    expect(component.consumerSortingEnabled).toBe(false);
    expect(input.checked).toBe(false);
    input.focus();
    const initialSelectionEvents = host.componentInstance.selectionEvents.length;
    await userEvent.keyboard('[Space]');

    expect(host.componentInstance.selectionEvents.slice(initialSelectionEvents)).toEqual([[shareable]]);
    expect(input.checked).toBe(true);

    const select = vi.spyOn(component, 'changeSelection');
    component.onKeyUp(new KeyboardEvent('keyup', { key: ' ' }), component.resultView.results[0]);
    expect(select).toHaveBeenCalledExactlyOnceWith(component.resultView.results[0]);
  });

  it('keeps selection labels local to each result table', async () => {
    const fixtures = await createTables({ count: 2 });
    const inputs = fixtures.flatMap(fixture => [...fixture.nativeElement.querySelectorAll('input[type=checkbox]')] as HTMLInputElement[]);
    expect(new Set(inputs.map(input => input.id)).size).toBe(inputs.length);
    for (const input of inputs) expect(input.labels?.[0]?.control).toBe(input);
  });

  it('selects only shareable results when toggling the page selection', async () => {
    const [fixture] = await createTables();
    const component = fixture.componentInstance as SearchResultComponent;
    const emittedSelections: string[][] = [];
    component.selection.subscribe(cases => emittedSelections.push(cases.map(aCase => aCase.case_id)));
    const selectAll = fixture.nativeElement.querySelector('input[name="select-all"]') as HTMLInputElement;

    await userEvent.click(selectAll);

    expect(selectAll.checked).toBe(true);
    expect(component.selectedCases.map(aCase => aCase.case_id)).toEqual([shareable]);
    expect(emittedSelections.at(-1)).toEqual([shareable]);

    await userEvent.click(selectAll);

    expect(selectAll.checked).toBe(false);
    expect(component.selectedCases).toEqual([]);
    expect(emittedSelections.at(-1)).toEqual([]);
  });

  it('initializes duplicate preselected case IDs once', async () => {
    const [fixture] = await createTables({ preSelectedCases: [
      { case_id: shareable, case_fields: {}, supplementary_data: { orgs_assigned_users: [] } },
      { case_id: shareable, case_fields: {}, supplementary_data: { orgs_assigned_users: [] } }
    ] });
    const component = fixture.componentInstance as SearchResultComponent;
    const host = fixture.parent.componentInstance as ResultsHost;
    expect(component.selectedCases.map(aCase => aCase.case_id)).toEqual([shareable]);
    expect(host.selectionEvents).toEqual([[shareable]]);
  });

  it('preserves off-page selections while toggling the current page', async () => {
    const offPage = '9999000011112222';
    const [fixture] = await createTables({ preSelectedCases: [
      { case_id: offPage, case_fields: {}, supplementary_data: { orgs_assigned_users: [] } }
    ] });
    const host = fixture.parent.componentInstance as ResultsHost;
    const selectAll = fixture.nativeElement.querySelector('input[name="select-all"]') as HTMLInputElement;

    await userEvent.click(selectAll);
    expect(host.selectionEvents.at(-1)).toEqual([offPage, shareable]);

    await userEvent.click(selectAll);
    expect(host.selectionEvents.at(-1)).toEqual([offPage]);
  });
});

describe('Search result pagination summary', () => {
  const rows = (count: number, draftCount = 0) => Array.from({ length: count }, (_, index) => ({
    case_id: index < draftCount ? `DRAFT${index + 1}` : `LOCAL${String(index - draftCount + 1).padStart(4, '0')}`,
    case_fields: {},
    supplementary_data: { orgs_assigned_users: [] as string[] }
  }));
  const viewWith = (items: ReturnType<typeof rows>) => Object.assign(new SearchResultView(), {
    columns: [{ case_field_id: 'reference', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 }],
    results: items
  });
  const summary = (fixture: DebugElement) =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-test="search-result-summary__text"]')?.textContent.replace(/\s+/g, ' ').trim();

  it('clamps result totals at 10,000 and shows the pagination limit warning only when reached', async () => {
    const [table] = await createTables({ total: 9999 });
    const component = table.componentInstance as SearchResultComponent;
    const host = table.parent.componentInstance as ResultsHost;
    const root = table.nativeElement as HTMLElement;

    expect(component.resultTotal).toBe(9999);
    table.injector.get(ChangeDetectorRef).detectChanges();
    expect(root.querySelector('.pagination-limit-warning')).toBeNull();

    host.pagination.totalResultsCount = 10000;
    expect(component.resultTotal).toBe(10000);
    table.injector.get(ChangeDetectorRef).detectChanges();
    expect(root.querySelector('.pagination-limit-warning')).not.toBeNull();

    host.pagination.totalResultsCount = 10100;
    expect(component.resultTotal).toBe(10000);
    table.injector.get(ChangeDetectorRef).detectChanges();
    expect(root.querySelector('.pagination-limit-warning')).not.toBeNull();
  });

  it('uses the sliced local page window and does not count an included draft twice', async () => {
    const items = rows(26, 1);
    items[0].case_id = 'DRAFT190';
    items[0].case_fields = { reference: 'Populated draft field' };
    items[1].case_id = '0000000000000002';
    const fullResults = viewWith(items);
    const [firstPage, lastPage] = await createTables({ count: 2, pages: [
      { page: 1, delegated: false, metadata: { totalResultsCount: 26, totalPagesCount: 2 }, view: fullResults },
      { page: 2, delegated: false, metadata: { totalResultsCount: 26, totalPagesCount: 2 }, view: fullResults }
    ] });
    expect((firstPage.nativeElement as HTMLElement).querySelectorAll('tbody > tr')).toHaveLength(25);
    const firstPageRoot = firstPage.nativeElement as HTMLElement;
    await expect.poll(() => Array.from(firstPageRoot.querySelectorAll('tbody > tr > td.search-result-column-cell > a'))
      .slice(0, 2)
      .map(link => ({ text: link.textContent.trim(), href: link.getAttribute('href') }))).toEqual([
      { text: 'DRAFT', href: '/cases/DRAFT190' },
      { text: '0000-0000-0000-0002', href: '/cases/0000000000000002' }
    ]);
    expect(summary(firstPage)).toBe('Showing 1 to 25 of 26 results');
    expect((lastPage.nativeElement as HTMLElement).querySelectorAll('tbody > tr')).toHaveLength(1);
    expect(summary(lastPage)).toBe('Showing 26 to 26 of 26 results');
  });

  it('reports the final local page for a result set without drafts', async () => {
    const fullResults = viewWith(rows(27));
    const tables = await createTables({ pages: [
      { page: 2, delegated: false, metadata: { totalResultsCount: 27, totalPagesCount: 2 }, view: fullResults }
    ] });
    const [table] = tables;
    expect((table.nativeElement as HTMLElement).querySelectorAll('tbody > tr')).toHaveLength(2);
    expect(summary(table)).toBe('Showing 26 to 27 of 27 results');
  });

  it('retains the server draft offset on a delegated partial final page', async () => {
    const tables = await createTables({ pages: [
      { page: 2, delegated: true, metadata: { totalResultsCount: 49, totalPagesCount: 2 }, view: viewWith(rows(24)) }
    ] });
    const [table] = tables;
    // This count was retained from the first delegated page, where drafts are additional to the server total.
    table.componentInstance.draftsCount = 1;
    table.injector.get(ChangeDetectorRef).detectChanges();
    expect((table.nativeElement as HTMLElement).querySelectorAll('tbody > tr')).toHaveLength(24);
    expect(summary(table)).toBe('Showing 27 to 50 of 50 results');
  });

  it('recounts drafts for a new first-page result set but keeps the offset while paging', async () => {
    const tables = await createTables({ pages: [
      { page: 1, delegated: true, metadata: { totalResultsCount: 49, totalPagesCount: 2 }, view: viewWith(rows(10, 2)) }
    ] });
    const [table] = tables;
    const component = table.componentInstance as SearchResultComponent;
    const host = table.parent.componentInstance as ResultsHost;
    expect(component.draftsCount).toBe(2);

    host.pages[0] = { page: 2, delegated: true, metadata: { totalResultsCount: 49, totalPagesCount: 2 }, view: viewWith(rows(24)) };
    table.parent.injector.get(ChangeDetectorRef).detectChanges();
    expect(component.draftsCount).toBe(2);

    host.pages[0] = { page: 1, delegated: true, metadata: { totalResultsCount: 20, totalPagesCount: 1 }, view: viewWith(rows(10)) };
    table.parent.injector.get(ChangeDetectorRef).detectChanges();
    expect(component.draftsCount).toBe(0);
  });

  it('does not display a range for an empty delegated result', async () => {
    const tables = await createTables({ pages: [
      { page: 1, delegated: true, metadata: { totalResultsCount: 0, totalPagesCount: 0 }, view: viewWith([]) }
    ] });
    const [table] = tables;
    expect(summary(table)).toBeUndefined();
    expect((table.nativeElement as HTMLElement).querySelectorAll('tbody > tr')).toHaveLength(0);
  });

  it('preserves selected case states when paging and treats an empty selection as unfiltered', async () => {
    const states: CaseState[] = [
      { id: 'Open', name: 'Open', description: '' },
      { id: 'Submitted', name: 'Submitted', description: '' }
    ];
    const metadata = { totalResultsCount: 51, totalPagesCount: 3 };
    const [filtered, unfiltered] = await createTables({ count: 2, pages: [
      { page: 1, delegated: true, metadata, caseState: states },
      { page: 1, delegated: true, metadata, caseState: [] }
    ] });
    const filteredTable = page.elementLocator(filtered.nativeElement);
    const unfilteredTable = page.elementLocator(unfiltered.nativeElement);
    const filteredPage = vi.fn();
    const unfilteredPage = vi.fn();
    filtered.componentInstance.changePage.subscribe(filteredPage);
    unfiltered.componentInstance.changePage.subscribe(unfilteredPage);

    await expect.element(filteredTable.getByRole('heading', { name: 'Your cases' })).toBeVisible();
    await filteredTable.getByLabelText('Next page', { exact: true }).click();
    expect(filteredPage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      selected: expect.objectContaining({ caseState: states, page: 2 }),
      queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': 'Open,Submitted' }
    }));
    expect(filteredPage.mock.calls[0][0].selected.caseState).toBe(states);

    await expect.element(unfilteredTable.getByRole('heading', { name: 'Search result' })).toBeVisible();
    await unfilteredTable.getByLabelText('Next page', { exact: true }).click();
    expect(unfilteredPage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      selected: expect.objectContaining({ caseState: [], page: 2 }),
      queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': null }
    }));
  });

  it('preserves legacy scalar query values and skips unusable array entries', async () => {
    const mixedStates: CaseState[] = [
      { id: 'Open', name: 'Open', description: '' },
      null,
      new CaseState(),
      { id: ' ', name: '', description: '' },
      { id: 'Submitted', name: 'Submitted', description: '' }
    ];
    mixedStates.length += 1; // Leave the final slot sparse.
    const cases: { caseState: SearchResultComponent['caseState']; expected: string | null | undefined }[] = [
      { caseState: new CaseState(), expected: undefined },
      { caseState: { id: null, name: '', description: '' }, expected: null },
      { caseState: { id: '', name: '', description: '' }, expected: '' },
      { caseState: mixedStates, expected: 'Open,Submitted' },
      { caseState: [null, new CaseState()], expected: null }
    ];
    const metadata = { totalResultsCount: 51, totalPagesCount: 3 };
    const tables = await createTables({ count: cases.length, pages: cases.map(({ caseState }) =>
      ({ page: 1, delegated: true, metadata, caseState }))
    });

    for (const [index, { caseState, expected }] of cases.entries()) {
      const table = tables[index];
      const tableView = page.elementLocator(table.nativeElement);
      const changed = vi.fn();
      table.componentInstance.changePage.subscribe(changed);

      await expect.element(tableView.getByRole('heading', { name: 'Your cases' })).toBeVisible();
      const nextPage = tableView.getByLabelText('Next page', { exact: true });
      (nextPage.element() as HTMLElement).focus();
      await userEvent.keyboard('[Enter]');
      expect(changed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        selected: expect.objectContaining({ page: 2 }),
        queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': expected }
      }));
      expect(changed.mock.calls[0][0].selected.caseState).toBe(caseState);
    }
  }, fullSuiteHeavyTestTimeoutMs);
});

describe('Search result field rendering', () => {
  it('renders structured, rich text, linked case and document values using the real field outlets', async () => {
    const text = { id: 'Text', type: 'Text' };
    const complexChild = Object.assign(new CaseField(), {
      id: 'name', label: 'Name', field_type: text, display_context: 'READONLY'
    });
    const columns = [
      { case_field_id: 'reference', case_field_type: text },
      { case_field_id: 'party', case_field_type: { id: 'Party', type: 'Complex', complex_fields: [complexChild] } },
      { case_field_id: 'items', case_field_type: { id: 'Collection', type: 'Collection', collection_field_type: text } },
      { case_field_id: 'summary', case_field_type: { id: 'RichTextArea', type: 'RichTextArea' } },
      { case_field_id: 'linked', case_field_type: { id: 'CaseLink', type: 'Complex' } },
      { case_field_id: 'attachment', case_field_type: { id: 'Document', type: 'Document' } }
    ].map((column, index) => ({ ...column, label: column.case_field_id, order: index }));
    const view = Object.assign(new SearchResultView(), { columns, results: [{
      case_id: shareable,
      case_fields: {
        party: { name: 'Example person' }, items: [{ id: 'one', value: 'Collection item' }],
        summary: '<strong>Recorded summary</strong>', linked: { CaseReference: locked },
        attachment: { document_filename: 'fixture.pdf', document_binary_url: '/documents/test/binary' }
      }
    }] });
    const [table] = await createTables({ view, total: 1 });
    const el = table.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      expect(el.querySelector('ccd-read-complex-field ccd-read-text-field')?.textContent).toContain('Example person');
      expect(el.querySelector('ccd-read-collection-field ccd-read-text-field')?.textContent).toContain('Collection item');
      expect(el.querySelector('ccd-read-rich-text-area-field strong')?.textContent).toBe('Recorded summary');
      expect(el.querySelector('ccd-read-case-link-field a')?.getAttribute('href')).toBe('/v2/case/' + locked);
    });
    await page.elementLocator(el).getByRole('button', { name: 'fixture.pdf' }).click();
    const open = vi.mocked(TestBed.inject(WindowService).openOnNewTabWithMessage);
    expect(open).toHaveBeenCalledTimes(1);
    const [url, payload, token] = open.mock.calls[0];
    expect(url).toBe('/media-viewer?mvToken=' + token);
    expect(JSON.parse(payload)).toMatchObject({ document_filename: 'fixture.pdf', document_binary_url: '/documents/test/binary' });
  });

  it('renders activity for the matching result after the host authorizes and returns batched case activity', async () => {
    const [table] = await createTables({ activityUrl: '/activity' });
    const root = table.nativeElement as HTMLElement;
    const activity = table.injector.get(ActivityService);
    const polling = table.injector.get(ActivityPollingService);
    const http = table.injector.get(HttpTestingController);
    const storage = table.injector.get(SessionStorageService);
    CurrentUserService.writeUserInfo(storage, {
      id: 'search-user', token: 'Bearer search-token', forename: 'Synthetic', surname: 'Reader',
      email: 'reader@example.invalid', active: true, roles: []
    });
    try {
      expect(root.querySelector('ccd-activity')).toBeNull();
      expect(root.querySelectorAll('thead th')).toHaveLength(1);
      activity.verifyUserIsAuthorized();
      const authorization = http.expectOne('/activity/cases/0/activity');
      expect(authorization.request.headers.get('Authorization')).toBe('Bearer search-token');
      authorization.flush([]);
      table.injector.get(ChangeDetectorRef).detectChanges();
      expect(root.querySelectorAll('thead th')).toHaveLength(2);
      expect(root.querySelectorAll('ccd-activity')).toHaveLength(2);
      polling.flushRequests();
      const request = http.expectOne('/activity/cases/' + shareable + ',' + locked + '/activity');
      expect(request.request.method).toBe('GET');
      request.flush([{ caseId: locked, viewers: [{ forename: 'Example', surname: 'Reader' }], editors: [], unknownViewers: 0, unknownEditors: 0 }]);
      for (const activityView of table.queryAll(By.css('ccd-activity'))) {
        activityView.injector.get(ChangeDetectorRef).markForCheck();
      }
      table.injector.get(ChangeDetectorRef).detectChanges();
      const rows = root.querySelectorAll('tbody > tr');
      expect(rows[0].querySelector('ccd-activity-icon')).toBeNull();
      expect(rows[1].querySelector('ccd-activity-icon img')?.getAttribute('alt')).toBe('Example Reader is viewing this case');
      http.verify();
    } finally {
      polling.stopPolling();
      CurrentUserService.resetUserDetails(storage);
      storage.removeItem('userDetails');
    }
  });

  it('keeps current pages and navigation independent between local and delegated results tables', async () => {
    const [first, second] = await createTables({ count: 2, pages: [
      { page: 1, delegated: true, metadata: { totalResultsCount: 101, totalPagesCount: 5 } },
      { page: 2, delegated: false, metadata: { totalResultsCount: 51, totalPagesCount: 3 } }
    ] });
    const firstNode = first.nativeElement as HTMLElement;
    const secondNode = second.nativeElement as HTMLElement;
    const pageLinks = 'ccd-pagination li:not(.small-screen):not(.pagination-next):not(.pagination-previous)';
    expect(firstNode.querySelectorAll(pageLinks)).toHaveLength(5);
    expect(secondNode.querySelectorAll(pageLinks)).toHaveLength(3);
    expect(firstNode.querySelector('li.current')?.textContent.trim()).toMatch(/1$/);
    expect(secondNode.querySelector('li.current')?.textContent.trim()).toMatch(/2$/);
    const pageOne = vi.fn();
    const pageTwo = vi.fn();
    first.componentInstance.changePage.subscribe(pageOne);
    second.componentInstance.changePage.subscribe(pageTwo);
    (firstNode.querySelector('.pagination-next a') as HTMLElement).click();
    first.injector.get(ChangeDetectorRef).detectChanges();
    second.injector.get(ChangeDetectorRef).detectChanges();
    expect(pageOne).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ selected: expect.objectContaining({ page: 2 }) }));
    expect(pageTwo).not.toHaveBeenCalled();
    expect(firstNode.querySelector('li.current')?.textContent.trim()).toMatch(/2$/);
    expect(secondNode.querySelectorAll(pageLinks)).toHaveLength(3);
    expect(secondNode.querySelector('li.current')?.textContent.trim()).toMatch(/2$/);
  });

  it('uses the caller HTTP interceptor and Markdown configuration inside a standalone results table', async () => {
    const options = { breaks: true };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(withInterceptors([(request, next) =>
          next(request.clone({ setHeaders: { 'X-Table-Host': 'caller' } }))
        ])), provideHttpClientTesting(),
        provideCoreMarkdown({ markedOptions: { provide: MARKED_OPTIONS, useValue: options } }),
        AuthService, HttpService, HttpErrorService, LoadingService,
        { provide: AbstractAppConfig, useValue: { getPaginationPageSize: () => 25, getActivityUrl: () => '' } },
        { provide: RpxTranslationService, useValue: {
          language$: new BehaviorSubject('en'), getTranslation$: (text: string) => of(text),
          getTranslationWithReplacements$: (text: string) => of(text)
        } }
      ]
    });
    const fixture = TestBed.createComponent(StandaloneResultsHost);
    const view = fixture.componentInstance.view;
    view.columns.push({ case_field_id: 'label', case_field_type: { type: 'Label', id: 'Label' }, label: '**Example**', order: 2 });
    fixture.detectChanges();
    const table = fixture.debugElement.query(By.directive(SearchResultComponent));
    expect({
      callerHttp: table.injector.get(HttpClient) === TestBed.inject(HttpClient),
      callerMarkdown: table.injector.get(MarkdownService) === TestBed.inject(MarkdownService)
    }).toEqual({ callerHttp: true, callerMarkdown: true });
    const response = firstValueFrom(table.injector.get(HttpClient).get('/fixture/identity'));
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne('/fixture/identity');
    expect(request.request.headers.get('X-Table-Host')).toBe('caller');
    request.flush({ ok: true });
    expect(await response).toEqual({ ok: true });
    http.verify();
    await fixture.whenStable();
    await vi.waitFor(() => expect(table.nativeElement.querySelector('ccd-markdown markdown')).toBeTruthy());
    const markdown = table.query(By.css('ccd-markdown markdown'));
    expect(markdown.injector.get(MarkdownService)).toBe(TestBed.inject(MarkdownService));
    expect(markdown.injector.get(MARKED_OPTIONS)).toBe(options);
    expect(markdown.nativeElement.querySelector('strong')?.textContent).toBe('Example');
  });

  it('provides the translatable page label and emits the selected filters on pagination', async () => {
    const [table] = await createTables({ total: 51 });
    const element = table.nativeElement as HTMLElement;
    expect(element.querySelector('.pagination-next .show-for-sr')?.textContent.trim()).toBe('page');
    const changed = vi.fn();
    table.componentInstance.changePage.subscribe(changed);
    (element.querySelector('.pagination-next a') as HTMLElement).click();
    expect(changed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      selected: expect.objectContaining({ page: 2 }),
      queryParams: { jurisdiction: 'TEST', 'case-type': 'Sample', 'case-state': null }
    }));
  });
});


describe('Search results beside the full-editor writer', () => {
  it('keeps both table resolvers local while a sibling editor writes through the original palette', async () => {
    const [first, second] = await createTables({ count: 2, withEditor: true });
    try {
      expect(connectFixtureViewer(TestBed.inject(Store))).toHaveLength(0);
      const parent = first.injector.get(ResultsHost);
      const writer = parent.writer.createComponent(FieldWriteComponent);
      const form = new FormGroup({});
      writer.setInput('formGroup', form);
      writer.setInput('caseField', Object.assign(new CaseField(), {
        id: 'example', label: '', value: 'Initial value', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }
      }));
      writer.changeDetectorRef.detectChanges();
      expect(first.injector.get(READ_FIELD_RESOLVER)).not.toBe(second.injector.get(READ_FIELD_RESOLVER));
      expect(writer.injector.get(READ_FIELD_RESOLVER, null)).toBeNull();
      expect(writer.injector.get(PALETTE_REGISTRY)).toBe(PaletteService);
      expect(writer.injector.get(WindowService)).toBe(first.injector.get(WindowService));
      const input = writer.location.nativeElement.querySelector('ccd-write-text-field input') as HTMLInputElement;
      expect(input.value).toBe('Initial value');
      await userEvent.fill(input, 'Updated');
      expect(form.get('example').value).toBe('Updated');
    } finally {
      try { TestBed.resetTestingModule(); } finally { vi.unstubAllGlobals(); }
    }
  });
});
