import { HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize, map } from 'rxjs/operators';
import { AbstractAppConfig, HttpService, LoadingService, OptionsType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { SearchInput } from './search-input.model';
import { SearchResultView } from './search-result-view.model';
import { RequestOptionsBuilder, SearchView } from './request.options.builder';

@Injectable()
export class SearchService {
  public static readonly V2_MEDIATYPE_SEARCH_INPUTS =
    'application/vnd.uk.gov.hmcts.ccd-data-store-api.ui-search-input-details.v2+json;charset=UTF-8';
  // public static readonly VIEW_SEARCH = 'SEARCH';
  public static readonly VIEW_WORKBASKET = 'WORKBASKET';
  // public static readonly FIELD_PREFIX = 'case.';
  private currentJurisdiction: string;
  private currentCaseType: string;

  constructor(private readonly appConfig: AbstractAppConfig,
              private readonly httpService: HttpService,
              private readonly requestOptionsBuilder: RequestOptionsBuilder,
              private readonly loadingService: LoadingService) { }

  public search(jurisdictionId: string,
                caseTypeId: string,
                metaCriteria: object,
                caseCriteria: object,
                view?: SearchView): Observable<SearchResultView> {
    const url = `${this.appConfig.getApiUrl()}/caseworkers/:uid/jurisdictions/${jurisdictionId}/case-types/${caseTypeId}/cases`;

    const options: OptionsType = view === undefined
      ? this.requestOptionsBuilder.buildOptions(metaCriteria, caseCriteria)
      : this.requestOptionsBuilder.buildOptions(metaCriteria, caseCriteria, view);
    const loadingToken = this.loadingService.register();
    return this.httpService
      .get(url, options)
      .pipe(
        map(response => response),
        finalize(() => this.loadingService.unregister(loadingToken))
      );
  }

  public searchCasesByIds(caseTypeId: string,
                          // Preserve the Toolkit public filter input.
                          // eslint-disable-next-line @typescript-eslint/no-explicit-any
                          filter: any,
                          view?: SearchView,
                          // Preserve the Toolkit broad response contract.
                          // eslint-disable-next-line @typescript-eslint/no-empty-object-type
                          sort?: { column: string; order: number }): Observable<{}> {
    const url =
      `${this.appConfig.getCaseDataUrl()}/internal/searchCases?ctid=${caseTypeId}&use_case=${view}`;

    const body = {
      sort,
      ...filter,
      size: this.appConfig.getPaginationPageSize(),
    };
    const loadingToken = this.loadingService.register();
    return this.httpService.post(url, body).pipe(
      map((response) => response),
      finalize(() => this.loadingService.unregister(loadingToken))
    );
  }

  public searchCases(caseTypeId: string,
                     metaCriteria: object,
                     caseCriteria: object,
                     view?: SearchView,
                     // Preserve the Toolkit broad response contract.
                     // eslint-disable-next-line @typescript-eslint/no-empty-object-type
                     sort?: {column: string, order: number}): Observable<{}> {
    const url = `${this.appConfig.getCaseDataUrl()}/internal/searchCases?ctid=${caseTypeId}&use_case=${view}`;

    const options: OptionsType = view === undefined
      ? this.requestOptionsBuilder.buildOptions(metaCriteria, caseCriteria)
      : this.requestOptionsBuilder.buildOptions(metaCriteria, caseCriteria, view);
    const body = {
      sort,
      size: this.appConfig.getPaginationPageSize()
    };
    const loadingToken = this.loadingService.register();
    return this.httpService
      .post(url, body, options)
      .pipe(
        map(response => response),
        finalize(() => this.loadingService.unregister(loadingToken))
      );
  }

  public getSearchInputUrl(caseTypeId: string): string {
    return `${this.appConfig.getCaseDataUrl()}/internal/case-types/${caseTypeId}/search-inputs`;
  }

  public getSearchInputs(jurisdictionId: string, caseTypeId: string): Observable<SearchInput[]> {
    const url = this.getSearchInputUrl(caseTypeId);
    const headers = new HttpHeaders()
      .set('experimental', 'true')
      .set('Accept', SearchService.V2_MEDIATYPE_SEARCH_INPUTS)
      .set('Content-Type', 'application/json');
    this.currentJurisdiction = jurisdictionId;
    this.currentCaseType = caseTypeId;
    return this.httpService
      .get(url, { headers, observe: 'body' })
      .pipe(
        map(body => {
          const searchInputs: SearchInput[] = body.searchInputs;
          if (this.isDataValid(jurisdictionId, caseTypeId)) {
            searchInputs.forEach(item => {
              item.field.label = item.label;
              item.field.display_context_parameter = item.display_context_parameter;
            });
          } else {
            throw new Error('Response expired');
          }
          return searchInputs;
        })
      );
  }

  public isDataValid(jurisdictionId: string, caseTypeId: string): boolean {
    return this.currentJurisdiction === jurisdictionId && this.currentCaseType === caseTypeId;
  }
}
