import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Directive, ViewChild, inject } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import type { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import {
  PaginationMetadata, SearchResultComponent, SearchResultModule, SearchResultViewItem
} from '@hmcts/rpx-xui-core-lib/case/search-results';
import { of } from 'rxjs';
import { draft, excluded, results, shareable } from './results-data';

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
    <output data-testid="consumer-sort">{{ ccdSearchResult?.consumerSortParameters | json }}</output>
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
  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('ccdSearchResult') ccdSearchResult!: SearchResultComponent;

  readonly isCaseShareVisible$ = of(true);
  readonly selectedCases = [{ ...shareable }];
  selection: string[] = [];
  override elasticSearchFlag = true;

  retrieveSelections(cases: SearchResultViewItem[]): void {
    this.selection = cases.map(item => item.case_id);
    this.changeDetector.markForCheck();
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
