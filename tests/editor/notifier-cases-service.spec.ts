import { HttpHeaders } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseEventData } from '../../projects/core-lib/case/notifier/lib/shared/domain/case-event-data.model';
import { CaseEventTrigger } from '../../projects/core-lib/case/notifier/lib/shared/domain/case-view/case-event-trigger.model';
import { CaseView } from '../../projects/core-lib/case/notifier/lib/shared/domain/case-view/case-view.model';
import { CLIENT_CONTEXT_KEY } from '../../projects/core-lib/case/notifier/lib/shared/components/case-editor/domain/client-context-key';
import { CasesService } from '../../projects/core-lib/case/notifier/lib/shared/components/case-editor/services/cases.service';
import { StructuredLoggerService } from '../../projects/core-lib/case/notifier/lib/shared/services/logging/structured-logger.service';
import { USER_DETAILS } from '../../projects/core-lib/case/notifier/lib/shared/utils';

export const registered = true;

const apiUrl = 'https://case-data.example.test';
const clientContext = { client_context: { user_task: { task_data: { id: 'task-1' } } } };
const eventData = Object.assign(new CaseEventData(), {
  event: { id: 'submit', summary: 'Submit', description: 'Submit case' },
  event_token: 'event-token',
  ignore_warning: false
});

function createService() {
  const http = { get: vi.fn(), post: vi.fn() };
  const config = {
    getApiUrl: vi.fn(() => apiUrl),
    getCaseDataUrl: vi.fn(() => apiUrl),
    getCaseDataStoreApiUrl: vi.fn(() => `${apiUrl}/case-data`),
    getTimeoutsCaseRetrievalArtificialDelay: vi.fn(() => 0),
    getTimeoutsForCaseRetrieval: vi.fn(() => [])
  };
  const errorService = { setError: vi.fn() };
  const loadingService = { register: vi.fn(() => 'case-load'), unregister: vi.fn() };
  const sort = vi.fn((fields: unknown[]) => fields);
  const mapper = { mapAll: vi.fn(() => []) };
  const sessionStorage = {
    getItem: vi.fn((key: string) => key === CLIENT_CONTEXT_KEY ? JSON.stringify(clientContext) : null),
    setItem: vi.fn()
  };
  const retryUtil = { pipeTimeoutMechanismOn: vi.fn((source: unknown) => source) };
  const service = new CasesService(
    http as never,
    config as never,
    { sort } as never,
    errorService as never,
    mapper as never,
    loadingService as never,
    sessionStorage as never,
    retryUtil as never
  );
  return { service, http, errorService, loadingService, sessionStorage, config, retryUtil, sort, mapper };
}

