import { FormControl, FormGroup } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';

export const registered = true;

describe('Case edit navigation and completion contract', () => {
  it('gets pages using the current visibility predicate and falls back to submit for unknown routes', async () => {
    const page = { id: 'details' };
    const getPage = vi.fn((id: string) => id === 'details' ? page : null);
    const buildCanShowPredicate = vi.fn(() => 'predicate');
    const navigate = vi.fn().mockResolvedValue(true);
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { getPage }, eventTrigger: { id: 'event' }, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate }, router: { navigate }, route: {}
    }) as CaseEditComponent;

    expect(component.getPage('details')).toBe(page);
    await component.navigateToPage('details');
    await component.navigateToPage('missing');

    expect(getPage).toHaveBeenCalledWith('details', 'predicate');
    expect(navigate).toHaveBeenNthCalledWith(1, ['details'], { relativeTo: component['route'] });
    expect(navigate).toHaveBeenNthCalledWith(2, ['submit'], { relativeTo: component['route'] });
  });

  it('uses the wizard first page or submit fallback for direct entry', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { firstPage: vi.fn(() => ({ id: 'start' })) },
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      eventTrigger: {}, form: new FormGroup({}), router: { navigate }, route: {}
    }) as CaseEditComponent;

    await component.first();
    component.wizard.firstPage = vi.fn(() => null);
    await component.first();

    expect(navigate).toHaveBeenNthCalledWith(1, ['start'], { relativeTo: component['route'] });
    expect(navigate).toHaveBeenNthCalledWith(2, ['submit'], { relativeTo: component['route'] });
  });

  it('routes back only when a previous visible page exists', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const previousPage = vi.fn(() => ({ id: 'previous' }));
    const clearHiddenFields = vi.fn();
    const reset = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { previousPage }, eventTrigger: { id: 'event' }, form: new FormGroup({}), navigationOrigin: 'viewDraft',
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      fieldsPurger: { clearHiddenFields }, registrarService: { reset },
      router: { navigate }, route: {}
    }) as CaseEditComponent;

    await component.previous('current');
    previousPage.mockReturnValue(null);
    await expect(component.previous('first')).resolves.toBe(false);

    expect(clearHiddenFields).toHaveBeenCalledTimes(2);
    expect(reset).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['previous'], { queryParams: { origin: 'viewDraft' }, relativeTo: component['route'] });
  });

  it('reports previous-page availability, cancels, and confirms through existing outputs', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const emit = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { hasPreviousPage: vi.fn(() => true) }, eventTrigger: {}, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      cancelled: { emit }, router: { navigate }, route: {}
    }) as CaseEditComponent;

    expect(component.hasPrevious('current')).toBe(true);
    component.cancel();
    await component.confirm({ title: 'Confirm' } as never);

    expect(emit).toHaveBeenCalledOnce();
    expect(component.confirmation).toEqual({ title: 'Confirm' });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['confirm'], { relativeTo: component['route'] });
  });

  it('clears the refresh notice and emits submitted case identity with callback status', () => {
    const emit = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isRefreshModalVisible: true, submitted: { emit }
    }) as CaseEditComponent;

    component.onRefreshModalOk();
    component.emitSubmitted({ id: 'CASE-8', jurisdiction: 'J', case_type: 'T', callback_response_status: 'CALLBACK_COMPLETED', delete_draft_response_status: 'Updated' });

    expect(component.isRefreshModalVisible).toBe(false);
    expect(emit).toHaveBeenCalledExactlyOnceWith({ caseId: 'CASE-8', jurisdiction: 'J', caseType: 'T', status: 'Updated' });
    expect(component.getCaseId({ case_id: 'CASE-8' } as never)).toBe('CASE-8');
    expect(component.getCaseId(null as never)).toBe('');
  });

  it('preserves the event origin and stored URL when moving to a next page', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const setItem = vi.fn();
    const clearHiddenFields = vi.fn();
    const registrarReset = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { url: '/cases/CASE-8/edit', navigate },
      sessionStorageService: { getItem: vi.fn(() => null), setItem },
      fieldsPurger: { clearHiddenFields }, wizard: { nextPage: vi.fn(() => ({ id: 'review' })) },
      eventTrigger: { id: 'event', show_summary: true }, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') }, navigationOrigin: 'viewDraft',
      registrarService: { reset: registrarReset }, route: {}
    }) as CaseEditComponent;

    await component.next('details');

    expect(setItem).toHaveBeenCalledExactlyOnceWith('eventUrl', '/cases/CASE-8/edit');
    expect(clearHiddenFields).toHaveBeenCalledExactlyOnceWith(component.form, component.wizard, component.eventTrigger, 'details');
    expect(registrarReset).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['review'], { queryParams: { origin: 'viewDraft' }, relativeTo: component['route'] });
  });

  it('submits on a terminal page when summary and event notes are both disabled', async () => {
    const submitForm = vi.fn();
    const navigate = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { url: '/cases/CASE-9/edit', navigate },
      sessionStorageService: { getItem: vi.fn(() => 'existing-url'), setItem: vi.fn() },
      fieldsPurger: { clearHiddenFields: vi.fn() }, wizard: { nextPage: vi.fn(() => null) },
      eventTrigger: { show_summary: false, show_event_notes: false }, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      submitForm, submit: vi.fn(), caseDetails: { case_id: 'CASE-9' }
    }) as CaseEditComponent;

    await component.next('last');

    expect(submitForm).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      eventTrigger: component.eventTrigger, form: component.form, submit: component.submit, caseDetails: component.caseDetails
    }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('routes to the terminal submit page without direct submission when event notes are enabled', async () => {
    const submitForm = vi.fn();
    const navigate = vi.fn().mockResolvedValue(true);
    const route = {};
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { url: '/cases/CASE-9/edit', navigate }, route,
      sessionStorageService: { getItem: vi.fn(() => 'existing-url'), setItem: vi.fn() },
      fieldsPurger: { clearHiddenFields: vi.fn() }, wizard: { nextPage: vi.fn(() => null) },
      eventTrigger: { show_summary: false, show_event_notes: true }, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') }, navigationOrigin: 'viewDraft',
      registrarService: { reset: vi.fn() }, submitForm, submit: vi.fn(), caseDetails: { case_id: 'CASE-9' }
    }) as CaseEditComponent;

    await component.next('last');

    expect(submitForm).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['submit'], {
      queryParams: { origin: 'viewDraft' }, relativeTo: route
    });
  });

  it('submits on a terminal page when event notes are null and summary is disabled', async () => {
    const submitForm = vi.fn();
    const navigate = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { url: '/cases/CASE-9/edit', navigate },
      sessionStorageService: { getItem: vi.fn(() => 'existing-url'), setItem: vi.fn() },
      fieldsPurger: { clearHiddenFields: vi.fn() }, wizard: { nextPage: vi.fn(() => null) },
      eventTrigger: { show_summary: false, show_event_notes: null }, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      submitForm, submit: vi.fn(), caseDetails: { case_id: 'CASE-9' }
    }) as CaseEditComponent;

    await component.next('last');

    expect(submitForm).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      eventTrigger: component.eventTrigger, form: component.form, submit: component.submit, caseDetails: component.caseDetails
    }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('returns the configured callback status before falling back to draft deletion status', () => {
    const component = Object.create(CaseEditComponent.prototype) as CaseEditComponent;

    expect(component.getStatus({ callback_response_status: 'CALLBACK_COMPLETED', delete_draft_response_status: 'Deleted' })).toBe('Deleted');
    expect(component.getStatus({ callback_response_status: 'CALLBACK_ERROR', delete_draft_response_status: 'Deleted' })).toBe('CALLBACK_ERROR');
  });

  it('restores the full saved event URL after a refresh and displays the redirect notice', () => {
    const removeItem = vi.fn();
    const navigate = vi.fn();
    const navigateByUrl = vi.fn();
    const route = {};
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isPageRefreshed: true, initialUrl: '/cases/CASE-8/event/start?tid=task-9&origin=worklist#description', isRefreshModalVisible: false,
      sessionStorageService: { removeItem }, router: { navigate, navigateByUrl }, route, eventTrigger: { wizard_pages: [] }
    }) as CaseEditComponent;

    expect(component.checkPageRefresh()).toBe(true);
    expect(component.isRefreshModalVisible).toBe(true);
    expect(removeItem).toHaveBeenCalledExactlyOnceWith('eventUrl');
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/cases/CASE-8/event/start?tid=task-9&origin=worklist#description');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('redirects direct submit entry to the earliest ordered wizard page', () => {
    const navigate = vi.fn();
    const route = {};
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isPageRefreshed: false, initialUrl: null, isRefreshModalVisible: false,
      router: { url: '/cases/CASE-8/submit', navigate }, route,
      eventTrigger: { wizard_pages: [{ id: 'later', order: 3 }, { id: 'first', order: 1 }, { id: 'middle', order: 2 }] }
    }) as CaseEditComponent;

    expect(component.checkPageRefresh()).toBe(false);
    expect(component.isRefreshModalVisible).toBe(true);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['first'], { relativeTo: route });
  });

  it('redirects a direct submit entry to submit when no wizard pages are configured', () => {
    const navigate = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isPageRefreshed: false, initialUrl: null, isRefreshModalVisible: false,
      router: { url: '/cases/CASE-8/submit', navigate }, route: {}, eventTrigger: { wizard_pages: [] }
    }) as CaseEditComponent;

    component.checkPageRefresh();

    expect(component.isRefreshModalVisible).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('matches a task for the same event when no prior completion record exists', () => {
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      abstractConfig: { logMessage: vi.fn() }, sessionStorageService: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() }
    }) as CaseEditComponent;

    expect(component.taskExistsForThisEvent(
      { id: 'task-1', case_id: 'case-1', description: 'Complete event-1 review' } as never,
      null,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(true);
  });

  it('removes a stale completion record and leaves a task for a different event unmatched', () => {
    const removeItem = vi.fn();
    const context = { client_context: { user_task: { task_data: { id: 'task-1' } }, language: 'en' } };
    const setItem = vi.fn((_key: string, value: string) => { Object.assign(context, JSON.parse(value)); });
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      abstractConfig: { logMessage: vi.fn() },
      sessionStorageService: { getItem: vi.fn(() => JSON.stringify(context)), setItem, removeItem }
    }) as CaseEditComponent;

    expect(component.taskExistsForThisEvent(
      { id: 'task-1', case_id: 'case-1', description: 'Complete event-1 review' } as never,
      { taskId: 'task-1', caseId: 'different-case', eventId: 'event-1', userId: 'user-1', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(false);

    expect(removeItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
    expect(context.client_context.user_task).toBeUndefined();
    expect(context.client_context.language).toBe('en');
  });

  it('requires reassignment when a matching task belongs to another user', () => {
    const setItem = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      abstractConfig: { logMessage: vi.fn() }, sessionStorageService: { setItem, removeItem: vi.fn() }
    }) as CaseEditComponent;
    const task = { id: 'task-1', case_id: 'case-1', assignee: 'user-old' };

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-new', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-new', assignNeeded: 'false' } as never
    )).toBe(true);

    expect(setItem).toHaveBeenCalledExactlyOnceWith('assignNeeded', 'true');
  });

  it('records the current task and pauses submission for event completion checks', () => {
    const task = { id: 'task-1', case_id: 'case-1' };
    const setItem = vi.fn();
    const getItem = vi.fn((key: string) => key === CaseEditComponent.CLIENT_CONTEXT
      ? JSON.stringify({ client_context: { user_task: { task_data: task } } })
      : key === 'userDetails' ? JSON.stringify({ uid: 'user-1' }) : null);
    const caseSubmit = vi.fn();
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('event-1') }) });
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: { getItem, setItem },
      taskExistsForThisEvent: vi.fn(() => true),
      abstractConfig: { logMessage: vi.fn() },
      caseSubmit
    }) as CaseEditComponent;

    component.submitForm({ eventTrigger: { id: 'event-1' } as never, form, caseDetails: { case_id: 'case-1' } as never, submit: vi.fn() });

    expect(component.isSubmitting).toBe(true);
    expect(component.isEventCompletionChecksRequired).toBe(true);
    expect(component.eventCompletionParams).toEqual({ caseId: 'case-1', eventId: 'event-1', task });
    expect(JSON.parse(setItem.mock.calls[0][1])).toMatchObject({ caseId: 'case-1', eventId: 'event-1', userId: 'user-1', taskId: 'task-1' });
    expect(caseSubmit).not.toHaveBeenCalled();
  });

  it('generates submission data and proceeds when no task matches the event', () => {
    const generated = { data: { answer: 'value' } };
    const generateCaseEventData = vi.fn(() => generated);
    const caseSubmit = vi.fn();
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('event-2') }) });
    const eventTrigger = { id: 'event-2' };
    const submit = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService: { getItem: vi.fn(() => null) },
      taskExistsForThisEvent: vi.fn(() => false),
      generateCaseEventData,
      caseSubmit,
      isEventCompletionChecksRequired: false,
      abstractConfig: { logMessage: vi.fn() }
    }) as CaseEditComponent;

    component.submitForm({ eventTrigger: eventTrigger as never, form, caseDetails: null as never, submit });

    expect(generateCaseEventData).toHaveBeenCalledExactlyOnceWith({ eventTrigger, form });
    expect(caseSubmit).toHaveBeenCalledExactlyOnceWith({ form, caseEventData: generated, submit });
    expect(component.isEventCompletionChecksRequired).toBe(false);
  });

  it('clears event completion checking state after the task check fails', () => {
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isSubmitting: true, isEventCompletionChecksRequired: true
    }) as CaseEditComponent;

    component.onTaskCheckFailed();

    expect(component.isSubmitting).toBe(false);
    expect(component.isEventCompletionChecksRequired).toBe(false);
  });

  it('navigates to the case tasks tab when completion checks reject the event', () => {
    const navigate = vi.fn();
    const submit = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { navigate }, caseDetails: { case_type: { jurisdiction: { id: 'J' }, id: 'T' } }
    }) as CaseEditComponent;

    component.onEventCanBeCompleted({
      eventCanBeCompleted: false, caseDetails: { case_id: 'case-2' } as never,
      eventTrigger: {} as never, form: {} as never, submit
    });

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/J/T/case-2'], { fragment: 'Tasks' });
    expect(submit).not.toHaveBeenCalled();
  });
});

