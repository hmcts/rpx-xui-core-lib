import { CommonModule } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, importProvidersFrom, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { SearchResultModule, SearchResultViewItem } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { AbstractAppConfig, AuthService, FieldType, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { draft, excluded, results, shareable } from '../../tests/package/search-results/results-data';

const localRows = [
  shareable,
  excluded,
  draft,
  ...Array.from({ length: 23 }, (_, index) => ({
    case_id: `LOCAL${String(index + 1).padStart(4, '0')}`,
    case_fields: { party: `Synthetic party ${String(index + 1).padStart(2, '0')}`, date: '2026-02-01' },
    supplementary_data: { orgs_assigned_users: [] }
  }))
];

function serverPage(page: number): SearchResultViewItem[] {
  const firstId = page === 1 ? 1 : 26;
  const rowsOnPage = page === 1 ? 25 : 24;
  return Array.from({ length: rowsOnPage }, (_, index) => {
    const number = firstId + index;
    return {
      case_id: `SERVER${String(number).padStart(4, '0')}`,
      case_fields: { party: `Server party ${String(number).padStart(2, '0')}`, date: '2026-03-01' },
      supplementary_data: { orgs_assigned_users: [] }
    };
  });
}

@Component({ template: '<h1>Opened synthetic case</h1>' })
class CaseDetailsPreview {}

@Component({
  selector: 'core-test-host',
  imports: [CommonModule, SearchResultModule],
  template: `
    <main>
      <h1 id="top" tabindex="-1">Search results gallery</h1>
      <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
      <nav aria-label="Search results examples">
        <a href="/search-results?mode=local">Local sorting and paging</a>
        <a href="/search-results?mode=delegated">Application-managed sorting and paging</a>
      </nav>
      <p>Use synthetic cases only. Selectable rows have a shareable organisation assignment.</p>
      <output data-testid="selected-cases">{{ selectedCases() | json }}</output>
      <output data-testid="sort-events">{{ sortEvents() | json }}</output>
      <output data-testid="page-change">{{ pageChange() | json }}</output>
      <ccd-search-result
        [selectionEnabled]="true"
        caseLinkUrlTemplate="/case-details/jurisdiction_id/caseType_id/case_id"
        [jurisdiction]="jurisdiction"
        [caseType]="caseType"
        [caseState]="caseState"
        [caseFilterFG]="filter"
        [resultView]="resultView"
        [paginationMetadata]="paginationMetadata"
        [page]="page"
        [metadataFields]="metadataFields"
        [consumerSortingEnabled]="delegated"
        (selection)="updateSelection($event)"
        (sortHandler)="sort($event)"
        (changePage)="changePage($event)">
      </ccd-search-result>
    </main>
  `
})
class SearchResultsGallery {
  constructor(readonly translations: RpxTranslationService) {
    const headingType = new URLSearchParams(window.location.search).get('headingType');
    const supportedTypes = ['Text', 'Number', 'Date', 'DateTime', 'Complex', 'Label', 'FixedList'];
    if (supportedTypes.includes(headingType ?? '')) {
      const party = this.resultView.columns.find(column => column.case_field_id === 'party');
      if (party) this.resultView.columns = [...this.resultView.columns, {
        ...party,
        label: `Party ${headingType}`,
        order: 5,
        case_field_type: Object.assign(new FieldType(), { id: headingType, type: headingType })
      }];
    }
  }

  readonly delegated = new URLSearchParams(window.location.search).get('mode') === 'delegated';
  readonly jurisdiction = { id: 'TEST', name: 'Test jurisdiction', description: '', caseTypes: [] };
  readonly caseType = {
    id: 'Sample', name: 'Sample case type', description: '', jurisdiction: this.jurisdiction,
    events: [], states: [], case_fields: []
  };
  readonly caseState = { id: 'Open', name: 'Open', description: '' };
  readonly filter = new FormGroup({});
  readonly metadataFields = ['[CASE_REFERENCE]'];
  readonly selectedCases = signal<string[]>([]);
  readonly sortEvents = signal<Array<{ column: string; order: number; type: string }>>([]);
  readonly pageChange = signal<{ page: number; totalResults: number } | null>(null);
  readonly paginationMetadata = { totalResultsCount: this.delegated ? 49 : localRows.length, totalPagesCount: 2 };
  page = 1;
  resultView = results(this.delegated ? serverPage(1) : localRows);

  updateSelection(rows: SearchResultViewItem[]): void {
    this.selectedCases.set(rows.map(row => row.case_id));
  }

  sort(event: { column: string; order: number; type: string }): void {
    this.sortEvents.update(events => [...events, { ...event }]);
  }

  changePage(event: { selected: { page?: number } }): void {
    this.page = event.selected.page ?? 1;
    this.pageChange.set({ page: this.page, totalResults: this.paginationMetadata.totalResultsCount });
    if (this.delegated) {
      this.resultView = results(serverPage(this.page));
    } else {
      this.resultView = results(localRows);
    }
  }
}

export function startSearchResultsGallery() {
  return bootstrapApplication(SearchResultsGallery, {
    providers: [
      provideRouter([
        { path: 'search-results', pathMatch: 'full', component: SearchResultsGallery },
        { path: 'case-details/:jurisdiction/:caseType/:caseId', component: CaseDetailsPreview },
      ]),
      provideHttpClient(),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false
      })),
      provideCoreMarkdown(),
      {
        provide: AbstractAppConfig,
        useValue: {
          getPaginationPageSize: () => 25,
          getActivityUrl: () => '',
          getActivityNexPollRequestMs: () => 1000,
          getActivityRetry: () => 0,
          getActivityBatchCollectionDelayMs: () => 0,
          getActivityMaxRequestPerBatch: () => 30
        }
      },
      AuthService,
      HttpService,
      HttpErrorService,
      LoadingService,
      SessionStorageService
    ]
  });
}