describe('Notifier CasesService behavior', () => {
  beforeEach(() => vi.spyOn(StructuredLoggerService.prototype, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('loads a case view from the configured API and releases its loading token', async () => {
    const { service, http, loadingService } = createService();
    const caseView = { case_id: 'case-1' } as CaseView;
    http.get.mockReturnValue(of(caseView));

    await expect(firstValueFrom(service.getCaseView('TEST', 'ExampleCase', 'case-1'))).resolves.toBe(caseView);

    expect(http.get).toHaveBeenCalledWith(`${apiUrl}/caseworkers/:uid/jurisdictions/TEST/case-types/ExampleCase/cases/case-1`);
    expect(loadingService.register).toHaveBeenCalledOnce();
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('case-load');
  });

  it('reports a failed case-view request and still releases its loading token', async () => {
    const { service, http, errorService, loadingService } = createService();
    const failure = new Error('case view unavailable');
    http.get.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getCaseView('TEST', 'ExampleCase', 'case-1'))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('case-load');
  });

  it('creates an event with client context and persists the returned context', async () => {
    const { service, http, sessionStorage } = createService();
    const responseBody = { id: 'event-1' };
    const nextContext = JSON.stringify({ client_context: { user_task: { task_data: { id: 'task-2' } } } });
    http.post.mockReturnValue(of({
      headers: new HttpHeaders({ 'Client-Context': btoa(nextContext) }),
      body: responseBody
    }));

    const result = await firstValueFrom(service.createEvent({ case_id: 'case-1' } as CaseView, eventData));
    const [url, payload, options] = http.post.mock.calls[0];

    expect(result).toBe(responseBody);
    expect(url).toBe(`${apiUrl}/cases/case-1/events`);
    expect(payload).toBe(eventData);
    expect(options.headers.get('Accept')).toBe(CasesService.V2_MEDIATYPE_CREATE_EVENT);
    expect(options.headers.get('Client-Context')).toBe(btoa(JSON.stringify(clientContext)));
    expect(sessionStorage.setItem).toHaveBeenCalledExactlyOnceWith(CLIENT_CONTEXT_KEY, nextContext);
  });

  it('validates a page-scoped event and returns the response body', async () => {
    const { service, http } = createService();
    const responseBody = { data: { valid: true } };
    http.post.mockReturnValue(of({ headers: new HttpHeaders(), body: responseBody }));

    const result = await firstValueFrom(service.validateCase('ExampleCase', eventData, 'page-2'));
    const [url, payload, options] = http.post.mock.calls[0];

    expect(result).toBe(responseBody);
    expect(url).toBe(`${apiUrl}/case-types/ExampleCase/validate?pageId=page-2`);
    expect(payload).toBe(eventData);
    expect(options.headers.get('Accept')).toBe(CasesService.V2_MEDIATYPE_CASE_DATA_VALIDATE);
  });

  it('reports validation failures and preserves the original error', async () => {
    const { service, http, errorService } = createService();
    const failure = new Error('validation unavailable');
    http.post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.validateCase('ExampleCase', eventData, 'page-2'))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it.each([
    [false, 'false'],
    [true, 'true']
  ])('creates a case with ignore-warning=%s and returns the created case', async (ignoreWarning, queryValue) => {
    const { service, http } = createService();
    const responseBody = { case_id: 'created-1' };
    http.post.mockReturnValue(of({ headers: new HttpHeaders(), body: responseBody }));
    const request = Object.assign(new CaseEventData(), { ...eventData, ignore_warning: ignoreWarning });

    const result = await firstValueFrom(service.createCase('ExampleCase', request));
    const [url, payload, options] = http.post.mock.calls[0];

    expect(result).toBe(responseBody);
    expect(url).toBe(`${apiUrl}/case-types/ExampleCase/cases?ignore-warning=${queryValue}`);
    expect(payload).toBe(request);
    expect(options.headers.get('Accept')).toBe(CasesService.V2_MEDIATYPE_CREATE_CASE);
  });

  it('reports case creation failures and preserves the original error', async () => {
    const { service, http, errorService } = createService();
    const failure = new Error('case creation unavailable');
    http.post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.createCase('ExampleCase', eventData))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it.each([
    ['case type', 'ExampleCase', undefined, `${apiUrl}/internal/case-types/ExampleCase/event-triggers/start?ignore-warning=false`, CasesService.V2_MEDIATYPE_START_CASE_TRIGGER],
    ['existing case', undefined, 'case-1', `${apiUrl}/internal/cases/case-1/event-triggers/start?ignore-warning=false`, CasesService.V2_MEDIATYPE_START_EVENT_TRIGGER],
    ['draft case', 'ExampleCase', 'DRAFT-1', `${apiUrl}/internal/drafts/DRAFT-1/event-trigger?ignore-warning=false`, CasesService.V2_MEDIATYPE_START_DRAFT_TRIGGER]
  ])('selects the correct event-trigger request for a %s', async (_kind, caseType, caseId, url, accept) => {
    const { service, http } = createService();
    const body: Pick<CaseEventTrigger, 'id' | 'wizard_pages'> = { id: 'start', wizard_pages: [] };
    http.get.mockReturnValue(of({ headers: new HttpHeaders(), body }));

    const result = await firstValueFrom(service.getEventTrigger(caseType as string, 'start', caseId as string | undefined));
    const [requestUrl, options] = http.get.mock.calls[0];

    expect(result.id).toBe('start');
    expect(requestUrl).toBe(url);
    expect(options.headers.get('Accept')).toBe(accept);
    expect(options.headers.get('experimental')).toBe('true');
  });

  it.each([
    ['case type', 'ExampleCase', undefined, `${apiUrl}/internal/case-types/ExampleCase/event-triggers/start?ignore-warning=true`, CasesService.V2_MEDIATYPE_START_CASE_TRIGGER],
    ['existing case', undefined, 'case-1', `${apiUrl}/internal/cases/case-1/event-triggers/start?ignore-warning=true`, CasesService.V2_MEDIATYPE_START_EVENT_TRIGGER],
    ['draft case', 'ExampleCase', 'DRAFT-1', `${apiUrl}/internal/drafts/DRAFT-1/event-trigger?ignore-warning=true`, CasesService.V2_MEDIATYPE_START_DRAFT_TRIGGER]
  ])('selects the true ignore-warning event-trigger request for a %s with Toolkit headers', async (_kind, caseType, caseId, url, accept) => {
    const { service, http } = createService();
    http.get.mockReturnValue(of({ headers: new HttpHeaders(), body: { id: 'start', wizard_pages: [] } }));

    await firstValueFrom(service.getEventTrigger(caseType as string, 'start', caseId as string | undefined, 'true'));

    const [requestUrl, options] = http.get.mock.calls[0];
    expect(requestUrl).toBe(url);
    expect(options.headers.get('Accept')).toBe(accept);
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(options.headers.get('Client-Context')).toBe(btoa(JSON.stringify(clientContext)));
    expect(options.headers.get('experimental')).toBe('true');
    expect(options.observe).toBe('response');
  });

  it('adds the v2 media type, applies configured retry and releases its loading token', async () => {
    const { service, http, loadingService, config, retryUtil } = createService();
    const caseView = { case_id: 'case-v2' } as CaseView;
    config.getTimeoutsForCaseRetrieval.mockReturnValue([5]);
    config.getTimeoutsCaseRetrievalArtificialDelay.mockReturnValue(2);
    http.get.mockReturnValue(of(caseView));

    await expect(firstValueFrom(service.getCaseViewV2('case-v2'))).resolves.toBe(caseView);

    const [url, options] = http.get.mock.calls[0];
    expect(url).toBe(`${apiUrl}/internal/cases/case-v2`);
    expect(options.headers.get('Accept')).toBe(CasesService.V2_MEDIATYPE_CASE_VIEW);
    expect(options.headers.get('experimental')).toBe('true');
    expect(retryUtil.pipeTimeoutMechanismOn).toHaveBeenCalledExactlyOnceWith(http.get.mock.results[0].value, 2, [5]);
    expect(loadingService.register).toHaveBeenCalledOnce();
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('case-load');
  });

  it('skips v2 retry when no positive timeout is configured', async () => {
    const { service, http, config, retryUtil } = createService();
    const caseView = { case_id: 'case-v2' } as CaseView;
    config.getTimeoutsForCaseRetrieval.mockReturnValue([0]);
    http.get.mockReturnValue(of(caseView));

    await expect(firstValueFrom(service.getCaseViewV2('case-v2'))).resolves.toBe(caseView);

    expect(retryUtil.pipeTimeoutMechanismOn).not.toHaveBeenCalled();
  });

  it('reports v2 retrieval failure and rethrows the original error', async () => {
    const { service, http, errorService, loadingService } = createService();
    const failure = new Error('case data unavailable');
    vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});
    http.get.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getCaseViewV2('case-v2'))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('case-load');
  });

  it('maps event-trigger pages and retains a returned client context', async () => {
    const { service, http, sessionStorage, sort, mapper } = createService();
    const caseField = { id: 'case-field', field_type: { id: 'Text', type: 'Text', fixed_list_items: [] as unknown[] } };
    const pages = [{ show_condition: '', wizard_page_fields: [{ id: 'field-1' }], case_fields: [caseField] }];
    const mappedFields = [{ id: 'mapped-field' }];
    mapper.mapAll.mockReturnValue(mappedFields);
    const nextContext = JSON.stringify({ client_context: { value: 'next' } });
    http.get.mockReturnValue(of({
      headers: new HttpHeaders({ 'Client-Context': btoa(nextContext) }),
      body: { id: 'start', case_fields: [caseField], wizard_pages: pages }
    }));

    const trigger = await firstValueFrom(service.getEventTrigger('ExampleCase', 'start'));

    expect(trigger.id).toBe('start');
    expect(mapper.mapAll).toHaveBeenCalledExactlyOnceWith(trigger.wizard_pages[0].wizard_page_fields, trigger.case_fields);
    expect(sort).toHaveBeenCalledExactlyOnceWith(mappedFields);
    expect(trigger.wizard_pages[0].parsedShowCondition).toBeDefined();
    expect(trigger.wizard_pages[0].case_fields).toBe(mappedFields);
    expect(sessionStorage.setItem).toHaveBeenCalledExactlyOnceWith(CLIENT_CONTEXT_KEY, nextContext);
  });

  it('reports an event-trigger request failure and preserves the error', async () => {
    const { service, http, errorService } = createService();
    const failure = new Error('trigger unavailable');
    http.get.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getEventTrigger('ExampleCase', 'start'))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it('loads print document resources from the configured case-data endpoint', async () => {
    const { service, http } = createService();
    const documents = [{ document_url: 'https://documents.example.test/1' }];
    http.get.mockReturnValue(of({ headers: new HttpHeaders(), body: { documentResources: documents } }));

    await expect(firstValueFrom(service.getPrintDocuments('case-1'))).resolves.toBe(documents);

    const [url, options] = http.get.mock.calls[0];
    expect(url).toBe(`${apiUrl}/cases/case-1/documents`);
    expect(options.headers.get('Accept')).toBe(CasesService.V2_MEDIATYPE_CASE_DOCUMENTS);
  });

  it('reports print document failures and preserves the original error', async () => {
    const { service, http, errorService } = createService();
    const failure = new Error('documents unavailable');
    http.get.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getPrintDocuments('case-1'))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it('reports event creation failure and preserves the error', async () => {
    const { service, http, errorService } = createService();
    const failure = new Error('event creation unavailable');
    http.post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.createEvent({ case_id: 'case-1' } as CaseView, eventData))).rejects.toBe(failure);

    expect(errorService.setError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it('loads location names through the location lookup proxy', async () => {
    const { service, http } = createService();
    const locations = [{ locationId: 10, name: 'Court' }];
    http.post.mockReturnValue(of(locations));

    await expect(firstValueFrom(service.getCourtOrHearingCentreName(10))).resolves.toBe(locations);

    expect(http.post).toHaveBeenCalledExactlyOnceWith('/api/locations/getLocationsById', { locations: [{ locationId: 10 }] });
  });

  it('loads linked cases using the configured case-data-store endpoint', async () => {
    const { service, http } = createService();
    const response = { linkedCases: [] as unknown[] };
    http.get.mockReturnValue(of(response));

    await expect(firstValueFrom(service.getLinkedCases('case-1'))).resolves.toBe(response);

    expect(http.get).toHaveBeenCalledExactlyOnceWith(`${apiUrl}/case-data/case-1`);
  });

  it('rejects access requests when user details are absent from session storage', async () => {
    const { service, http, sessionStorage } = createService();
    sessionStorage.getItem.mockImplementation(() => null);

    await expect(firstValueFrom(service.createChallengedAccessRequest('case-1', {} as never)))
      .rejects.toThrow('User info not found in session storage');
    await expect(firstValueFrom(service.createSpecificAccessRequest('case-1', {} as never)))
      .rejects.toThrow('User info not found in session storage');

    expect(http.post).not.toHaveBeenCalled();
  });

  it('creates challenged and specific access requests with the active user identity', async () => {
    const { service, http, sessionStorage } = createService();
    const user = { id: 'user-1', uid: 'fallback-1', roles: ['pui-case-manager'], roleCategories: ['JUDICIAL'] };
    sessionStorage.getItem.mockImplementation((key: string) => key === USER_DETAILS ? JSON.stringify(user) : null);
    http.post.mockReturnValue(of({ id: 'request-1' }));

    await firstValueFrom(service.createChallengedAccessRequest('case-1', { caseReference: 'ref-1' } as never));
    await firstValueFrom(service.createSpecificAccessRequest('case-2', { specificReason: 'review' } as never));

    const [challengedUrl, challengedPayload] = http.post.mock.calls[0];
    const [specificUrl, specificPayload] = http.post.mock.calls[1];
    expect(challengedUrl).toBe('/api/challenged-access-request');
    expect(challengedPayload.requestedRoles[0].actorId).toBe('user-1');
    expect(challengedPayload.requestedRoles[0].roleCategory).toBe('JUDICIAL');
    expect(specificUrl).toBe('/api/specific-access-request');
    expect(specificPayload.requestedRoles[0].actorId).toBe('user-1');
    expect(specificPayload.requestedRoles[0].roleName).toBe('specific-access-requested');
    expect(specificPayload.roleRequest.process).toBe('specific-access');
  });

  it('keeps the static access-request attribute update endpoints', async () => {
    const http = { post: vi.fn(() => of({ id: 'updated' })) };
    const attributes = { roleCategory: 'JUDICIAL' };

    await expect(firstValueFrom(CasesService.updateChallengedAccessRequestAttributes(http as never, 'case-1', attributes)))
      .resolves.toEqual({ id: 'updated' });
    await firstValueFrom(CasesService.updateSpecificAccessRequestAttributes(http as never, 'case-2', attributes));

    expect(http.post).toHaveBeenNthCalledWith(1, '/api/challenged-access-request/update-attributes', { caseId: 'case-1', attributesToUpdate: attributes });
    expect(http.post).toHaveBeenNthCalledWith(2, '/api/specific-access-request/update-attributes', { caseId: 'case-2', attributesToUpdate: attributes });
  });
});
