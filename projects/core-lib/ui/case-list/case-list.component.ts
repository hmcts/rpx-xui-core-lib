import { formatDate } from '@angular/common';
import { Component, EventEmitter, Input, Optional, Output } from '@angular/core';
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';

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

  // Retain the Toolkit constructor contract for callers that still instantiate
  // this component directly; the value is no longer needed by the component.
  public constructor(@Optional() _legacyBrowserService?: BrowserService) {
    void _legacyBrowserService;
  }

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

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public isSelected(aCase: any): boolean {
    return Boolean(this.selectedCases?.some(selectedCase => this.isSameCase(aCase, selectedCase)));
  }

  public allOnPageSelected(): boolean {
    return this.cases.length > 0 && !this.cases.some(aCase => !this.isSelected(aCase));
  }

  public selectAllId(): string {
    return this.idValue ? `select-all-${this.idValue}` : 'select-all';
  }

  public caseCheckboxId(aCase: object, index: number): string {
    const caseRecord = aCase as Record<string, unknown>;
    const caseId = caseRecord[this.tableConfig?.idField] || index;
    return this.idValue ? `select-${this.idValue}-${caseId}` : `select-${caseId}`;
  }

  private isSameCase(first: Record<string, unknown>, second: Record<string, unknown>): boolean {
    const idField = this.tableConfig?.idField;
    const firstId = (idField && first?.[idField]) ?? first?.case_id;
    const secondId = (idField && second?.[idField]) ?? second?.case_id;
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
