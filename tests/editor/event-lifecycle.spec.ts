import { Component, EventEmitter, SimpleChange } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute, ActivatedRouteSnapshot, createUrlTreeFromSnapshot, DefaultUrlSerializer, NavigationCancel, NavigationEnd, NavigationError, Router, UrlTree } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DraftService } from '../../projects/core-lib/case/editor-source/lib/shared/services/draft/draft.service';
import { AlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { FieldsUtils, HttpErrorService, HttpService, LoadingService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseEditComponent, CaseEventTriggerComponent, CaseFullAccessViewComponent, EventCompletionStateMachineService, EventStatusService, viewerRouting } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { WorkAllocationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/work-allocation.service';
import { CaseEventCompletionComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/case-event-completion.component';
import { CaseEventCompletionTaskCancelledComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/components/case-event-completion-task-cancelled/case-event-completion-task-cancelled.component';
import { EventCompletionTaskStates } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/event-completion-task-states.model';
import { EventCompletionStateMachineService as ChildCompletionService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/event-completion-state-machine.service';
import type { EventStartGuard } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-guard/event-start.guard';
import type { EventStartComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-start.component';
import { NavigationOrigin } from '../../projects/core-lib/case/editor-source/lib/shared/services/navigation/navigation-origin.model';
import { CaseViewEventIds } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/case-view-event-ids.enum';

const caseDetails = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };
const owned = { id: 'owned', assignee: 'user', task_state: 'assigned', jurisdiction: 'J', case_type_id: 'T', case_id: '101' };
const Guard = viewerRouting.find(route => route.path === 'trigger/:eid').canActivate[0] as unknown as typeof EventStartGuard;
const Start = viewerRouting.find(route => route.path === 'event-start').component as typeof EventStartComponent;
const config = { logMessage: vi.fn() };
const cookie = { getCookie: () => 'cy' };

function storage(user: object = { id: 'user' }) {
  const values = new Map([['userDetails', JSON.stringify(user)]]);
  return { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) };
}

@Component({ standalone: false, template: `
  <button [disabled]="editor.isSubmitting">Submit</button>
  @if (editor.isEventCompletionChecksRequired) {
    <ccd-case-event-completion [eventCompletionParams]="params" (taskCheckFailed)="editor.onTaskCheckFailed()"></ccd-case-event-completion>
  }` })
class TaskCheckHost {
  editor = Object.assign(Object.create(CaseEditComponent.prototype), { isSubmitting: true, isEventCompletionChecksRequired: true });
  params = { task: owned, eventId: 'edit', caseId: '101' } as unknown as CaseEventCompletionComponent['eventCompletionParams'];
}

describe('Case event lifecycle', () => {
  it('CaseEdit Toolkit migration parity emits submission when callback confirmation is absent', () => {
    const response = { id: 'id', callback_response_status: 'CALLBACK_HASNOT_COMPLETED' };
    const session = storage();
    const submitted = vi.fn();
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: session, caseDetails, eventTrigger: { name: 'Edit' }, abstractConfig: config,
      loadingService: new LoadingService(), caseNotifier: { removeCachedCase: vi.fn() },
      submitted: { emit: submitted }, generateCaseEventData: () => ({ data: {} })
    }) as CaseEditComponent;
    const confirm = vi.spyOn(editor, 'confirm');

    editor.onEventCanBeCompleted({
      eventTrigger: editor.eventTrigger,
      eventCanBeCompleted: true,
      caseDetails: editor.caseDetails,
      form: new FormGroup({ data: new FormGroup({}) }),
      submit: vi.fn(() => of(response))
    } as Parameters<CaseEditComponent['onEventCanBeCompleted']>[0]);

    expect(confirm).not.toHaveBeenCalled();
    expect(submitted).toHaveBeenCalledExactlyOnceWith({
      caseId: 'id', jurisdiction: undefined, caseType: undefined, status: 'CALLBACK_HASNOT_COMPLETED'
    });
  });

  it.each(['validation', 'warning', 'transport'])('preserves task context and answers after a %s submission failure until a successful retry', kind => {
    const session = storage();
    const context = JSON.stringify({ client_context: { language: 'cy', user_task: { task_data: owned, complete_task: true } } });
    session.setItem('clientContext', context);
    session.setItem('taskEventCompletionInfo', 'synthetic-completion-record');
    const form = new FormGroup({ data: new FormGroup({ note: new FormControl('Unsaved answer') }) });
    const first = new Subject<object>();
    const retry = new Subject<object>();
    const completeTask = vi.fn(() => of({}));
    const submitted = vi.fn();
    const failure = kind === 'transport' ? new Error('Synthetic connection failure')
      : kind === 'validation' ? { callbackErrors: ['Correct the answer'] } : { callbackWarnings: ['Review the answer'] };
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: session, caseDetails, form, eventTrigger: { name: 'Edit' }, abstractConfig: config,
      isSubmitting: true, isEventCompletionChecksRequired: true,
      loadingService: new LoadingService(), workAllocationService: { completeTask },
      callbackErrorsSubject: new Subject(), caseNotifier: { removeCachedCase: vi.fn() },
      submitted: { emit: submitted }, generateCaseEventData: () => ({ data: form.value.data })
    }) as CaseEditComponent;
    const submit = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(retry);
    const args = { eventCanBeCompleted: true, form, submit, eventTrigger: editor.eventTrigger, caseDetails: editor.caseDetails } as Parameters<CaseEditComponent['onEventCanBeCompleted']>[0];
    editor.onEventCanBeCompleted(args);
    first.error(failure);
    expect.soft(editor.isEventCompletionChecksRequired).toBe(false);
    expect.soft(session.getItem('clientContext')).toBe(context);
    expect.soft(session.getItem('taskEventCompletionInfo')).toBe('synthetic-completion-record');
    expect(editor.isSubmitting).toBe(false);
    expect(form.value.data.note).toBe('Unsaved answer');
    expect(completeTask).not.toHaveBeenCalled();
    expect(submitted).not.toHaveBeenCalled();
    form.controls.data.controls.note.setValue('Corrected answer');
    editor.onEventCanBeCompleted(args);
    retry.next({ id: '101' }); retry.complete();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1][0]).toEqual({ data: { note: 'Corrected answer' } });
    expect(completeTask).toHaveBeenCalledExactlyOnceWith('owned', 'Edit');
    expect(submitted).toHaveBeenCalledOnce();
    expect(session.getItem('clientContext')).toBeNull();
    expect(session.getItem('taskEventCompletionInfo')).toBeNull();
  });

  it('restores an enabled submit button after a retryable task check failure', async () => {
    const service = new EventCompletionStateMachineService(config as unknown as ConstructorParameters<typeof EventCompletionStateMachineService>[0]);
    await TestBed.configureTestingModule({ declarations: [TaskCheckHost, CaseEventCompletionComponent], providers: [
      { provide: ChildCompletionService, useValue: service }, { provide: ActivatedRoute, useValue: {} },
      { provide: Router, useValue: {} }, { provide: SessionStorageService, useValue: storage() },
      { provide: WorkAllocationService, useValue: { getTask: () => throwError(() => new HttpErrorResponse({ status: 503 })) } },
      { provide: AlertService, useValue: { setPreserveAlerts: vi.fn(), warning: vi.fn(), error: vi.fn() } }
    ] }).overrideComponent(CaseEventCompletionComponent, { set: { template: '' } }).compileComponents();
    const fixture = TestBed.createComponent(TaskCheckHost);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('ccd-case-event-completion')).toBeNull();
  });

  it('retains the form for manual retry after task preflight failures and submits the case only once', async () => {
    const session = storage();
    session.setItem('clientContext', JSON.stringify({ client_context: { user_task: { task_data: owned, complete_task: true } } }));
    session.setItem('taskEventCompletionInfo', JSON.stringify({ caseId: '101', eventId: 'edit', userId: 'user', taskId: 'owned', createdTimestamp: Date.now() }));
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('edit') }), data: new FormGroup({ note: new FormControl('unsaved text') }) });
    const eventTrigger = { id: 'edit', name: 'Edit' };
    const lookup = () => new Subject<object>();
    const checks = [lookup(), lookup(), lookup()];
    const eventResponse = new Subject<object>();
    const completion = new Subject<object>();
    const work = { getTask: vi.fn(), completeTask: vi.fn(() => completion) };
    checks.forEach(result => work.getTask.mockReturnValueOnce(result));
    const createEvent = vi.fn(() => eventResponse);
    const router = { navigate: vi.fn() };
    const alerts = { warning: vi.fn(), error: vi.fn(), setPreserveAlerts: vi.fn() };
    const viewer = Object.assign(Object.create(CaseEventTriggerComponent.prototype), { caseDetails, casesService: { createEvent } });
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: session, caseDetails, form, eventTrigger, abstractConfig: config, router, workAllocationService: work,
      loadingService: new LoadingService(), alertService: alerts, caseNotifier: { removeCachedCase: vi.fn() }, submitted: new EventEmitter(),
      generateCaseEventData: () => ({ data: form.value.data, event: form.value.event })
    });
    const submitted = vi.fn();
    editor.submitted.subscribe(submitted);
    const args = { form, eventTrigger, caseDetails, submit: viewer.submit() };
    const service = new EventCompletionStateMachineService(config as unknown as ConstructorParameters<typeof EventCompletionStateMachineService>[0]);
    function clickSubmit() {
      editor.submitForm(args);
      const child = new CaseEventCompletionComponent(...[service, router, {}, session, work, alerts] as unknown as ConstructorParameters<typeof CaseEventCompletionComponent>);
      child.eventCompletionParams = editor.eventCompletionParams;
      child.eventCanBeCompleted.subscribe(value => editor.onEventCanBeCompleted({ ...args, eventCanBeCompleted: value }));
      child.taskCheckFailed.subscribe(() => editor.onTaskCheckFailed());
      child.ngOnChanges({ eventCompletionParams: new SimpleChange(undefined, child.eventCompletionParams, true) });
      return child;
    }
    for (const [index, response] of [new Error('lookup unavailable'), new HttpErrorResponse({ status: 503, statusText: 'Service Unavailable' })].entries()) {
      const child = clickSubmit();
      expect(editor.isSubmitting).toBe(true);
      checks[index].error(response);
      expect(child.stateMachine.isComplete).toBe(true);
      await vi.waitFor(() => expect(editor.isSubmitting).toBe(false));
      expect(editor.isEventCompletionChecksRequired).toBe(false);
      expect(editor.form).toBe(form);
      expect(form.value.data.note).toBe('unsaved text');
      expect(createEvent).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    }
    expect(alerts.warning).not.toHaveBeenCalled();
    expect(alerts.error).toHaveBeenCalledTimes(2);
    clickSubmit();
    checks[2].next({ task: owned }); checks[2].complete();
    expect(createEvent).toHaveBeenCalledExactlyOnceWith(caseDetails, { data: { note: 'unsaved text' }, event: { id: 'edit' } });
    expect(work.completeTask).not.toHaveBeenCalled();
    eventResponse.next({ id: '101' }); eventResponse.complete();
    expect(work.completeTask).toHaveBeenCalledExactlyOnceWith('owned', 'Edit');
    completion.error(new Error('completion unavailable'));
    expect(session.getItem('taskCompletionError')).toBe('true');
    expect(session.getItem('clientContext')).toBeNull();
    expect(session.getItem('taskEventCompletionInfo')).toBeNull();
    expect(submitted).toHaveBeenCalledOnce();
    expect(createEvent).toHaveBeenCalledOnce();
  });

  it('submits the event once after the user continues without a missing task', () => {
    const session = storage();
    session.setItem('clientContext', JSON.stringify({ client_context: { user_task: { task_data: owned, complete_task: true } } }));
    session.setItem('taskEventCompletionInfo', JSON.stringify({ taskId: owned.id }));
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('edit') }), data: new FormGroup({ note: new FormControl('saved answer') }) });
    const eventTrigger = { id: 'edit', name: 'Edit' };
    const createEvent = vi.fn(() => of({ id: '101' }));
    const completeTask = vi.fn(() => of({}));
    const work = { getTask: vi.fn(() => of({ task: null })), completeTask };
    const alerts = { setPreserveAlerts: vi.fn(), warning: vi.fn(), error: vi.fn() };
    const submitted = vi.fn();
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: session, caseDetails, form, eventTrigger, abstractConfig: config,
      loadingService: new LoadingService(), workAllocationService: work,
      alertService: alerts,
      caseNotifier: { removeCachedCase: vi.fn() }, caseFlagStateService: { resetInitialCaseFlags: vi.fn() },
      callbackErrorsSubject: new Subject(), submitted: new EventEmitter(),
      generateCaseEventData: () => ({ data: form.value.data, event: form.value.event })
    }) as CaseEditComponent;
    editor.submitted.subscribe(submitted);
    const service = new EventCompletionStateMachineService(config as unknown as ConstructorParameters<typeof EventCompletionStateMachineService>[0]);
    const child = new CaseEventCompletionComponent(...([
      service, { navigate: vi.fn() }, {}, session, work, alerts
    ] as unknown as ConstructorParameters<typeof CaseEventCompletionComponent>));
    child.eventCompletionParams = { task: owned, eventId: 'edit', caseId: '101' } as never;
    child.eventCanBeCompleted.subscribe(eventCanBeCompleted => editor.onEventCanBeCompleted({
      form, eventTrigger, caseDetails, submit: createEvent, eventCanBeCompleted
    } as never));
    child.ngOnChanges({ eventCompletionParams: new SimpleChange(undefined, child.eventCompletionParams, true) });
    expect(child.taskState).toBe(EventCompletionTaskStates.TaskCancelled);
    expect(child.context.taskStatusUnavailable).toBe(true);

    const continueWithoutTask = new CaseEventCompletionTaskCancelledComponent();
    continueWithoutTask.context = child.context;
    continueWithoutTask.ngOnInit();
    continueWithoutTask.notifyEventCompletionCancelled.subscribe(value => child.continueWithoutTask(value));
    continueWithoutTask.onContinue();

    expect(createEvent).toHaveBeenCalledExactlyOnceWith({ data: { note: 'saved answer' }, event: { id: 'edit' } });
    expect(completeTask).not.toHaveBeenCalled();
    expect(submitted).toHaveBeenCalledOnce();
    expect(session.getItem('clientContext')).toBeNull();
  });

  it('continues an optional event with no task when the explicit task disappeared', async () => {
    const session = storage();
    session.setItem('clientContext', JSON.stringify({ client_context: { user_task: { task_data: owned }, user_language: { language: 'cy' }, retained: 1 } }));
    session.setItem('taskEventCompletionInfo', JSON.stringify({ taskId: 'gone' }));
    const router = { getCurrentNavigation: (): null => null, navigate: vi.fn() };
    const payload = new Subject<object>();
    const guard = new Guard(...[{ getTasksByCaseIdAndEventId: () => payload }, router, session, config, cookie,
      { caseView: new BehaviorSubject(caseDetails) }] as unknown as ConstructorParameters<typeof EventStartGuard>);
    const result = firstValueFrom(guard.canActivate({ params: { cid: '101', eid: 'edit' }, queryParams: { tid: 'gone' } } as unknown as ActivatedRouteSnapshot));
    payload.next({ task_required_for_event: false, tasks: [owned] }); payload.complete();
    await expect(result).resolves.toBe(true);
    expect(JSON.parse(session.getItem('clientContext'))).toEqual({ client_context: { user_language: { language: 'cy' }, retained: 1 } });
    expect(session.getItem('taskEventCompletionInfo')).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('selects the owned task independently of row order and absent identity aliases', () => {
    for (const identity of [{ id: 'user' }, { uid: 'user' }]) {
      for (const assignee of [null, undefined] as (null | undefined)[]) {
        const available = { ...owned, id: 'available', task_state: 'unassigned', assignee };
        for (const tasks of [[available, owned], [owned, available]]) {
          const session = storage(identity);
          const navigate = vi.fn();
          const route = { snapshot: { data: { tasks, case: caseDetails }, queryParams: { eventId: 'edit' } } };
          const start = new Start(...[null, { navigate }, route, session, cookie, config] as unknown as ConstructorParameters<typeof Start>);
          start.ngOnInit();
          expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/J/T/101/trigger/edit'], { relativeTo: route });
          expect(JSON.parse(session.getItem('taskEventCompletionInfo'))?.taskId).toBe('owned');
          expect(JSON.parse(session.getItem('clientContext')).client_context.user_task.task_data.id).toBe('owned');
        }
      }
    }
  });

  it('uses resolved case details when an event starts with no available tasks', () => {
    const session = storage();
    const router = { navigate: vi.fn() };
    const route = { snapshot: { data: { tasks: [] as never[], case: caseDetails }, queryParams: { eventId: 'edit' } } };
    const start = new Start(...[null, router, route, session, cookie, config] as unknown as ConstructorParameters<typeof Start>);

    start.ngOnInit();

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(
      ['/cases/case-details/J/T/101/no-tasks-available'],
      { relativeTo: route },
    );
  });

  it('honours valid explicit task selection and redirects required events and ambiguous optional lists', async () => {
    const second = { ...owned, id: 'second' };
    const eventRoute = (tid?: string) => ({ params: { cid: '101', eid: 'edit' }, queryParams: tid ? { tid } : {} }) as unknown as ActivatedRouteSnapshot;
    const session = storage();
    const router = { getCurrentNavigation: (): null => null, navigate: vi.fn(), url: '/cases' };
    let required = false;
    const guard = new Guard(...[{ getTasksByCaseIdAndEventId: () => of({ task_required_for_event: required, tasks: [owned, second] }) },
      router, session, config, cookie, { caseView: new BehaviorSubject(caseDetails) }] as unknown as ConstructorParameters<typeof EventStartGuard>);
    expect(await firstValueFrom(guard.canActivate(eventRoute('second')))).toBe(true);
    expect(JSON.parse(session.getItem('taskEventCompletionInfo')).taskId).toBe('second');
    expect(await firstValueFrom(guard.canActivate(eventRoute()))).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/cases/case-details/J/T/101/multiple-tasks-exist']);
    required = true;
    expect(await firstValueFrom(guard.canActivate(eventRoute('second')))).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/cases/case-details/J/T/101/event-start'], { queryParams: { caseId: '101', eventId: 'edit', taskId: 'second' } });
  });

  it('releases only the deletion spinner on draft delete success or error', async () => {
    vi.spyOn(window.performance, 'now').mockReturnValue(12);
    for (const fails of [false, true]) {
      const loading = new LoadingService();
      let active = false;
      loading.isLoading.subscribe(value => { active = value; });
      const unrelated = loading.register();
      const result = new Subject<void>();
      const notify = vi.fn();
      const viewer = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
        caseDetails, loadingService: loading, dialog: { open: () => ({ afterClosed: () => of('Delete') }) },
        draftService: { deleteDraft: () => result }, errorNotifierService: { announceError: vi.fn() },
        navigationNotifierService: { announceNavigation: notify }
      });
      await viewer.applyTrigger({ id: CaseViewEventIds.DELETE });
      expect(loading.hasSharedSpinner()).toBe(false);
      expect(viewer.isEventButtonClicked).toBe(true);
      if (fails) result.error(new Error('failed')); else { result.next(); result.complete(); }
      expect(notify).toHaveBeenCalledExactlyOnceWith({ action: fails ? NavigationOrigin.ERROR_DELETING_DRAFT : NavigationOrigin.DRAFT_DELETED });
      expect(viewer.isEventButtonClicked).toBe(false);
      expect(active).toBe(true);
      loading.unregister(unrelated);
      expect(active).toBe(false);
    }
    vi.restoreAllMocks();
  });

  it('keeps independent navigation loading through real draft HTTP failures in either operation order', async () => {
    for (const status of [401, 500]) {
      for (const navigationFirst of [false, true]) {
        const loading = new LoadingService();
        let active = false;
        loading.isLoading.subscribe(value => { active = value; });
        const response = new Subject<object>();
        const auth = { signIn: vi.fn() };
        const errors = new HttpErrorService(auth as unknown as ConstructorParameters<typeof HttpErrorService>[0], loading);
        const http = new HttpService({ delete: () => response } as unknown as HttpClient, errors);
        const drafts = new DraftService(http, { getViewOrDeleteDraftsUrl: (id: string) => '/drafts/' + id } as unknown as ConstructorParameters<typeof DraftService>[1], errors);
        const closed = new Subject<string>();
        const notify = vi.fn();
        const viewer = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
          caseDetails: { case_id: 'DRAFT101' }, loadingService: loading, dialog: { open: () => ({ afterClosed: () => closed }) },
          draftService: drafts, errorNotifierService: { announceError: vi.fn() }, navigationNotifierService: { announceNavigation: notify }
        });
        function beginNavigation() { loading.addSharedSpinner(loading.register()); }
        if (navigationFirst) beginNavigation();
        await viewer.applyTrigger({ id: CaseViewEventIds.DELETE });
        closed.next('Delete'); closed.complete();
        if (!navigationFirst) beginNavigation();
        response.error(new HttpErrorResponse({ status, statusText: 'synthetic failure', headers: new HttpHeaders({ 'Content-Type': 'application/json' }), error: { status } }));
        expect(auth.signIn).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
        expect(errors.removeError().status).toBe(status);
        expect(notify).toHaveBeenCalledExactlyOnceWith({ action: NavigationOrigin.ERROR_DELETING_DRAFT });
        expect(viewer.isEventButtonClicked).toBe(false);
        expect(loading.hasSharedSpinner()).toBe(true);
        expect(active).toBe(true);
        loading.unregisterSharedSpinner();
        expect(active).toBe(false);
      }
    }
  });

  it('retains default shared-spinner cleanup and sign-in for existing draft and HTTP delete callers', async () => {
    for (const direct of [true, false]) {
      const loading = new LoadingService();
      const response = new Subject<object>();
      const auth = { signIn: vi.fn() };
      const errors = new HttpErrorService(auth as unknown as ConstructorParameters<typeof HttpErrorService>[0], loading);
      const http = new HttpService({ delete: () => response } as unknown as HttpClient, errors);
      const drafts = new DraftService(http, { getViewOrDeleteDraftsUrl: (id: string) => '/drafts/' + id } as unknown as ConstructorParameters<typeof DraftService>[1], errors);
      let active = false;
      loading.isLoading.subscribe(value => { active = value; });
      const firstToken = loading.register();
      loading.addSharedSpinner(firstToken);
      loading.addSharedSpinner(loading.register());
      const outcome = firstValueFrom(direct ? http.delete('/test') : drafts.deleteDraft('DRAFT101'));
      response.error(new HttpErrorResponse({ status: 401, headers: new HttpHeaders({ 'Content-Type': 'application/json' }), error: { status: 401 } }));
      await expect(outcome).rejects.toMatchObject({ status: 401 });
      expect(auth.signIn).toHaveBeenCalledOnce();
      expect(loading.hasSharedSpinner()).toBe(true);
      loading.unregister(firstToken);
      expect(active).toBe(true);
      loading.unregisterSharedSpinner();
      expect(loading.hasSharedSpinner()).toBe(false);
      expect(active).toBe(false);
    }
  });

  it('releases draft and query loading on exit while preserving other operations and the ordinary handoff', async () => {
    const service = new LoadingService();
    let active = false;
    service.isLoading.subscribe(value => { active = value; });
    const unrelated = service.register();
    const closed = new Subject<string>();
    const deletion = new Subject<void>();
    const navigate = vi.fn();
    const notify = vi.fn();
    const viewer = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails, loadingService: service, dialog: { open: () => ({ afterClosed: () => closed }) },
      draftService: { deleteDraft: () => deletion }, errorNotifierService: { announceError: vi.fn() },
      router: { navigate }, navigationNotifierService: { announceNavigation: notify }
    });
    await viewer.applyTrigger({ id: CaseViewEventIds.DELETE });
    closed.next('Cancel'); closed.complete();
    expect(viewer.isEventButtonClicked).toBe(false);
    expect(service.hasSharedSpinner()).toBe(false);
    expect(active).toBe(true);
    navigate.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('query unavailable')).mockResolvedValueOnce(true);
    await viewer.applyTrigger({ id: CaseViewEventIds.QueryManagementRaiseQuery });
    await expect(viewer.applyTrigger({ id: CaseViewEventIds.QueryManagementRaiseQuery })).rejects.toThrow('query unavailable');
    await viewer.applyTrigger({ id: CaseViewEventIds.QueryManagementRaiseQuery });
    expect(navigate).toHaveBeenCalledTimes(3);
    expect(service.hasSharedSpinner()).toBe(false);
    service.unregister(unrelated);
    expect(active).toBe(false);
    await viewer.applyTrigger({ id: 'ordinary' });
    expect(service.hasSharedSpinner()).toBe(true);
    expect(active).toBe(true);
    const target = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      route: { snapshot: { data: { case: caseDetails } }, parent: { url: of([]) } }, activityPollingService: { isEnabled: false }
    });
    target.ngOnInit();
    expect(service.hasSharedSpinner()).toBe(true);
    expect(active).toBe(true);
    service.unregisterSharedSpinner();
    expect(active).toBe(false);
    expect(notify).toHaveBeenCalledOnce();
  });

  it('preserves prior query parameters and fragments when cancelling an event', async () => {
    const serializer = new DefaultUrlSerializer();
    const root = { children: [] as never[], url: [] as never[] };
    Object.assign(root, { root });
    let destination: UrlTree;
    const router = {
      navigate: (commands: string[], extras: { queryParams?: object; fragment?: string } = {}) => {
        destination = createUrlTreeFromSnapshot(root as unknown as ActivatedRouteSnapshot, commands, extras.queryParams, extras.fragment);
        return Promise.resolve(true);
      },
      navigateByUrl: (url: string | UrlTree) => { destination = typeof url === 'string' ? serializer.parse(url) : url; return Promise.resolve(true); }
    };
    const c = Object.assign(Object.create(CaseEventTriggerComponent.prototype), { router, caseDetails, parentUrl: '/cases/case-details/101' });
    for (const [before, after] of [
      ['/cases/case-details/101?tag=a&tag=b#Claim%20details', '/cases/case-details/J/T/101?tag=a&tag=b#Claim%20details'],
      ['/work/search?from=/case-details/101', '/work/search?from=%2Fcase-details%2F101'],
      ['/cases/case-details/J/T/101#Claim%20details', '/cases/case-details/J/T/101#Claim%20details']
    ]) {
      c.routerCurrentNavigation = { previousNavigation: { finalUrl: serializer.parse(before) } };
      await c.cancel();
      expect(serializer.serialize(destination)).toBe(after);
    }
    c.routerCurrentNavigation = null;
    await c.cancel();
    expect(serializer.serialize(destination)).toBe('/cases/case-details/J/T/101');
  });

  it('returns to the case when the previous navigation is the task-required event-start handoff', async () => {
    const serializer = new DefaultUrlSerializer();
    const root = { children: [] as never[], url: [] as never[] };
    Object.assign(root, { root });
    let destination: UrlTree;
    const router = {
      navigate: (commands: string[], extras: { queryParams?: object; fragment?: string } = {}) => {
        destination = createUrlTreeFromSnapshot(root as unknown as ActivatedRouteSnapshot, commands, extras.queryParams, extras.fragment);
        return Promise.resolve(true);
      },
      navigateByUrl: (url: string | UrlTree) => { destination = typeof url === 'string' ? serializer.parse(url) : url; return Promise.resolve(true); }
    };
    const session = storage();
    const taskContext = JSON.stringify({ client_context: { user_task: { task_data: owned, complete_task: true } } });
    session.setItem('clientContext', taskContext);
    session.setItem('taskEventCompletionInfo', 'synthetic-completion-record');
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      router, caseDetails, parentUrl: '/cases/case-details/101', sessionStorageService: session
    });
    component.routerCurrentNavigation = {
      previousNavigation: {
        finalUrl: serializer.parse('/cases/case-details/J/T/101/event-start?caseId=101&eventId=edit&taskId=owned')
      }
    };

    await component.cancel();

    expect(serializer.serialize(destination)).toBe('/cases/case-details/J/T/101');
    expect(session.getItem('clientContext')).toBe(taskContext);
    expect(session.getItem('taskEventCompletionInfo')).toBe('synthetic-completion-record');
  });

  it.each([
    ['guard cancels the trigger navigation', new NavigationCancel(1, '/cases/case-details/J/T/101/trigger/edit', 'guard rejected')],
    ['event-start renders a task outcome', new NavigationEnd(2, '/cases/case-details/J/T/101/task-unassigned', '/cases/case-details/J/T/101/task-unassigned')],
    ['the trigger navigation errors', new NavigationError(3, '/cases/case-details/J/T/101/trigger/edit', new Error('navigation failed'))]
  ])('releases only its shared spinner and event lock when %s', async (_scenario, event) => {
    const routerEvents = new Subject<unknown>();
    const loadingService = new LoadingService();
    let active = false;
    loadingService.isLoading.subscribe(value => { active = value; });
    const otherSpinner = loadingService.register();
    loadingService.addSharedSpinner(otherSpinner);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      router: { events: routerEvents },
      loadingService,
      caseDetails,
      route: { snapshot: { data: { case: caseDetails } } },
      activityPollingService: { isEnabled: false },
      subs: [],
      ignoreWarning: false,
      isEventButtonClicked: false,
      errorNotifierService: { announceError: vi.fn() },
      navigationNotifierService: { announceNavigation: vi.fn() },
      selectTabByLabel: vi.fn()
    }) as CaseFullAccessViewComponent;
    component['checkRouteAndSetCaseViewTab']();

    await component.applyTrigger({ id: 'edit' } as never);
    expect(component.isEventButtonClicked).toBe(true);
    expect(loadingService.hasSharedSpinner()).toBe(true);

    routerEvents.next(event);

    expect(component.isEventButtonClicked).toBe(false);
    expect(loadingService.hasSharedSpinner()).toBe(true);
    expect(active).toBe(true);
    loadingService.unregisterSharedSpinner(otherSpinner);
    expect(loadingService.hasSharedSpinner()).toBe(false);
    expect(active).toBe(false);
    expect(routerEvents.observed).toBe(true);
    component.ngOnDestroy();
    expect(routerEvents.observed).toBe(false);
  });

  it('releases the event spinner on owner teardown without clearing another operation', async () => {
    const loadingService = new LoadingService();
    let active = false;
    loadingService.isLoading.subscribe(value => { active = value; });
    const unrelatedSpinner = loadingService.register();
    loadingService.addSharedSpinner(unrelatedSpinner);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      router: { events: new Subject<unknown>() },
      loadingService,
      caseDetails,
      route: { snapshot: { data: { case: caseDetails } } },
      activityPollingService: { isEnabled: false },
      subs: [],
      ignoreWarning: false,
      isEventButtonClicked: false,
      errorNotifierService: { announceError: vi.fn() },
      navigationNotifierService: { announceNavigation: vi.fn() }
    }) as CaseFullAccessViewComponent;

    await component.applyTrigger({ id: 'edit' } as never);
    expect(component.isEventButtonClicked).toBe(true);
    expect(loadingService.hasSharedSpinner()).toBe(true);

    component.ngOnDestroy();

    expect(component.isEventButtonClicked).toBe(false);
    expect(loadingService.hasSharedSpinner()).toBe(true);
    expect(active).toBe(true);
    loadingService.unregisterSharedSpinner(unrelatedSpinner);
    expect(loadingService.hasSharedSpinner()).toBe(false);
    expect(active).toBe(false);
  });

  it('initializes routed case data, polls outside Angular and releases its subscriptions', () => {
    const activity = of([]);
    const activityPollingService = { isEnabled: true, postEditActivity: vi.fn(() => activity) };
    const resolver = { resetCachedEventTrigger: vi.fn() };
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      activityPollingService,
      eventTriggerResolver: resolver,
      caseNotifier: { caseView: new BehaviorSubject(caseDetails) },
      route: { snapshot: { data: { case: caseDetails, eventTrigger: { name: 'Update' } } }, parent: { url: of(['cases', 'case-details', '101']) } },
      ngZone: { runOutsideAngular: (callback: () => void) => callback() }
    }) as CaseEventTriggerComponent;

    component.ngOnInit();
    expect(component.caseDetails).toBe(caseDetails);
    expect(component.eventTrigger.name).toBe('Update');
    expect(component.parentUrl).toBe('/cases/case-details/101');
    expect(activityPollingService.postEditActivity).toHaveBeenCalledExactlyOnceWith('101');
    component.ngOnDestroy();
    expect(component.activitySubscription.closed).toBe(true);
    expect(resolver.resetCachedEventTrigger).toHaveBeenCalledOnce();
  });

  it('receives notifier case data and unsubscribes when the routed case is absent', () => {
    const caseView = new BehaviorSubject(caseDetails);
    const resolver = { resetCachedEventTrigger: vi.fn() };
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      activityPollingService: { isEnabled: false },
      eventTriggerResolver: resolver,
      caseNotifier: { caseView },
      route: { snapshot: { data: { eventTrigger: { name: 'Update' } } }, parent: { url: of([]) } }
    }) as CaseEventTriggerComponent;

    component.ngOnInit();
    expect(component.caseDetails).toBe(caseDetails);
    const subscription = component.caseSubscription;
    component.ngOnDestroy();
    expect(subscription.closed).toBe(true);
    expect(resolver.resetCachedEventTrigger).toHaveBeenCalledOnce();
  });

  it('delegates event writes and validation, bypassing FlagLauncher fields', async () => {
    const createEvent = vi.fn(() => of({ created: true }));
    const validateCase = vi.fn(() => of({ valid: true }));
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      caseDetails,
      casesService: { createEvent, validateCase },
      eventTrigger: { case_fields: [{ field_type: { type: 'Text' } }] }
    }) as CaseEventTriggerComponent;
    const payload = { data: { note: 'value' }, event: { id: 'Update' } };

    await expect(firstValueFrom(component.submit()(payload as never))).resolves.toEqual({ created: true });
    await expect(firstValueFrom(component.validate()(payload as never, 'page-1'))).resolves.toEqual({ valid: true });
    expect(createEvent).toHaveBeenCalledExactlyOnceWith(caseDetails, payload);
    expect(validateCase).toHaveBeenCalledExactlyOnceWith('T', payload, 'page-1');

    component.eventTrigger = { case_fields: [{ field_type: { type: 'FlagLauncher' } }] } as never;
    await expect(firstValueFrom(component.validate()(payload as never, 'page-2'))).resolves.toBeNull();
    expect(validateCase).toHaveBeenCalledOnce();
    expect(component.isDataLoaded()).toBe(true);
    component.caseDetails = undefined;
    expect(component.isDataLoaded()).toBe(false);
  });

  it('validates the case when the event trigger has no case fields', async () => {
    const classifyField = vi.spyOn(FieldsUtils, 'isCaseFieldOfType');
    const validateCase = vi.fn(() => of({ valid: true }));
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      caseDetails,
      casesService: { validateCase },
      eventTrigger: { case_fields: null }
    }) as CaseEventTriggerComponent;
    const payload = { data: { note: 'value' }, event: { id: 'Update' } };

    await expect(firstValueFrom(component.validate()(payload as never, 'page-3'))).resolves.toEqual({ valid: true });
    expect(validateCase).toHaveBeenCalledExactlyOnceWith('T', payload, 'page-3');
    expect(classifyField).not.toHaveBeenCalled();
    classifyField.mockRestore();
  });

  it('validates the case when the event trigger is absent', async () => {
    const classifyField = vi.spyOn(FieldsUtils, 'isCaseFieldOfType');
    const validateCase = vi.fn(() => of({ valid: true }));
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      caseDetails,
      casesService: { validateCase },
      eventTrigger: null
    }) as CaseEventTriggerComponent;
    const payload = { data: { note: 'value' }, event: { id: 'Update' } };

    await expect(firstValueFrom(component.validate()(payload as never, 'page-4'))).resolves.toEqual({ valid: true });
    expect(validateCase).toHaveBeenCalledExactlyOnceWith('T', payload, 'page-4');
    expect(classifyField).not.toHaveBeenCalled();
    classifyField.mockRestore();
  });

  it('navigates to the parent case after a successful event submission', async () => {
    let resolveNavigation!: (navigated: boolean) => void;
    const navigation = new Promise<boolean>(resolve => { resolveNavigation = resolve; });
    const alertService = { setPreserveAlerts: vi.fn(), warning: vi.fn(), success: vi.fn() };
    const router = { navigate: vi.fn(() => navigation) };
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      sessionStorageService: storage(),
      router,
      parentUrl: '/cases/case-details/101',
      caseDetails,
      caseReferencePipe: { transform: vi.fn(() => 'CASE-101') },
      eventTrigger: { name: 'Update' },
      alertService
    }) as CaseEventTriggerComponent;

    component.submitted({ caseId: 123 });
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/101']);
    expect(alertService.success).not.toHaveBeenCalled();
    resolveNavigation(true);
    await navigation;
    await Promise.resolve();
    expect(alertService.success).toHaveBeenCalledOnce();
  });

  it('reports task-completion, incomplete callback and successful outcomes', async () => {
    const session = storage();
    session.setItem('taskCompletionError', 'true');
    const alertService = { setPreserveAlerts: vi.fn(), warning: vi.fn(), success: vi.fn() };
    const component = Object.assign(Object.create(CaseEventTriggerComponent.prototype), {
      sessionStorageService: session,
      router: { navigate: vi.fn(() => Promise.resolve(true)) },
      parentUrl: '/cases/case-details/101',
      caseDetails,
      caseReferencePipe: { transform: vi.fn(() => 'CASE-101') },
      eventTrigger: { name: 'Update' },
      alertService
    }) as CaseEventTriggerComponent;

    component.submitted({ status: EventStatusService.CALLBACK_STATUS_COMPLETE });
    await Promise.resolve();
    expect(alertService.warning).toHaveBeenCalledOnce();
    expect(alertService.warning.mock.calls[0][0].replacements.CASEREFERENCE).toBe('CASE-101');
    expect(session.getItem('taskCompletionError')).toBeNull();

    component.submitted({ status: EventStatusService.CALLBACK_STATUS_INCOMPLETE });
    await Promise.resolve();
    expect(alertService.warning).toHaveBeenCalledTimes(2);
    component.submitted({ status: EventStatusService.CALLBACK_STATUS_COMPLETE });
    await Promise.resolve();
    expect(alertService.success).toHaveBeenCalledOnce();
    component.submitted({ caseId: 123, status: 'happy' });
    await Promise.resolve();
    expect(alertService.success).toHaveBeenCalledTimes(2);
    expect(alertService.setPreserveAlerts).toHaveBeenCalledTimes(4);
  });
});