describe('Case edit task completion delivery contract', () => {
  function submitEvent(task: { id: string; case_id: string } | null, completeTask: boolean, assignNeeded: string) {
    const taskContext = task ? { client_context: { user_task: { task_data: task, complete_task: completeTask } } } : null;
    const sessionStorageService = {
      getItem: vi.fn((key: string) => key === CaseEditComponent.CLIENT_CONTEXT
        ? taskContext ? JSON.stringify(taskContext) : null
        : key === 'assignNeeded' ? assignNeeded : null),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    const workAllocationService = {
      assignAndCompleteTask: vi.fn(() => of(true)),
      completeTask: vi.fn(() => of(true))
    };
    const caseDetails = { case_id: 'case-1' };
    const eventTrigger = { name: 'Edit' };
    const response = { id: 'case-1', jurisdiction: 'J', case_type: 'T', callback_response_status: 'CALLBACK_COMPLETED' };
    const submitted = vi.fn();
    const abstractConfig = { logMessage: vi.fn() };
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      sessionStorageService,
      workAllocationService,
      caseDetails,
      eventTrigger,
      abstractConfig,
      loadingService: { register: vi.fn(() => 'spinner'), unregister: vi.fn() },
      generateCaseEventData: vi.fn(() => ({ data: {}, event: { id: 'edit' } })),
      caseNotifier: { removeCachedCase: vi.fn() },
      submitted: { emit: submitted },
      isCaseFlagSubmission: false
    }) as CaseEditComponent;
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('edit') }) });
    const submit = vi.fn(() => of(response));

    component.onEventCanBeCompleted({ eventTrigger, eventCanBeCompleted: true, caseDetails, form, submit } as never);

    return { component, sessionStorageService, workAllocationService, submitted, abstractConfig };
  }

  it('skips completion and clears context when the session task belongs to a different case', () => {
    const { sessionStorageService, workAllocationService, submitted } = submitEvent(
      { id: 'task-1', case_id: 'case-other' }, true, 'true'
    );

    expect(workAllocationService.assignAndCompleteTask).not.toHaveBeenCalled();
    expect(workAllocationService.completeTask).not.toHaveBeenCalled();
    expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(submitted).toHaveBeenCalledOnce();
  });

  it('assigns and completes a matching task when reassignment is required', () => {
    const { workAllocationService, submitted } = submitEvent({ id: 'task-1', case_id: 'case-1' }, true, 'true');

    expect(workAllocationService.assignAndCompleteTask).toHaveBeenCalledExactlyOnceWith('task-1', 'Edit');
    expect(workAllocationService.completeTask).not.toHaveBeenCalled();
    expect(submitted).toHaveBeenCalledOnce();
  });

  it('completes a matching task directly when reassignment is not required', () => {
    const { workAllocationService, submitted } = submitEvent({ id: 'task-1', case_id: 'case-1' }, true, 'false');

    expect(workAllocationService.completeTask).toHaveBeenCalledExactlyOnceWith('task-1', 'Edit');
    expect(workAllocationService.assignAndCompleteTask).not.toHaveBeenCalled();
    expect(submitted).toHaveBeenCalledOnce();
  });

  it('does not complete a task that is not marked for completion', () => {
    const { workAllocationService, submitted, abstractConfig } = submitEvent({ id: 'task-1', case_id: 'case-1' }, false, 'true');

    expect(workAllocationService.assignAndCompleteTask).not.toHaveBeenCalled();
    expect(workAllocationService.completeTask).not.toHaveBeenCalled();
    expect(abstractConfig.logMessage).toHaveBeenCalledWith(expect.stringContaining('no task to complete'));
    expect(submitted).toHaveBeenCalledOnce();
  });

  it('maps a rejected event submission to field errors and keeps task context for retry', () => {
    const failure = { details: { field_errors: [{ id: 'answer', message: 'Invalid answer' }] } };
    const form = new FormGroup({ data: new FormGroup({ answer: new FormControl('bad') }), event: new FormGroup({ id: new FormControl('Edit') }) });
    const sessionStorageService = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };
    const loadingService = { register: vi.fn(() => 'submission'), unregister: vi.fn() };
    const formValueService = {
      sanitiseDynamicLists: vi.fn(), sanitise: vi.fn((value: object) => value), clearNonCaseFields: vi.fn(),
      removeNullLabels: vi.fn(), removeEmptyDocuments: vi.fn(), removeEmptyCollectionsWithMinValidation: vi.fn(),
      repopulateFormDataFromCaseFieldValues: vi.fn(), populateLinkedCasesDetailsFromCaseFields: vi.fn(),
      removeCaseFieldsOfType: vi.fn(), removeUnnecessaryFields: vi.fn()
    };
    const mapFieldErrors = vi.fn();
    const callbackErrors = { next: vi.fn() };
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isSubmitting: true, isCaseFlagSubmission: false, validPageList: [], ignoreWarning: false,
      eventTrigger: { case_fields: [], event_token: 'event-token', name: 'Edit' },
      caseDetails: { case_id: 'case-1', case_type: { id: 'T', jurisdiction: { id: 'J' } } },
      sessionStorageService, loadingService, formValueService,
      validPageListCaseFieldsService: { deleteNonValidatedFields: vi.fn(), validPageListCaseFields: vi.fn(() => []) },
      abstractConfig: { logMessage: vi.fn() }, callbackErrorsSubject: callbackErrors,
      formErrorService: { mapFieldErrors }, workAllocationService: { completeTask: vi.fn() },
      caseNotifier: { removeCachedCase: vi.fn() }
    }) as CaseEditComponent;
    const submit = vi.fn(() => throwError(() => failure));

    component.onEventCanBeCompleted({
      eventTrigger: component.eventTrigger, eventCanBeCompleted: true,
      caseDetails: component.caseDetails, form, submit
    } as never);

    expect(submit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      data: { answer: 'bad' }, event: { id: 'Edit' }, event_token: 'event-token', ignore_warning: false
    }));
    expect(component.error).toBe(failure);
    expect(mapFieldErrors).toHaveBeenCalledExactlyOnceWith(failure.details.field_errors, form.controls.data, 'validation');
    expect(callbackErrors.next).toHaveBeenCalledExactlyOnceWith(failure);
    expect(component.isSubmitting).toBe(false);
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('submission');
    expect(sessionStorageService.removeItem).not.toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(sessionStorageService.removeItem).not.toHaveBeenCalledWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
  });
});
