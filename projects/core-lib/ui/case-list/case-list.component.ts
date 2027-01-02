import { formatDate } from '@angular/common';
import { Component, EventEmitter, Input, Optional, Output } from '@angular/core';
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';

const LEGACY_CHECKBOX_SCOPE = /^[a-z0-9_]+(?:-[a-z0-9_]+)*$/i;

export class DateTimeFormatUtils {
  public static formatDateAtTime(date: Date, is24Hour: boolean): string {
    return `${formatDate(date, 'dd MMM yyyy', 'en-GB')} at ${DateTimeFormatUtils.formatTime(date, is24Hour)}`;
  }

  public static formatTime(date: Date, is24Hour: boolean): string {
    return is24Hour ? formatDate(date, 'HH:mm', 'en-GB') : formatDate(date, 'h:mm a', 'en-GB').toLowerCase();
  }
}

@Component({
  selector: 'ccd-case-list',
  templateUrl: './case-list.component.html',
  styleUrls: ['./case-list.component.scss'],
  standalone: false
})
export class CaseListComponent {
  private static nextPaginationId = 0;
  public readonly paginationId = `case-list-pagination-${++CaseListComponent.nextPaginationId}`;

  // Keep the Toolkit's optional constructor shape for direct callers while
  // using its browser-specific checkbox fallback when the service is supplied.
  public constructor(@Optional() private readonly browserService?: BrowserService) { }

  @Input() public classes = '';

  @Input() public caption: string;
  @Input() public firstCellIsHeader = false;

  private caseRows: object[] = [];

  @Input()
  public set cases(value: object[]) {
    this.caseRows = value ?? [];
  }

  public get cases(): object[] {
    return this.caseRows;
  }

  @Input() public tableConfig: TableConfig = {
    idField: 'id',
    columnConfigs: [
      { header: 'Date', key: 'date', type: 'text' },
      { header: 'Amount', key: 'amount' }
    ]
  };

  @Input() public selectionEnabled = false;

  /** Optional stable namespace for checkbox IDs when a page renders several case lists. */
  @Input() public idValue = '';

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  @Output() public selection = new EventEmitter<any[]>();

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  @Input() public selectedCases: any[] = [];

  @Input() public currentPageNo: number;

  @Input() public totalResultsCount?: number;

  @Input() public pageSize?: number;

  @Output() public pageChange = new EventEmitter();

  public formatDate(date: Date): string {
    return date ? formatDate(date, 'dd MMM yyyy', 'en-GB') : '-';
  }

  public formatDateAtTime(date: Date): string {
    return date ? DateTimeFormatUtils.formatDateAtTime(date, false) : '-';
  }

  // Preserve the Toolkit public signature until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
  public canBeShared(_c: any): boolean {
    return true;
  }

  public canAnyBeShared(): boolean {
    return this.cases.some(c => this.canBeShared(c));
  }

