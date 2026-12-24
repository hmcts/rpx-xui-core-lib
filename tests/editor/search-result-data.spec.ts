import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RequestOptionsBuilder, SearchService } from '@hmcts/rpx-xui-core-lib/case/search-data';

function setupSearch() {
  TestBed.configureTestingModule({ providers: [
    provideHttpClient(), provideHttpClientTesting(), HttpService, HttpErrorService, AuthService,
    RequestOptionsBuilder, SearchService, LoadingService,
    { provide: AbstractAppConfig, useValue: {
      getApiUrl: () => '/classic', getCaseDataUrl: () => '/data', getPaginationPageSize: () => 25
    } }
  ] });
  return {
    search: TestBed.inject(SearchService), http: TestBed.inject(HttpTestingController),
    loading: TestBed.inject(LoadingService)
  };
}

describe('Search result data transport', () => {
  it('keeps classic search GET filters and releases its loading token on response', async () => {
    const { search, http, loading } = setupSearch();
    const optionsBuilder = TestBed.inject(RequestOptionsBuilder);
    const buildOptions = vi.spyOn(optionsBuilder, 'buildOptions');
    const metaCriteria = { page: 2 };
    const caseCriteria = { name: ' Example ' };
    const states: boolean[] = [];
    const sub = loading.isLoading.subscribe(value => states.push(value));
    const result = firstValueFrom(search.search('J', 'T', metaCriteria, caseCriteria, 'WORKBASKET'));
    const request = http.expectOne(req => req.url === '/classic/caseworkers/:uid/jurisdictions/J/case-types/T/cases');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.toString()).toBe('view=WORKBASKET&page=2&case.name=Example');
    expect(request.request.withCredentials).toBe(true);
    expect(buildOptions).toHaveBeenCalledExactlyOnceWith(metaCriteria, caseCriteria, 'WORKBASKET');
    const response = { columns: ['reference'], results: [{ case_id: '1000000000000001' }] };
    request.flush(response);
    expect(await result).toEqual(response);
    expect(states).toEqual([false, true, false]);
    sub.unsubscribe();

    const noViewMetaCriteria = { caseState: 'Draft' };
    const noViewCaseCriteria = { firstName: 'Jamie' };
    buildOptions.mockClear();
    const noViewResult = firstValueFrom(search.search('J', 'T', noViewMetaCriteria, noViewCaseCriteria));
    const noViewRequest = http.expectOne(req => req.url === '/classic/caseworkers/:uid/jurisdictions/J/case-types/T/cases');
    expect(noViewRequest.request.params.toString()).toBe('caseState=Draft&case.firstName=Jamie');
    expect(buildOptions).toHaveBeenCalledExactlyOnceWith(noViewMetaCriteria, noViewCaseCriteria);
    noViewRequest.flush(response);
    expect(await noViewResult).toEqual(response);

    const searchInput = {
      label: 'First name', display_context_parameter: 'OPTIONAL',
      field: { id: 'PersonFirstName', label: '', display_context_parameter: '' }
    };
    const searchInputsResult = firstValueFrom(search.getSearchInputs('J', 'T'));
    const searchInputsRequest = http.expectOne('/data/internal/case-types/T/search-inputs');
    searchInputsRequest.flush({ searchInputs: [searchInput] });
    const searchInputs = await searchInputsResult;
    expect(searchInputs).toEqual([{
      label: 'First name', display_context_parameter: 'OPTIONAL',
      field: { id: 'PersonFirstName', label: 'First name', display_context_parameter: 'OPTIONAL' }
    }]);
    expect(searchInputs[0].field.id).toBe('PersonFirstName');
    http.verify();
  });

  it('keeps elastic search POST paging, sort and filters and releases only its local token on error', async () => {
    const { search, http, loading } = setupSearch();
    const parallel = loading.register();
    const sort = { column: 'surname', order: 1 };
    const metaCriteria = { page: 3 };
    const caseCriteria = { surname: 'Test' };
    const buildOptions = vi.spyOn(TestBed.inject(RequestOptionsBuilder), 'buildOptions');
    const result = firstValueFrom(search.searchCases('T', metaCriteria, caseCriteria, 'SEARCH', sort));
    const request = http.expectOne(req => req.url === '/data/internal/searchCases?ctid=T&use_case=SEARCH');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ sort, size: 25 });
    expect(request.request.params.get('case.surname')).toBe('Test');
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('view')).toBe('SEARCH');
    expect(buildOptions).toHaveBeenCalledExactlyOnceWith(metaCriteria, caseCriteria, 'SEARCH');
    request.flush({}, { status: 500, statusText: 'Fixture failure' });
    await expect(result).rejects.toMatchObject({ status: 500 });
    expect(await firstValueFrom(loading.isLoading)).toBe(true);
    loading.unregister(parallel);
    expect(await firstValueFrom(loading.isLoading)).toBe(false);

    const successStates: boolean[] = [];
    const successSubscription = loading.isLoading.subscribe(value => successStates.push(value));
    const successResult = firstValueFrom(search.searchCases('T', {}, {}, 'WORKBASKET'));
    const successRequest = http.expectOne(req => req.url === '/data/internal/searchCases?ctid=T&use_case=WORKBASKET');
    expect(successRequest.request.params.get('view')).toBe('WORKBASKET');
    successRequest.flush({ results: [] });
    expect(await successResult).toEqual({ results: [] });
    expect(successStates).toEqual([false, true, false]);
    successSubscription.unsubscribe();

    const noViewMetaCriteria = { caseState: 'Draft' };
    const noViewCaseCriteria = { surname: 'Example' };
    buildOptions.mockClear();
    const noViewResult = firstValueFrom(search.searchCases('T', noViewMetaCriteria, noViewCaseCriteria));
    const noViewRequest = http.expectOne(req => req.url === '/data/internal/searchCases?ctid=T&use_case=undefined');
    expect(noViewRequest.request.params.get('view')).toBeNull();
    expect(buildOptions).toHaveBeenCalledExactlyOnceWith(noViewMetaCriteria, noViewCaseCriteria);
    noViewRequest.flush({ results: [] });
    expect(await noViewResult).toEqual({ results: [] });

    const courtMetaCriteria = { page: 1 };
    const courtCaseCriteria = { preferredDQPilotCourt: 'Sunderland County, Family, Magistrates’ and Tribunal Hearings' };
    buildOptions.mockClear();
    const courtResult = firstValueFrom(search.searchCases('T', courtMetaCriteria, courtCaseCriteria, 'WORKBASKET'));
    const courtRequest = http.expectOne(req => req.url === '/data/internal/searchCases?ctid=T&use_case=WORKBASKET');
    expect(buildOptions).toHaveBeenCalledExactlyOnceWith(courtMetaCriteria, courtCaseCriteria, 'WORKBASKET');
    expect(courtRequest.request.params.get('case.preferredDQPilotCourt'))
      .toBe("Sunderland County, Family, Magistrates' and Tribunal Hearings");
    courtRequest.flush({ results: [] });
    expect(await courtResult).toEqual({ results: [] });
    http.verify();
  });
});
