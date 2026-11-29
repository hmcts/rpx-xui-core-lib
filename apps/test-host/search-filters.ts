import { JsonPipe } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, NgModule, signal } from '@angular/core';
import type { FormGroup } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { SearchFiltersModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CaseType, Jurisdiction } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RequestOptionsBuilder } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { SearchResultModule, SearchResultView } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';

type AppliedFilters = {
  queryParams: Record<string, string>;
  page: number;
  metadataFields: string[];
  formValues: Record<string, unknown>;
};

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `
    <main>
      <h1>Case Search filters</h1>
      <p>Choose a jurisdiction and edit the sample filters. Apply shows the selection and focuses the chosen sample table.</p>
      <ccd-search-filters-wrapper [resultsHeadingId]="chosen.headingId"
        (onApply)="showSelection($event)" (onReset)="applied.set(null)"
        (onJurisdiction)="announcedJurisdiction.set($event)">
      </ccd-search-filters-wrapper>
      <p>Jurisdiction output: <span data-testid="search-filters-jurisdiction">{{ announcedJurisdiction()?.id ?? 'None' }}</span></p>
      <div data-testid="search-filters-selection" role="status">
        @if (applied(); as selection) {
          <pre>{{ selection | json }}</pre>
        } @else {
          <p>No filters applied.</p>
        }
      </div>

      <section aria-label="Other sample results">
        <ccd-search-result [resultView]="resultView" [paginationMetadata]="pagination"
          [jurisdiction]="jurisdiction" [caseType]="caseType" [page]="1"
          caseLinkUrlTemplate="/search-filters">
        </ccd-search-result>
      </section>
      <section aria-label="Chosen sample results">
        <ccd-search-result #chosen [resultView]="resultView" [paginationMetadata]="pagination"
          [jurisdiction]="jurisdiction" [caseType]="caseType" [page]="1"
          caseLinkUrlTemplate="/search-filters">
        </ccd-search-result>
      </section>
    </main>
  `
})
class SearchFiltersGallery {
  readonly applied = signal<AppliedFilters | null>(null);
  readonly announcedJurisdiction = signal<Jurisdiction | null>(null);
  readonly jurisdiction: Jurisdiction = { id: 'Family', name: 'Family', description: '', caseTypes: [] };
  readonly caseType: CaseType = {
    id: 'CivilSearch', name: 'Civil search', description: '', jurisdiction: this.jurisdiction,
    events: [], states: [], case_fields: []
  };
  readonly pagination = { totalResultsCount: 1, totalPagesCount: 1 };
  readonly resultView = Object.assign(new SearchResultView(), {
    columns: [{ case_field_id: 'Name', case_field_type: { id: 'Text', type: 'Text' }, label: 'Name', order: 1 }],
    results: [{ case_id: '1111222233334444', case_fields: { Name: 'Synthetic example result' } }]
  });

  showSelection(event: {
    queryParams: Record<string, string>;
    selected: { page: number; metadataFields?: string[]; formGroup: FormGroup };
  }): void {
    if (!event.selected.metadataFields) return;
    this.applied.set({
      queryParams: event.queryParams, page: event.selected.page,
      metadataFields: event.selected.metadataFields, formValues: event.selected.formGroup.value
    });
  }
}

@NgModule({
  imports: [
    BrowserModule, JsonPipe, SearchFiltersModule, SearchResultModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })
  ],
  declarations: [SearchFiltersGallery],
  providers: [
    provideRouter([{ path: 'search-filters', component: SearchFiltersGallery }], withDisabledInitialNavigation()),
    provideCoreMarkdown(),
    provideHttpClient(withInterceptors([(request, next) => next(request.clone({
      setHeaders: { 'X-Search-Filters-Gallery': 'host' }
    }))])),
    { provide: AbstractAppConfig, useValue: {
      getApiUrl: () => '/search-filters-fixture/ccd',
      getCaseDataUrl: () => '/search-filters-fixture/data',
      getActivityUrl: () => '',
      getPaginationPageSize: () => 25
    } },
    AuthService,
    HttpService,
    HttpErrorService,
    LoadingService,
    RequestOptionsBuilder
  ],
  bootstrap: [SearchFiltersGallery]
})
class SearchFiltersGalleryModule {}

export function startSearchFiltersGallery() {
  return platformBrowser().bootstrapModule(SearchFiltersGalleryModule);
}