  public selectAll(): void {
    if (this.allOnPageSelected()) {
      // All cases already selected, so unselect all on this page
      this.selectedCases = [];
    } else {
      this.cases.forEach(aCase => {
        if (!this.isSelected(aCase) && this.canBeShared(aCase)) {
          this.selectedCases = [... this.selectedCases, aCase];
        }
      });
    }
    this.selection.emit(this.selectedCases);
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public changeSelection(aCase: any): void {
    if (this.isSelected(aCase)) {
      const index = this.selectedCases.findIndex(aSelectedCase => this.isSameCase(aCase, aSelectedCase));
      if (index >= 0) this.selectedCases = this.selectedCases.slice(0, index).concat(this.selectedCases.slice(index + 1));
    } else {
      if (this.canBeShared(aCase)) {
        this.selectedCases = [...this.selectedCases, aCase];
      }
    }
    this.selection.emit(this.selectedCases);
  }

  // Match Toolkit's browser-specific fallback for the legacy "Space" key name.
  // Modern Space events remain handled by the checkbox's native change event.
  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onKeyUp(event: KeyboardEvent, aCase: any): void {
    if (event.key === 'Space' && (this.browserService?.isFirefox() || this.browserService?.isSafari() || this.browserService?.isIEOrEdge())) {
      this.changeSelection(aCase);
    }
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public isSelected(aCase: any): boolean {
    return Boolean(this.selectedCases?.some(selectedCase => this.isSameCase(aCase, selectedCase)));
  }

  public allOnPageSelected(): boolean {
    return this.cases.length > 0 && !this.cases.some(aCase => !this.isSelected(aCase));
  }

  public selectAllId(): string {
    if (!this.idValue) return 'select-all';
    return LEGACY_CHECKBOX_SCOPE.test(this.idValue)
      ? `select-all-${this.idValue}`
      : `case-list-select-all-${encodeURIComponent(JSON.stringify(this.idValue))}`;
  }

  public caseCheckboxId(aCase: object, index: number): string {
    const caseId = this.configuredCaseId(aCase);
    if (caseId === '' || (typeof caseId !== 'string' && (typeof caseId !== 'number' || !Number.isFinite(caseId)))) {
      return `case-row-index-${encodeURIComponent(JSON.stringify([this.idValue, index + 1]))}`;
    }
    const reference = String(caseId);
    const legacyId = this.idValue ? `select-${this.idValue}-${reference}` : `select-${reference}`;
    const legacyScope = !this.idValue || LEGACY_CHECKBOX_SCOPE.test(this.idValue);
    const digitReference = /^\d+$/.test(reference);
    // Only keep legacy selectors whose scope and ID can be distinguished without an escape.
    // A numeric ID after a scope ending in "case" can alias an existing "case-N" selector.
    const legacyReference = digitReference
      ? !/(^|-)case$/i.test(this.idValue)
      : typeof caseId === 'string' && /^(?:[a-z_][a-z0-9_]*|case-\d+)$/i.test(reference);
    if (legacyScope && legacyReference && reference !== 'all' && !legacyId.startsWith('select-all-')
      && (typeof caseId !== 'string' || !digitReference || !this.hasNumericAlias(caseId))) {
      return legacyId;
    }
    return `case-row-id-${encodeURIComponent(JSON.stringify([this.idValue, typeof caseId, reference]))}`;
  }

  public caseCheckboxReference(aCase: object, index: number): string {
    return String(this.configuredCaseId(aCase) ?? '') || String(index + 1);
  }

  private configuredCaseId(aCase: object): unknown {
    const idField = this.tableConfig?.idField;
    return idField ? (aCase as Record<string, unknown>)[idField] : undefined;
  }

  private hasNumericAlias(reference: string): boolean {
    const numericId = Number(reference);
    return String(numericId) === reference && this.cases.some(row => this.configuredCaseId(row) === numericId);
  }

  private isSameCase(first: Record<string, unknown>, second: Record<string, unknown>): boolean {
    const idField = this.tableConfig?.idField;
    const firstCaseId = first?.case_id;
    const secondCaseId = second?.case_id;
    if (firstCaseId !== undefined || secondCaseId !== undefined) {
      return firstCaseId === secondCaseId;
    }

    const firstId = idField ? first?.[idField] : undefined;
    const secondId = idField ? second?.[idField] : undefined;
    return firstId !== undefined && firstId !== null ? firstId === secondId : first === second;
  }

  public goToPage(pageNumber: number) {
    this.currentPageNo = pageNumber;
    this.pageChange.emit(pageNumber);
  }
}

export class TableColumnConfig {
  public header: string;
  public key: string;
  public type?: string;
  constructor() {
    this.header = '';
    this.key = '';
    this.type = 'text';
  }
}

export class TableConfig {
  // Specifies which field of an item uniquely identifies it among others of the same type
  public idField: string;

  public columnConfigs: TableColumnConfig[];

  constructor() {
    this.idField = '';
    this.columnConfigs = [];
  }
}
