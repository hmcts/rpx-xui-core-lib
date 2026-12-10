import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  AbstractAppConfig,
  AuthService,
  HttpError,
  HttpErrorService,
  HttpService,
  LoadingService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFileViewService, CategoriesAndDocuments } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

const caseRef = '1111222233334444';
const categoriesUrl = '/categoriesAndDocuments';
const documentDataUrl = '/documentData';
type CaseFileServiceUrls = {
  getCategoriesAndDocumentsUrl: () => string | null;
  getDocumentDataUrl: () => string | null;
};

describe('CaseFileViewService public migration contract', () => {
  let http: HttpTestingController | undefined;

  function createService(config: CaseFileServiceUrls = {
    getCategoriesAndDocumentsUrl: () => categoriesUrl,
    getDocumentDataUrl: () => documentDataUrl
  }) {
    const signIn = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        CaseFileViewService,
        HttpService,
        HttpErrorService,
        LoadingService,
        { provide: AbstractAppConfig, useValue: config },
        { provide: AuthService, useValue: { signIn } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    return { service: TestBed.inject(CaseFileViewService), signIn };
  }

  afterEach(() => {
    http?.verify();
    http = undefined;
    TestBed.resetTestingModule();
  });

  it('creates the public case file view service', () => {
    expect(createService().service).toBeInstanceOf(CaseFileViewService);
  });

  it('retrieves categories and documents from the configured case URL', () => {
    const { service } = createService();
    const response: CategoriesAndDocuments = { case_version: 1, categories: [], uncategorised_documents: [] };
    let received: unknown;

    service.getCategoriesAndDocuments(caseRef).subscribe(value => received = value);

    const request = http!.expectOne(`${categoriesUrl}/${caseRef}`);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(received).toEqual(response);
  });

  it('returns null without a request when the category URL is not configured', () => {
    const { service } = createService({
      getCategoriesAndDocumentsUrl: () => null,
      getDocumentDataUrl: () => documentDataUrl
    });
    let received: unknown;

    service.getCategoriesAndDocuments(caseRef).subscribe(value => received = value);

    expect(received).toBeNull();
    http!.expectNone(`${categoriesUrl}/${caseRef}`);
  });

  it.each([
    [400, 'Bad Request', 'Case ID is not valid'],
    [404, 'Not Found', 'Case not found']
  ] as const)('maps GET %s response fields to HttpError', (status, error, message) => {
    const { service, signIn } = createService();
    let receivedError: unknown;
    service.getCategoriesAndDocuments(caseRef).subscribe({ error: value => receivedError = value });

    const request = http!.expectOne(`${categoriesUrl}/${caseRef}`);
    expect(request.request.method).toBe('GET');
    request.flush({ status, error, message }, {
      headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
      status,
      statusText: error
    });

    expect(receivedError).toBeInstanceOf(HttpError);
    expect(receivedError).toMatchObject({ status, error, message });
    expect(signIn).not.toHaveBeenCalled();
  });

  it('updates a document category at the configured case URL and returns the response body', () => {
    const { service } = createService();
    const response: CategoriesAndDocuments = { case_version: 2, categories: [], uncategorised_documents: [] };
    let received: unknown;

    service.updateDocumentCategory(caseRef, 2, 'case.documents[0]', 'C2').subscribe(value => received = value);

    const request = http!.expectOne(`${documentDataUrl}/${caseRef}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      case_version: 2,
      attribute_path: 'case.documents[0]',
      category_id: 'C2'
    });
    request.flush(response);
    expect(received).toEqual(response);
  });

  it('returns null without a request when the document data URL is not configured', () => {
    const { service } = createService({
      getCategoriesAndDocumentsUrl: () => categoriesUrl,
      getDocumentDataUrl: () => null
    });
    let received: unknown;

    service.updateDocumentCategory(caseRef, 2, 'case.documents[0]', 'C2').subscribe(value => received = value);

    expect(received).toBeNull();
    http!.expectNone(`${documentDataUrl}/${caseRef}`);
  });

  it.each([
    [400, 'Bad Request', '002 invalid categoryId'],
    [404, 'Not Found', '001 Non-extant case']
  ] as const)('maps PUT %s response fields to HttpError', (status, error, message) => {
    const { service, signIn } = createService();
    let receivedError: unknown;
    service.updateDocumentCategory(caseRef, 2, 'case.documents[0]', 'C2').subscribe({ error: value => receivedError = value });

    const request = http!.expectOne(`${documentDataUrl}/${caseRef}`);
    expect(request.request.method).toBe('PUT');
    request.flush({ status, error, message }, {
      headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
      status,
      statusText: error
    });

    expect(receivedError).toBeInstanceOf(HttpError);
    expect(receivedError).toMatchObject({ status, error, message });
    expect(signIn).not.toHaveBeenCalled();
  });
});
