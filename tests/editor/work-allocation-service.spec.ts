import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkAllocationService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import {
  AbstractAppConfig, AuthService, CaseNotifier, HttpErrorService, HttpService,
  LoadingService, SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';

describe('Work allocation transport contracts', () => {
  let service: WorkAllocationService;
  let http: HttpTestingController;
  let errors: HttpErrorService;
  let cases: Subject<{ case_type: { id: string; jurisdiction: { id: string } } }>;
  let configuration: { configurations: { serviceName: string; caseTypes: string[] }[] } | undefined;
  let roles: string[];
  const alerts = { setPreserveAlerts: vi.fn(), warning: vi.fn() };
  const auth = { signIn: vi.fn() };

  function announce(jurisdiction = 'IA', type = 'Asylum') {
    cases.next({ case_type: { id: type, jurisdiction: { id: jurisdiction } } });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    configuration = { configurations: [{ serviceName: 'IA', caseTypes: ['Asylum'] }] };
    roles = ['caseworker-ia-caseofficer'];
    cases = new Subject();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), HttpService, HttpErrorService, LoadingService,
      WorkAllocationService,
      { provide: AbstractAppConfig, useValue: {
        getWAServiceConfig: () => configuration, getWorkAllocationApiUrl: () => '/local-wa', logMessage: vi.fn()
      } },
      { provide: CaseNotifier, useValue: { caseView: cases.asObservable() } },
      { provide: AlertService, useValue: alerts },
      { provide: AuthService, useValue: auth },
      { provide: SessionStorageService, useValue: { getItem: (key: string) => key === 'userDetails' ? JSON.stringify({ roles }) : null } }
    ] });
    service = TestBed.inject(WorkAllocationService);
    http = TestBed.inject(HttpTestingController);
    errors = TestBed.inject(HttpErrorService);
    announce();
  });

  afterEach(() => {
    http.verify();
    cases.complete();
  });

  it('returns disabled read shapes without issuing requests when configuration is absent', async () => {
    configuration = undefined;
    expect(await firstValueFrom(service.getTask('task-1'))).toEqual({ task: null });
    expect(await firstValueFrom(service.getTasksByCaseIdAndEventId('submit', 'case-1', 'Asylum', 'IA')))
      .toEqual({ task_required_for_event: false, tasks: [] });
    http.expectNone(() => true);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('requires both the current jurisdiction and case type to match the configured service', async () => {
    announce('Other', 'Asylum');
    expect(await firstValueFrom(service.getTask('task-1'))).toEqual({ task: null });
    announce('IA', 'Other');
    expect(await firstValueFrom(service.assignTask('task-1', 'user-1'))).toBeNull();
    http.expectNone(() => true);
  });

  it('uses the latest notified case context rather than a previously enabled case', async () => {
    announce('Other', 'Other');
    expect(await firstValueFrom(service.getTask('task-1'))).toEqual({ task: null });
    announce();
    const result = firstValueFrom(service.getTask('task-1'));
    const request = http.expectOne('/local-wa/task/task-1');
    request.flush({ task: { id: 'task-1', task_state: 'assigned', assignee: 'user-1' } });
    expect(await result).toMatchObject({ task: { id: 'task-1', task_state: 'assigned' } });
  });

  it('forwards a task response only when its credentialed JSON GET settles', () => {
    const next = vi.fn();
    const complete = vi.fn();
    service.getTask('task-1').subscribe({ next, complete });
    const request = http.expectOne('/local-wa/task/task-1');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('Accept')).toBe('application/json');
    expect(next).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    const response = { task: { id: 'task-1', task_state: 'assigned', assignee: 'user-1' } };
    request.flush(response);
    expect(next).toHaveBeenCalledExactlyOnceWith(response);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('keeps explicit event lookup route arguments and the task-required response intact', async () => {
    const result = firstValueFrom(service.getTasksByCaseIdAndEventId('respondQuery', 'case-1', 'RequestedType', 'RequestedJurisdiction'));
    const request = http.expectOne('/local-wa/case/tasks/case-1/event/respondQuery/caseType/RequestedType/jurisdiction/RequestedJurisdiction');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    const response = { task_required_for_event: true, tasks: [{ id: 'task-1', assignee: 'user-1' }] };
    request.flush(response);
    expect(await result).toEqual(response);
  });

  it('retains the empty tasks response rather than fabricating a required task', async () => {
    const result = firstValueFrom(service.getTasksByCaseIdAndEventId('submit', 'case-1', 'Asylum', 'IA'));
    http.expectOne('/local-wa/case/tasks/case-1/event/submit/caseType/Asylum/jurisdiction/IA')
      .flush({ task_required_for_event: false, tasks: [] });
    expect(await result).toEqual({ task_required_for_event: false, tasks: [] });
  });

  it('posts only the selected assignee to the assignment endpoint', async () => {
    const result = firstValueFrom(service.assignTask('task-1', 'user-2'));
    const request = http.expectOne('/local-wa/task/task-1/assign');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ userId: 'user-2' });
    request.flush({ assigned: true });
    expect(await result).toEqual({ assigned: true });
  });

  it('posts event completion without assignment options and forwards the completion response', async () => {
    const result = firstValueFrom(service.completeTask('task-1', 'Respond to query'));
    const request = http.expectOne('/local-wa/task/task-1/complete');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ actionByEvent: true, eventName: 'Respond to query' });
    request.flush({ completed: true });
    expect(await result).toEqual({ completed: true });
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('posts assign-and-complete as one request with the event name and assignment option', async () => {
    const result = firstValueFrom(service.assignAndCompleteTask('task-2', 'Submit case'));
    const request = http.expectOne('/local-wa/task/task-2/complete');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      completion_options: { assign_and_complete: true }, actionByEvent: true, eventName: 'Submit case'
    });
    request.flush({ completed: true });
    expect(await result).toEqual({ completed: true });
    http.expectNone('/local-wa/task/task-2/assign');
  });

  it('skips automatic task completion when the requested case type is disabled', async () => {
    expect(await firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Other'))).toBeNull();
    http.expectNone(() => true);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('searches with the requested case and event and succeeds when no task is eligible', async () => {
    announce('Other', 'Other');
    const result = firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Asylum'));
    const request = http.expectOne('/local-wa/searchForCompletable');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({
      searchRequest: { ccdId: 'case-1', eventId: 'submit', jurisdiction: 'IA', caseTypeId: 'Asylum' }
    });
    request.flush({ tasks: [] });
    expect(await result).toBe(true);
    http.expectNone(() => true);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('completes only the single task returned by the event search', async () => {
    const result = firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Asylum'));
    http.expectOne('/local-wa/searchForCompletable').flush({ tasks: [{ id: 'task-returned' }] });
    const completion = http.expectOne('/local-wa/task/task-returned/complete');
    expect(completion.request.method).toBe('POST');
    expect(completion.request.body).toEqual({ actionByEvent: true, eventName: 'submit' });
    completion.flush({ completed: true });
    expect(await result).toBe(true);
    http.expectNone(() => true);
  });

  it('rejects an ambiguous event search without completing either task', async () => {
    const result = firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Asylum'));
    const rejected = expect(result).rejects.toThrow('More than one task found!');
    http.expectOne('/local-wa/searchForCompletable').flush({ tasks: [{ id: 'task-1' }, { id: 'task-2' }] });
    await rejected;
    http.expectNone(() => true);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('retains the original event task search failure and never attempts completion', async () => {
    const result = firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Asylum'));
    const rejected = expect(result).rejects.toMatchObject({ status: 500 });
    http.expectOne('/local-wa/searchForCompletable').flush({ status: 500 }, { status: 500, statusText: 'Failure', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    await expect(result).rejects.toBe(errors.removeError());
    http.expectNone(() => true);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('does not report success when the single task completion fails', async () => {
    const result = firstValueFrom(service.completeAppropriateTask('case-1', 'submit', 'IA', 'Asylum'));
    const rejected = expect(result).rejects.toMatchObject({ status: 500 });
    http.expectOne('/local-wa/searchForCompletable').flush({ tasks: [{ id: 'task-1' }] });
    http.expectOne('/local-wa/task/task-1/complete').flush({ status: 500 }, { status: 500, statusText: 'Failure', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    expect(alerts.warning).toHaveBeenCalledTimes(1);
  });

  it('returns disabled mutation results without transport while preserving manual-completion warnings', async () => {
    configuration = { configurations: [] };
    expect(await firstValueFrom(service.assignTask('task-1', 'user-1'))).toBeNull();
    expect(alerts.warning).not.toHaveBeenCalled();
    expect(await firstValueFrom(service.completeTask('task-1', 'Submit'))).toBeNull();
    expect(await firstValueFrom(service.assignAndCompleteTask('task-2', 'Submit'))).toBeNull();
    expect(alerts.setPreserveAlerts.mock.calls).toEqual([[true], [true]]);
    expect(alerts.warning).toHaveBeenCalledTimes(2);
    expect(alerts.warning.mock.calls[0][0].phrase).toContain('completeTask: Work Allocation is not enabled');
    expect(alerts.warning.mock.calls[1][0].phrase).toContain('assignAndCompleteTask: Work Allocation is not enabled');
    http.expectNone(() => true);
  });

  it('forwards a task-read 401 through the real HTTP authentication boundary', async () => {
    const result = firstValueFrom(service.getTask('task-1'));
    const rejected = expect(result).rejects.toMatchObject({ status: 401 });
    http.expectOne('/local-wa/task/task-1').flush({ status: 401 }, { status: 401, statusText: 'Unauthorised', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    expect(auth.signIn).toHaveBeenCalledTimes(1);
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('retains an assignment failure for the caller without issuing completion warnings', async () => {
    const result = firstValueFrom(service.assignTask('task-1', 'user-1'));
    const rejected = expect(result).rejects.toMatchObject({ status: 409 });
    http.expectOne('/local-wa/task/task-1/assign').flush({ status: 409 }, { status: 409, statusText: 'Conflict', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    const failure = errors.removeError();
    expect(failure).toMatchObject({ status: 409 });
    await expect(result).rejects.toBe(failure);
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('preserves an internal-user completion warning and forwards failure rather than a successful completion', async () => {
    const result = firstValueFrom(service.completeTask('task-1', 'Submit'));
    const rejected = expect(result).rejects.toMatchObject({ status: 500 });
    http.expectOne('/local-wa/task/task-1/complete').flush({ status: 500 }, { status: 500, statusText: 'Failure', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    const failure = errors.removeError();
    expect(failure).toMatchObject({ status: 500 });
    await expect(result).rejects.toBe(failure);
    expect(alerts.setPreserveAlerts).toHaveBeenCalledExactlyOnceWith(true, ['cases/case', 'submit']);
    expect(alerts.warning).toHaveBeenCalledExactlyOnceWith({ phrase: 'A task could not be completed successfully. Please complete the task associated with the case manually.' });
  });

  it('keeps external-user assign-and-complete failures visible without an internal-user warning', async () => {
    roles = ['pui-case-manager'];
    const result = firstValueFrom(service.assignAndCompleteTask('task-1', 'Submit'));
    const rejected = expect(result).rejects.toMatchObject({ status: 403 });
    http.expectOne('/local-wa/task/task-1/complete').flush({ status: 403 }, { status: 403, statusText: 'Forbidden', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    const failure = errors.removeError();
    expect(failure).toMatchObject({ status: 403 });
    await expect(result).rejects.toBe(failure);
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(alerts.setPreserveAlerts).not.toHaveBeenCalled();
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('allows a fresh successful completion after a failed request without replaying or swallowing either result', async () => {
    const failed = firstValueFrom(service.completeTask('task-1', 'Submit'));
    const rejected = expect(failed).rejects.toMatchObject({ status: 409 });
    http.expectOne('/local-wa/task/task-1/complete').flush({ status: 409 }, { status: 409, statusText: 'Conflict', headers: { 'Content-Type': 'application/json' } });
    await rejected;
    errors.removeError();
    const recovered = firstValueFrom(service.completeTask('task-1', 'Submit'));
    http.expectOne('/local-wa/task/task-1/complete').flush({ completed: true });
    expect(await recovered).toEqual({ completed: true });
    expect(errors.removeError()).toBeNull();
    expect(alerts.warning).toHaveBeenCalledTimes(1);
  });
});
