import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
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
    const states: boolean[] = [];
    const sub = loading.isLoading.subscribe(value => states.push(value));
    const result = firstValueFrom(search.search('J', 'T', { page: 2 }, { name: ' Example ' }, 'WORKBASKET'));
    const request = http.expectOne(req => req.url === '/classic/caseworkers/:uid/jurisdictions/J/case-types/T/cases');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.toString()).toBe('view=WORKBASKET&page=2&case.name=Example');
    expect(request.request.withCredentials).toBe(true);
    const response = { columns: ['reference'], results: [{ case_id: '1000000000000001' }] };
    request.flush(response);
    expect(await result).toEqual(response);
    expect(states).toEqual([false, true, false]);
    sub.unsubscribe();
    http.verify();
  });

  it('keeps elastic search POST paging, sort and filters and releases only its local token on error', async () => {
    const { search, http, loading } = setupSearch();
    const parallel = loading.register();
    const sort = { column: 'surname', order: 1 };
    const result = firstValueFrom(search.searchCases('T', { page: 3 }, { surname: 'Test' }, 'SEARCH', sort));
    const request = http.expectOne(req => req.url === '/data/internal/searchCases?ctid=T&use_case=SEARCH');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ sort, size: 25 });
    expect(request.request.params.get('case.surname')).toBe('Test');
    expect(request.request.params.get('page')).toBe('3');
    request.flush({}, { status: 500, statusText: 'Fixture failure' });
    await expect(result).rejects.toMatchObject({ status: 500 });
    expect(await firstValueFrom(loading.isLoading)).toBe(true);
    loading.unregister(parallel);
    expect(await firstValueFrom(loading.isLoading)).toBe(false);
    http.verify();
  });
});
