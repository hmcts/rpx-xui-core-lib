import {
  READ_FIELD_RESOLVER,
  PlaceholderService,
  CaseState,
  Jurisdiction,
  SortOrder,
  CaseType
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe } from '@hmcts/rpx-xui-core-lib/i18n';
import { SearchResultReadResolver } from '../../../../search-result-read-resolver';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Optional, Output, SimpleChanges, VERSION } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { AbstractAppConfig, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DisplayMode, ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { DRAFT_PREFIX } from '@hmcts/rpx-xui-core-lib/case/models';
import {
  PaginationMetadata,
  SearchResultView,
  SearchResultViewColumn,
  SearchResultViewItem,
  SearchResultViewItemComparator,
  SortParameters,
  SearchResultViewItemComparatorFactory
} from '@hmcts/rpx-xui-core-lib/case/search-data';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

@Component({
  selector: 'ccd-search-result',
  providers: [RpxTranslatePipe, { provide: READ_FIELD_RESOLVER, useClass: SearchResultReadResolver }],
  templateUrl: './search-result.component.html',
  styleUrls: ['./search-result.component.scss'],
  standalone: false
})
export class SearchResultComponent implements OnChanges, OnInit, OnDestroy {
  private destroyed = false;

  private static nextTableId = 0;
  public readonly tableId = `ccd-search-result-${++SearchResultComponent.nextTableId}`;

  public get headingId(): string {
    return `${this.tableId}-heading`;
  }

  public static readonly PARAM_JURISDICTION = 'jurisdiction';
  public static readonly PARAM_CASE_TYPE = 'case-type';
  public static readonly PARAM_CASE_STATE = 'case-state';

  private readonly PAGINATION_MAX_ITEM_RESULT = 10000;

  public ICON = DisplayMode.ICON;

  @Input()
  public caseLinkUrlTemplate: string;

  @Input()
  public jurisdiction: Jurisdiction;

  @Input()
  public caseType: CaseType;

  @Input()
  public caseState: CaseState | CaseState[];

  @Input()
  public caseFilterFG: FormGroup;

  @Input()
  public resultView: SearchResultView;

  @Input()
  public page: number;

  @Input()
  public paginationMetadata: PaginationMetadata;

  @Input()
  public metadataFields: string[];

  @Input()
  public selectionEnabled = false;

  @Input()
  public showOnlySelected = false;

  @Input()
  public preSelectedCases: SearchResultViewItem[] = [];

  @Input()
  public consumerSortingEnabled = false;

  @Output()
  public selection = new EventEmitter<SearchResultViewItem[]>();

  @Output()
  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public changePage: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public clickCase: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public sortHandler: EventEmitter<any> = new EventEmitter();

  public paginationLimitEnforced = false;

  public paginationPageSize: number;

  public hideRows: boolean;

  public selected: {
    init?: boolean,
    jurisdiction?: Jurisdiction,
    caseType?: CaseType,
    caseState?: CaseState | CaseState[],
    formGroup?: FormGroup,
    metadataFields?: string[],
    page?: number
  } = {};

  public sortParameters: SortParameters;
  public searchResultViewItemComparatorFactory: SearchResultViewItemComparatorFactory;
  public draftsCount: number;

  private currentConsumerSort: { column: string, order: SortOrder, type: string } = { column: null, order: null, type: null };
  @Input()
  public set consumerSortParameters(value: { column: string, order: SortOrder, type: string }) {
    this.currentConsumerSort = value;
    this.changeDetector?.markForCheck();
  }
  public get consumerSortParameters(): { column: string, order: SortOrder, type: string } {
    return this.currentConsumerSort;
  }
  private localSortColumnId: string | null = null;

  public selectedCases: SearchResultViewItem[] = [];

  constructor(
    searchResultViewItemComparatorFactory: SearchResultViewItemComparatorFactory,
    appConfig: AbstractAppConfig,
    private readonly activityService: ActivityService,
    private readonly caseReferencePipe: CaseReferencePipe,
    private readonly placeholderService: PlaceholderService,
    private readonly browserService: BrowserService,
    private readonly sessionStorageService: SessionStorageService,
    @Optional() private readonly changeDetector?: ChangeDetectorRef
  ) {
    this.searchResultViewItemComparatorFactory = searchResultViewItemComparatorFactory;
    this.paginationPageSize = appConfig.getPaginationPageSize();
    this.hideRows = false;
  }

  public ngOnInit(): void {
    if (this.preSelectedCases) {
      for (const preSelectedCase of this.preSelectedCases) {
        if (this.selectedCases && !this.selectedCases.some(aCase => aCase.case_id === preSelectedCase.case_id)) {
          this.selectedCases.push(preSelectedCase);
        }
      }
    }
    this.sessionStorageService.removeItem('eventUrl');
    const initialSelection = [...this.selectedCases];
    if (Number.parseInt(VERSION.major, 10) < 22) {
      this.selection.emit(initialSelection);
    } else {
      // Angular 22 binds this output after the first child initialization pass.
      queueMicrotask(() => {
        if (!this.destroyed) this.selection.emit([...this.selectedCases]);
      });
    }
  }

  public ngOnDestroy(): void {
    this.destroyed = true;
  }

  public ngOnChanges(changes: SimpleChanges): void {

    if (changes['resultView']) {
      this.hideRows = false;

      this.sortParameters = undefined;
      this.localSortColumnId = null;
      // Clone `resultView` to prevent sorting the external variable
      this.resultView = {
        columns: this.resultView.columns.slice(0),
        results: this.resultView.results.slice(0),
        hasDrafts: this.resultView.hasDrafts
      };

      this.resultView.columns = this.resultView.columns.sort((a: SearchResultViewColumn, b: SearchResultViewColumn) => {
        return a.order - b.order;
      });

      this.hydrateResultView();
      const currentPage = changes['page']?.currentValue ?? this.selected?.page ?? 1;
      if (currentPage === 1 || this.draftsCount === undefined) {
        this.draftsCount = this.numberOfDrafts();
      }
    }
    if (changes['page']) {
      this.selected.page = (changes['page']).currentValue;
    }
  }

  public get resultTotal(): number {
    const total = this.paginationMetadata.totalResultsCount;
    const maximumResultReached = total >= this.PAGINATION_MAX_ITEM_RESULT;
    this.paginationLimitEnforced = maximumResultReached;

    return maximumResultReached ? this.PAGINATION_MAX_ITEM_RESULT : total;
  }

  public clearSelection(): void {
    this.selectedCases = [];
    this.selection.emit(this.selectedCases);
  }

  public canBeShared(caseView: SearchResultViewItem): boolean {
    const supplementaryData = caseView.supplementary_data;
    return !!supplementaryData && Object.hasOwn(supplementaryData, 'orgs_assigned_users');
  }

  public canAnyBeShared(): boolean {
    for (let i = 0, l = this.resultView.results.length; i < l; i++) {
      if (this.canBeShared(this.resultView.results[i])) {
        return true;
      }
    }
    return false;
  }

  public selectAll(): void {
    if (this.allOnPageSelected()) {
      // all cases already selected, so unselect all on this page
      this.resultView.results.forEach(c => {
        this.selectedCases.forEach((s, i) => {
          if (c.case_id === s.case_id) {
            this.selectedCases.splice(i, 1);
          }
        });
      });
    } else {
      this.resultView.results.forEach(c => {
        if (!this.isSelected(c) && this.canBeShared(c)) {
          this.selectedCases.push(c);
        }
      });
    }
    this.selection.emit(this.selectedCases);
  }

  public changeSelection(c: SearchResultViewItem): void {
    if (this.isSelected(c)) {
      this.selectedCases.forEach((s, i) => {
        if (c.case_id === s.case_id) {
          this.selectedCases.splice(i, 1);
        }
      });
    } else {
      if (this.canBeShared(c)) {
        this.selectedCases.push(c);
      }
    }
    this.selection.emit(this.selectedCases);
  }

  public isSelected(c: SearchResultViewItem): boolean {
    for (let i = 0, l = this.selectedCases.length; i < l; i++) {
      if (c.case_id === this.selectedCases[i].case_id) {
        return true;
      }
    }
    return false;
  }

  public allOnPageSelected(): boolean {
    let canBeSharedCount = 0;
    for (let i = 0, l = this.resultView.results.length; i < l; i++) {
      const r = this.resultView.results[i];
      if (this.canBeShared(r)) {
        canBeSharedCount++;
      }
      if (!this.isSelected(r) && this.canBeShared(r)) {
        return false;
      }
    }
    if (canBeSharedCount === 0) {
      return false;
    }
    return true;
  }

  /**
   * Hydrates result view with case field definitions.
   */
  // A longer term resolution is to move this piece of logic to the backend
  public hydrateResultView(): void {
    this.resultView.results.forEach(result => {
      const caseFields: CaseField[] = [];

      Object.keys(result.case_fields).forEach(fieldId => {

        const field = (result.case_fields as Record<string, unknown>)[fieldId];

        caseFields.push(Object.assign(new CaseField(), {
          id: fieldId,
          label: null,
          field_type: {},
          value: field,
          display_context: null,
        }));
      });

      result.hydrated_case_fields = caseFields;
      result.columns = {};

      this.resultView.columns.forEach(col => {
        (result.columns as Record<string, CaseField>)[col.case_field_id] = this.buildCaseField(col, result);
      });
    });

  }

  public goToPage(page: number): void {
    this.hideRows = true;
    this.selected.init = false;
    this.selected.jurisdiction = this.jurisdiction;
    this.selected.caseType = this.caseType;
    this.selected.caseState = this.caseState;
    this.selected.formGroup = this.caseFilterFG;
    this.selected.metadataFields = this.metadataFields;
    this.selected.page = page;
    // Apply filters
    const queryParams: Record<string, string> = {};
    queryParams[SearchResultComponent.PARAM_JURISDICTION] = this.selected.jurisdiction ? this.selected.jurisdiction.id : null;
    queryParams[SearchResultComponent.PARAM_CASE_TYPE] = this.selected.caseType ? this.selected.caseType.id : null;
    queryParams[SearchResultComponent.PARAM_CASE_STATE] = this.getCaseStateQueryParam(this.selected.caseState);
    this.changePage.emit({
      selected: this.selected,
      queryParams
    });

    const topContainer = document.getElementById('top');
    if (topContainer) {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      topContainer.focus();
    }
  }

  public hasSelectedCaseState(): boolean {
    return Array.isArray(this.caseState) ? this.caseState.length > 0 : !!this.caseState;
  }

  private getCaseStateQueryParam(caseState: CaseState | CaseState[]): string {
    if (!Array.isArray(caseState)) {
      return caseState ? caseState.id : null;
    }

    const stateIds = caseState.map(state => state?.id).filter(id => typeof id === 'string' && id.trim().length > 0);
    return stateIds.length > 0 ? stateIds.join(',') : null;
  }

  public buildCaseField(col: SearchResultViewColumn, result: SearchResultViewItem): CaseField {
    return Object.assign(new CaseField(), {
      id: col.case_field_id,
      label: col.label,
      field_type: col.case_field_type,
      value: (result.case_fields as Record<string, unknown>)[col.case_field_id],
      display_context_parameter: col.display_context_parameter,
      display_context: col.display_context,
    });
  }

  public columnFor(result: SearchResultViewItem, fieldId: string): CaseField {
    return (result.columns as Record<string, CaseField>)[fieldId];
  }

  public getColumnsWithPrefix(col: CaseField, result: SearchResultViewItem): CaseField {
    col.value = this.draftPrefixOrGet(col, result);
    col.value = this.placeholderService.resolvePlaceholders(result.case_fields, col.value);
    return col;
  }

  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public hasResults(): any {
    return this.resultView.results.length && this.paginationMetadata.totalPagesCount;
  }

  public hasDrafts(): boolean {
    return this.resultView.hasDrafts();
  }

  public comparator(column: SearchResultViewColumn): SearchResultViewItemComparator {
    return this.searchResultViewItemComparatorFactory.createSearchResultViewItemComparator(column);
  }

  public sort(column: SearchResultViewColumn) {
    if (this.consumerSortingEnabled) {
      if (column.case_field_id !== this.consumerSortParameters.column) {
        this.consumerSortParameters.order = SortOrder.DESCENDING;
      } else {
        this.consumerSortParameters.order = this.consumerSortParameters.order === SortOrder.DESCENDING ?
          SortOrder.ASCENDING :
          SortOrder.DESCENDING;
      }
      this.consumerSortParameters.column = column.case_field_id;
      this.consumerSortParameters.type = column.case_field_type.type;
      this.sortHandler.emit(this.consumerSortParameters);
    } else {
      if (this.comparator(column) === undefined) {
        return;
      }
      const sameColumn = this.localSortColumnId === column.case_field_id;
      const nextOrder = sameColumn && this.sortParameters?.sortOrder === SortOrder.DESCENDING
        ? SortOrder.ASCENDING
        : SortOrder.DESCENDING;
      this.localSortColumnId = column.case_field_id;
      this.sortParameters = new SortParameters(this.comparator(column), nextOrder);
    }
  }

  public sortWidget(column: SearchResultViewColumn) {
    let condition = false;
    if (this.consumerSortingEnabled) {
      const isColumn = column.case_field_id === this.consumerSortParameters.column;
      const isAscending = this.consumerSortParameters.order === SortOrder.ASCENDING;
      condition = !isColumn || (isColumn && isAscending);
    } else {
      condition = this.isSortAscending(column);
    }

    return condition ? '&#9660;' : '&#9650;';
  }

  public activityEnabled(): boolean {
    return this.activityService.isEnabled;
  }

  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public hyphenateIfCaseReferenceOrGet(col: { id?: string; case_field_id?: string }, result: SearchResultViewItem): any {
    const fields = result.case_fields as Record<string, string>;
    if (col.case_field_id === '[CASE_REFERENCE]') {
      return this.caseReferencePipe.transform(fields[col.case_field_id]);
    } else {
      if (col.id) {
        if (col.id === '[CASE_REFERENCE]') {
          return this.caseReferencePipe.transform(fields[col.id]);
        } else {
          return fields[col.id];
        }
      } else {
        return fields[col.case_field_id];
      }
    }
  }

  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public draftPrefixOrGet(col: { id?: string; case_field_id?: string }, result: SearchResultViewItem): any {
    return result.case_id.startsWith(DRAFT_PREFIX) ? DRAFT_PREFIX : this.hyphenateIfCaseReferenceOrGet(col, result);
  }

  public isSortAscending(column: SearchResultViewColumn): boolean {
    // simple way to determine if the column param is sorted and if its asc/desc
    if (this.consumerSortingEnabled && this.consumerSortParameters.column === column.case_field_id) {
      return this.consumerSortParameters.order === SortOrder.ASCENDING;
    }
    if (!this.consumerSortingEnabled && this.localSortColumnId === column.case_field_id && this.sortParameters) {
      return this.sortParameters.sortOrder === SortOrder.ASCENDING;
    }
    return null;
  }

  public getFirstResult(): number {
    const currentPage = (this.selected.page ? this.selected.page : 1);
    const firstResult = ((currentPage - 1) * this.paginationPageSize) + 1;
    return this.isLocallyPaginated() ? firstResult : firstResult + this.getDraftsCountIfNotPageOne(currentPage);
  }

  public getLastResult(): number {
    const currentPage = (this.selected.page ? this.selected.page : 1);
    const pageOffset = (currentPage - 1) * this.paginationPageSize;
    if (this.isLocallyPaginated()) {
      return Math.min(pageOffset + this.paginationPageSize, this.resultView.results.length);
    }
    return pageOffset + this.resultView.results.length + this.getDraftsCountIfNotPageOne(currentPage);
  }

  public getTotalResults(): number {
    const total = this.isLocallyPaginated() ? this.resultView.results.length : this.paginationMetadata.totalResultsCount + this.draftsCount;

    return total >= this.PAGINATION_MAX_ITEM_RESULT ? this.PAGINATION_MAX_ITEM_RESULT : total;
  }

  public prepareCaseLinkUrl(caseId: string): string {
    let url = this.caseLinkUrlTemplate;
    url = url.replace('jurisdiction_id', this.jurisdiction.id);
    url = url.replace('caseType_id', this.caseType.id);
    url = url.replace('case_id', caseId);

    return url;
  }

  private getDraftsCountIfNotPageOne(currentPage: number): number {
    return currentPage > 1 ? this.draftsCount : 0;
  }

  private isLocallyPaginated(): boolean {
    return !this.resultTotal || this.resultTotal === this.resultView.results.length;
  }

  private numberOfDrafts(): number {
    return this.resultView.results.filter(_ => _.case_id.startsWith(DRAFT_PREFIX)).length;
  }

  public goToCase(caseId: string) {
    this.clickCase.emit({
      caseId
    });
  }

  public onKeyUp($event: KeyboardEvent, c: SearchResultViewItem): void {
    if ($event.key === ' ' || $event.key === 'Spacebar') {
      if (this.browserService.isFirefox() || this.browserService.isSafari() || this.browserService.isIEOrEdge()) {
        this.changeSelection(c);
      }
    }
  }

  noop(): void {}
}
