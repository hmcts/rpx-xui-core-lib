import { CommonModule } from '@angular/common';
import { Component, Directive, ViewChild } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import type { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import {
  PaginationMetadata, SearchResultComponent, SearchResultModule, SearchResultView,
  SearchResultViewColumn, SearchResultViewItem
} from '@hmcts/rpx-xui-core-lib/case/search-results';
import { of } from 'rxjs';

const shareable: SearchResultViewItem = {
  case_id: '1111222233334444',
  case_fields: { party: 'Zulu party', date: '2026-01-03', summary: '<p><strong>Safe emphasis</strong></p>' },
  supplementary_data: { orgs_assigned_users: [] }
};

const excluded: SearchResultViewItem = {
  case_id: '5555666677778888',
  case_fields: { party: 'Alpha party', date: '2026-01-04' }
};

const draft: SearchResultViewItem = {
  case_id: 'DRAFT123',
  case_fields: { party: 'Draft party' }
};

const columns: SearchResultViewColumn[] = [
  { case_field_id: '[CASE_REFERENCE]', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 },
  { case_field_id: 'party', case_field_type: { id: 'Text', type: 'Text' }, label: 'Party', order: 2 },
  { case_field_id: 'date', case_field_type: { id: 'Date', type: 'Date' }, label: 'Date', order: 3 },
  { case_field_id: 'summary', case_field_type: { id: 'RichTextArea', type: 'RichTextArea' }, label: 'Summary', order: 4 }
];

function results(rows: SearchResultViewItem[]): SearchResultView {
  return Object.assign(new SearchResultView(), {
    columns,
    results: rows.map(row => ({ ...row, case_fields: { ...row.case_fields } }))
  });
}

interface ChangePage {
  selected: SearchResultComponent['selected'];
  queryParams: Record<string, string | null>;
}

interface ConsumerSort {
  column: string;
  order: SortOrder;
  type: string;
}

@Directive()
export abstract class ResultsPage {
  readonly jurisdiction: SearchResultComponent['jurisdiction'] = {
    id: 'TEST', name: 'Test jurisdiction', description: '', caseTypes: []
  };

  readonly caseType: SearchResultComponent['caseType'] = {
    id: 'Sample', name: 'Sample case type', description: '', jurisdiction: this.jurisdiction,
    events: [], states: [], case_fields: []
  };

  readonly caseState: SearchResultComponent['caseState'] = {
    id: 'Open', name: 'Open', description: ''
  };

  readonly fg = new FormGroup({ party: new FormControl('Searched person', { nonNullable: true }) });
  readonly metadataFields = ['[CASE_REFERENCE]'];
  readonly resultViewIsReady = true;
  resultView = results([shareable, excluded, draft]);
  paginationMetadata: PaginationMetadata = { totalResultsCount: 49, totalPagesCount: 2 };
  page = 1;
  elasticSearchFlag = false;
  pageChange = '';
  sortEvents: ConsumerSort[] = [];

  applyChangePage(event: ChangePage): void {
    const { init, page, formGroup, metadataFields } = event.selected;
    this.pageChange = JSON.stringify({ init, page, form: formGroup?.value, metadataFields, queryParams: event.queryParams });
    this.page = page ?? 1;
    this.resultView = results([excluded]);
  }

  sort(event: ConsumerSort): void {
    this.sortEvents = [...this.sortEvents, { ...event }];
  }

  emptyResults(): void {
    this.page = 1;
    this.paginationMetadata = { totalResultsCount: 0, totalPagesCount: 0 };
    this.resultView = results([]);
  }
}

@Component({
  imports: [CommonModule, SearchResultModule],
  template: `
    <h1 id="top" tabindex="-1">Case list fixture</h1>
    <button type="button" (click)="resetSort()">Reset list sort</button>
    <output data-testid="selected-cases">{{ selection | json }}</output>
    <output data-testid="page-change">{{ pageChange }}</output>
    <output data-testid="sort-events">{{ sortEvents | json }}</output>
    <ccd-search-result
          #ccdSearchResult
          *ngIf="resultViewIsReady"
          [selectionEnabled]="isCaseShareVisible$ | async"
          [jurisdiction]="jurisdiction"
          [caseType]="caseType"
          [caseState]="caseState"
          [caseFilterFG]="fg"
          [resultView]="resultView"
          [paginationMetadata]="paginationMetadata"
          [page]="page"
          [metadataFields]="metadataFields"
          [preSelectedCases]="selectedCases"
          (changePage)="applyChangePage($event)"
          (selection)="retrieveSelections($event)"
          caseLinkUrlTemplate="case-details/jurisdiction_id/caseType_id/case_id"
          [consumerSortingEnabled]="elasticSearchFlag"
          (sortHandler)="sort($event)"
        >
        </ccd-search-result>
  `
})
export class CaseListPage extends ResultsPage {
  @ViewChild('ccdSearchResult') ccdSearchResult!: SearchResultComponent;

  readonly isCaseShareVisible$ = of(true);
  readonly selectedCases = [{ ...shareable }];
  selection: string[] = [];
  override elasticSearchFlag = true;

  retrieveSelections(cases: SearchResultViewItem[]): void {
    this.selection = cases.map(item => item.case_id);
  }

  resetSort(): void {
    this.ccdSearchResult.consumerSortParameters = { column: null, order: null, type: null };
  }
}

@Component({
  imports: [CommonModule, SearchResultModule],
  template: `
    <h1>Case search fixture</h1>
    <button type="button" (click)="emptyResults()">Show empty results</button>
    <output data-testid="page-change">{{ pageChange }}</output>
    <output data-testid="sort-events">{{ sortEvents | json }}</output>
    <ccd-search-result
        *ngIf="resultViewIsReady"
        [jurisdiction]="jurisdiction"
        [caseType]="caseType"
        [caseState]="caseState"
        [caseFilterFG]="fg"
        [resultView]="resultView"
        [paginationMetadata]="paginationMetadata"
        [page]="page"
        [metadataFields]="metadataFields"
        (changePage)="applyChangePage($event)"
        caseLinkUrlTemplate="../case-details/jurisdiction_id/caseType_id/case_id"
        [consumerSortingEnabled]="elasticSearchFlag"
        (sortHandler)="sort($event)"
      >
      </ccd-search-result>
  `
})
export class CaseSearchPage extends ResultsPage {}
