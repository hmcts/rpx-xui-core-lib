import { AbstractControl, FormArray, FormControl, FormGroup } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEventTrigger, CaseField, FieldType, FieldsUtils, ShowCondition, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldsPurger } from '../../projects/core-lib/case/editor-source/lib/shared/services/fields/fields.purger';
import { Wizard } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/wizard.model';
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
    const firstPage = vi.fn(() => ({ id: 'start' }));
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { firstPage },
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      eventTrigger: {}, form: new FormGroup({}), router: { navigate }, route: {}
    }) as CaseEditComponent;

    await component.first();

    expect(firstPage).toHaveBeenCalledExactlyOnceWith('visible');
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
    const hasPreviousPage = vi.fn(() => true);
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      wizard: { hasPreviousPage }, eventTrigger: {}, form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      cancelled: { emit }, router: { navigate }, route: {}
    }) as CaseEditComponent;

    expect(component.hasPrevious('current')).toBe(true);
    expect(hasPreviousPage).toHaveBeenCalledExactlyOnceWith('current', 'visible');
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

  it('keeps an ordinary event page in place when there is no saved refresh', () => {
    const navigate = vi.fn();
    const navigateByUrl = vi.fn();
    const removeItem = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isPageRefreshed: false,
      initialUrl: null,
      isRefreshModalVisible: false,
      router: { url: '/cases/CASE-8/event/edit/description', navigate, navigateByUrl },
      sessionStorageService: { removeItem }
    }) as CaseEditComponent;

    expect(component.checkPageRefresh()).toBe(false);
    expect(component.isRefreshModalVisible).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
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
    const confirm = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { navigate }, caseDetails: { case_type: { jurisdiction: { id: 'J' }, id: 'T' } },
      isCaseFlagSubmission: true, isLinkedCasesSubmission: true, confirm
    }) as CaseEditComponent;

    component.onEventCanBeCompleted({
      eventCanBeCompleted: false, caseDetails: { case_id: 'case-2' } as never,
      eventTrigger: {} as never, form: {} as never, submit
    });

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/J/T/case-2'], { fragment: 'Tasks' });
    expect(submit).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('Case edit task completion delivery contract', () => {
  function submitEvent(
    task: { id: string; case_id: string } | null,
    completeTask: boolean,
    assignNeeded: string,
    isCaseFlagSubmission = false
  ) {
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
    const response = {
      id: 'case-1',
      jurisdiction: 'J',
      case_type: 'T',
      callback_response_status: 'CALLBACK_COMPLETED',
      after_submit_callback_response: isCaseFlagSubmission ? { confirmation_header: 'Flag saved' } : undefined
    };
    const submitted = vi.fn();
    const abstractConfig = { logMessage: vi.fn() };
    const confirm = vi.fn().mockResolvedValue(true);
    const caseFlagStateService = { resetInitialCaseFlags: vi.fn() };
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
      isCaseFlagSubmission,
      caseFlagStateService,
      confirm
    }) as CaseEditComponent;
    const form = new FormGroup({ event: new FormGroup({ id: new FormControl('edit') }) });
    const submit = vi.fn(() => of(response));

    component.onEventCanBeCompleted({ eventTrigger, eventCanBeCompleted: true, caseDetails, form, submit } as never);

    return { component, sessionStorageService, workAllocationService, submitted, abstractConfig, submit, caseFlagStateService, confirm };
  }

  it('skips completion and clears context when the session task belongs to a different case', () => {
    const { sessionStorageService, workAllocationService, submitted, abstractConfig, submit } = submitEvent(
      { id: 'task-1', case_id: 'case-other' }, true, 'true'
    );

    expect(submit).toHaveBeenCalledOnce();
    expect(workAllocationService.assignAndCompleteTask).not.toHaveBeenCalled();
    expect(workAllocationService.completeTask).not.toHaveBeenCalled();
    expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(submitted).toHaveBeenCalledOnce();
    expect(abstractConfig.logMessage).toHaveBeenCalledWith(
      'postCompleteTaskIfRequired: task in session storage with taskId task-1 has caseId: case-other which does not match case details case id case-1, NOT completing task and clearing client context'
    );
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

  const caseFlagTaskOutcomes: {
    outcome: string;
    assignNeeded: 'true' | 'false';
    complete: boolean;
    assignCalls: [taskId: string, eventName: string][];
    completeCalls: [taskId: string, eventName: string][];
    diagnostic: string;
  }[] = [
    {
      outcome: 'assigns and completes a matching task',
      assignNeeded: 'true',
      complete: true,
      assignCalls: [['task-1', 'Edit']],
      completeCalls: [],
      diagnostic: 'postCompleteTaskIfRequired with assignNeeded: taskId task-1 and event name Edit'
    },
    {
      outcome: 'completes a matching task directly',
      assignNeeded: 'false',
      complete: true,
      assignCalls: [],
      completeCalls: [['task-1', 'Edit']],
      diagnostic: 'postCompleteTaskIfRequired: taskId task-1 and event name Edit'
    },
    {
      outcome: 'leaves an opted-out task untouched',
      assignNeeded: 'false',
      complete: false,
      assignCalls: [],
      completeCalls: [],
      diagnostic: 'postCompleteTaskIfRequired: no task to complete for event name Edit and caseId case-1'
    }
  ];

  for (const { outcome, assignNeeded, complete, assignCalls, completeCalls, diagnostic } of caseFlagTaskOutcomes) {
    it(`${outcome} when submitting Case Flags`, () => {
      const { workAllocationService, submit, caseFlagStateService, confirm, abstractConfig } = submitEvent(
        { id: 'task-1', case_id: 'case-1' }, complete, assignNeeded, true
      );

      expect(submit).toHaveBeenCalledOnce();
      expect(workAllocationService.assignAndCompleteTask.mock.calls).toEqual(assignCalls);
      expect(workAllocationService.completeTask.mock.calls).toEqual(completeCalls);
      expect(caseFlagStateService.resetInitialCaseFlags).toHaveBeenCalledOnce();
      expect(confirm).toHaveBeenCalledOnce();
      expect(abstractConfig.logMessage).toHaveBeenCalledWith(diagnostic);
    });
  }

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
    const caseFlagStateService = { resetInitialCaseFlags: vi.fn() };
    const confirm = vi.fn();
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      isSubmitting: true, isCaseFlagSubmission: true, isLinkedCasesSubmission: true, validPageList: [], ignoreWarning: false,
      eventTrigger: { case_fields: [], event_token: 'event-token', name: 'Edit' },
      caseDetails: { case_id: 'case-1', case_type: { id: 'T', jurisdiction: { id: 'J' } } },
      sessionStorageService, loadingService, formValueService,
      validPageListCaseFieldsService: { deleteNonValidatedFields: vi.fn(), validPageListCaseFields: vi.fn(() => []) },
      abstractConfig: { logMessage: vi.fn() }, callbackErrorsSubject: callbackErrors,
      formErrorService: { mapFieldErrors }, workAllocationService: { completeTask: vi.fn() }, caseFlagStateService, confirm,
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
    expect(confirm).not.toHaveBeenCalled();
    expect(caseFlagStateService.resetInitialCaseFlags).not.toHaveBeenCalled();
    expect(component.isSubmitting).toBe(false);
    expect(loadingService.unregister).toHaveBeenCalledExactlyOnceWith('submission');
    expect(sessionStorageService.removeItem).not.toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(sessionStorageService.removeItem).not.toHaveBeenCalledWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
  });
});

type HiddenFieldShape = 'simple' | 'complex' | 'collection';
type NavigationDirection = 'next' | 'previous';

function caseField(id: string, type = 'Text', retainHiddenValue = false): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    display_context: 'READONLY',
    retain_hidden_value: retainHiddenValue,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: [] })
  });
}

function wizardPage(id: string, order: number, fields: CaseField[] = [], showCondition?: string): WizardPage {
  return Object.assign(new WizardPage(), {
    id,
    order,
    case_fields: fields,
    wizard_page_fields: fields.map(field => Object.assign(new WizardPageField(), { case_field_id: field.id })),
    show_condition: showCondition,
    parsedShowCondition: ShowCondition.getInstance(showCondition)
  });
}

function hiddenFieldScenario(shape: HiddenFieldShape): { fields: CaseField[]; form: FormGroup; expected: object } {
  if (shape === 'simple') {
    const lastName = caseField('PersonLastName');
    const address = caseField('Address', 'Text', true);
    return {
      fields: [lastName, address],
      form: new FormGroup({ data: new FormGroup({ PersonFirstName: new FormControl('Other'), PersonLastName: new FormControl('Smith'), Address: new FormControl('Some street') }) }),
      expected: { PersonFirstName: 'Other', Address: 'Some street' }
    };
  }

  if (shape === 'complex') {
    const middleName = caseField('PersonMiddleName');
    const lastName = caseField('PersonLastName', 'Complex', true);
    lastName.field_type.complex_fields = [middleName];
    const addressLine = caseField('AddressLine1');
    const address = caseField('Address', 'Complex');
    address.field_type.complex_fields = [addressLine];
    return {
      fields: [lastName, address],
      form: new FormGroup({ data: new FormGroup({
        PersonFirstName: new FormControl('Other'),
        PersonLastName: new FormGroup({ PersonMiddleName: new FormControl('John') }),
        Address: new FormGroup({ AddressLine1: new FormControl('Street') })
      }) }),
      expected: { PersonFirstName: 'Other', PersonLastName: { PersonMiddleName: null } }
    };
  }

  const middleName = caseField('PersonMiddleName');
  const lastName = caseField('PersonLastNameCollection', 'Collection', true);
  lastName.field_type.collection_field_type = Object.assign(new FieldType(), {
    id: 'PersonName', type: 'Complex', complex_fields: [middleName]
  });
  const addressLine = caseField('AddressLine1');
  const address = caseField('AddressCollection', 'Collection');
  address.field_type.collection_field_type = Object.assign(new FieldType(), {
    id: 'AddressDetails', type: 'Complex', complex_fields: [addressLine]
  });
  return {
    fields: [lastName, address],
    form: new FormGroup({ data: new FormGroup({
      PersonFirstName: new FormControl('Other'),
      PersonLastNameCollection: new FormArray([new FormGroup({ id: new FormControl('row-1'), value: new FormGroup({ PersonMiddleName: new FormControl('John') }) })]),
      AddressCollection: new FormArray([new FormGroup({ id: new FormControl('row-2'), value: new FormGroup({ AddressLine1: new FormControl('Street') }) })])
    }) }),
    expected: { PersonFirstName: 'Other', PersonLastNameCollection: [{ id: 'row-1', value: { PersonMiddleName: null } }] }
  };
}

async function navigateWithRealHiddenFieldPurger(direction: NavigationDirection, shape: HiddenFieldShape): Promise<void> {
  const scenario = hiddenFieldScenario(shape);
  const firstName = caseField('PersonFirstName');
  const currentPage = wizardPage('current', direction === 'next' ? 1 : 3, [firstName]);
  const hiddenPage = wizardPage('conditional', 2, scenario.fields, 'PersonFirstName="John"');
  const surroundingPage = wizardPage(direction === 'next' ? 'next-visible' : 'previous-visible', direction === 'next' ? 3 : 1);
  const pages = direction === 'next'
    ? [currentPage, hiddenPage, surroundingPage]
    : [surroundingPage, hiddenPage, currentPage];
  const wizard = new Wizard(pages);
  const eventTrigger = Object.assign(new CaseEventTrigger(), {
    case_fields: [firstName, ...scenario.fields],
    show_summary: true
  });
  const route = {};
  const navigate = vi.fn().mockResolvedValue(true);
  const router = { url: '/cases/CASE-8/event/Update', navigate };
  const fieldsUtils = new FieldsUtils();
  const component = Object.assign(Object.create(CaseEditComponent.prototype), {
    wizard,
    eventTrigger,
    form: scenario.form,
    fieldsUtils,
    fieldsPurger: new FieldsPurger(fieldsUtils),
    registrarService: { reset: vi.fn() },
    router,
    route,
    navigationOrigin: 'worklist',
    sessionStorageService: { getItem: vi.fn(() => null), setItem: vi.fn() }
  }) as CaseEditComponent;

  await component[direction]('current');

  expect(scenario.form.getRawValue()).toEqual({ data: scenario.expected });
  expect(navigate).toHaveBeenCalledExactlyOnceWith(
    [direction === 'next' ? 'next-visible' : 'previous-visible'],
    { queryParams: { origin: 'worklist' }, relativeTo: route }
  );
}

describe('CaseEdit navigation with real hidden-field purging', () => {
  it('purges hidden simple fields and retains the flagged value on Next', async () => {
    await navigateWithRealHiddenFieldPurger('next', 'simple');
  });

  it('clears hidden Complex descendants while keeping the flagged parent on Next', async () => {
    await navigateWithRealHiddenFieldPurger('next', 'complex');
  });

  it('purges hidden Complex Collection fields while retaining row identity on Next', async () => {
    await navigateWithRealHiddenFieldPurger('next', 'collection');
  });

  it('purges hidden simple fields and retains the flagged value on Back', async () => {
    await navigateWithRealHiddenFieldPurger('previous', 'simple');
  });

  it('clears hidden Complex descendants while keeping the flagged parent on Back', async () => {
    await navigateWithRealHiddenFieldPurger('previous', 'complex');
  });

  it('purges hidden Complex Collection fields while retaining row identity on Back', async () => {
    await navigateWithRealHiddenFieldPurger('previous', 'collection');
  });

  it('preserves hidden READONLY and visible field values on Next', async () => {
    await navigateWithReadonlyHiddenField('next');
  });

  it('preserves hidden READONLY and visible field values on Back', async () => {
    await navigateWithReadonlyHiddenField('previous');
  });

  it('preserves values on both sides when the next page condition is met', async () => {
    await navigateWithVisibleConditionalPage('next');
  });

  it('preserves values on both sides when the previous page condition is met', async () => {
    await navigateWithVisibleConditionalPage('previous');
  });

  it('keeps retained Complex data when its parent FormGroup cannot be resolved on Next', async () => {
    await navigateWithMissingRetainedParent('complex', 'next');
  });

  it('keeps retained Collection data when its parent FormArray cannot be resolved on Next', async () => {
    await navigateWithMissingRetainedParent('collection', 'next');
  });

  it('keeps retained Complex data when its parent FormGroup cannot be resolved on Back', async () => {
    await navigateWithMissingRetainedParent('complex', 'previous');
  });

  it('keeps retained Collection data when its parent FormArray cannot be resolved on Back', async () => {
    await navigateWithMissingRetainedParent('collection', 'previous');
  });
});

async function navigateWithVisibleConditionalPage(direction: NavigationDirection): Promise<void> {
  const choice = caseField('PersonFirstName');
  const lastName = caseField('PersonLastName');
  const address = caseField('Address');
  const fields = [choice, lastName, address];
  const current = wizardPage('current', direction === 'next' ? 1 : 2, [choice]);
  const adjacent = wizardPage('conditional', direction === 'next' ? 2 : 1, [lastName, address], 'PersonFirstName="John"');
  const wizard = new Wizard([current, adjacent]);
  const eventTrigger = Object.assign(new CaseEventTrigger(), { case_fields: fields, show_summary: true });
  const data = new FormGroup({
    PersonFirstName: new FormControl('John'), PersonLastName: new FormControl('Smith'), Address: new FormControl('Some street')
  });
  const form = new FormGroup({ data });
  const expected = form.getRawValue();
  const controls = { ...data.controls };
  const route = {};
  const navigate = vi.fn().mockResolvedValue(true);
  const fieldsUtils = new FieldsUtils();
  const component = Object.assign(Object.create(CaseEditComponent.prototype), {
    wizard, eventTrigger, form, fieldsUtils, fieldsPurger: new FieldsPurger(fieldsUtils),
    registrarService: { reset: vi.fn() }, router: { url: '/cases/CASE-8/event/Update', navigate },
    route, navigationOrigin: 'worklist', sessionStorageService: { getItem: vi.fn(() => 'saved-url'), setItem: vi.fn() }
  }) as CaseEditComponent;

  await component[direction]('current');

  expect(navigate).toHaveBeenCalledExactlyOnceWith(['conditional'], { queryParams: { origin: 'worklist' }, relativeTo: route });
  expect(form.getRawValue()).toEqual(expected);
  expect(data.controls.PersonFirstName).toBe(controls.PersonFirstName);
  expect(data.controls.PersonLastName).toBe(controls.PersonLastName);
  expect(data.controls.Address).toBe(controls.Address);
}

async function navigateWithReadonlyHiddenField(direction: NavigationDirection): Promise<void> {
  const suppliedValues = [
    new FormControl('server value'),
    new FormGroup({ PersonMiddleName: new FormControl('John') }),
    new FormArray([new FormGroup({ PersonMiddleName: new FormControl('John') })])
  ];
  for (const value of suppliedValues) {
    await navigateWithReadonlyFieldValue(direction, value);
  }
}

async function navigateWithReadonlyFieldValue(direction: NavigationDirection, retainedValue: AbstractControl): Promise<void> {
  const choice = caseField('Choice');
  const hiddenReadonly = caseField('HiddenReadonly');
  hiddenReadonly.display_context = 'READONLY';
  hiddenReadonly.show_condition = 'Choice="Yes"';
  const visible = caseField('Visible');
  const fields = [choice, hiddenReadonly, visible];
  const current = wizardPage('current', direction === 'next' ? 1 : 3, fields);
  const adjacent = wizardPage(direction === 'next' ? 'next' : 'previous', direction === 'next' ? 3 : 1);
  const wizard = new Wizard(direction === 'next' ? [current, adjacent] : [adjacent, current]);
  const eventTrigger = Object.assign(new CaseEventTrigger(), { case_fields: fields, show_summary: true });
  const form = new FormGroup({ data: new FormGroup({
    Choice: new FormControl('No'), HiddenReadonly: retainedValue, Visible: new FormControl('visible value')
  }) });
  const expectedValue: unknown = structuredClone(retainedValue.getRawValue());
  const route = {};
  const navigate = vi.fn().mockResolvedValue(true);
  const fieldsUtils = new FieldsUtils();
  const component = Object.assign(Object.create(CaseEditComponent.prototype), {
    wizard, eventTrigger, form, fieldsUtils, fieldsPurger: new FieldsPurger(fieldsUtils),
    registrarService: { reset: vi.fn() }, router: { url: '/cases/CASE-8/event/Update', navigate },
    route, navigationOrigin: 'worklist', sessionStorageService: { getItem: vi.fn(() => 'saved-url'), setItem: vi.fn() }
  }) as CaseEditComponent;

  await component[direction]('current');

  expect(form.controls.data.get('HiddenReadonly')).toBe(retainedValue);
  expect(form.getRawValue()).toEqual({ data: { Choice: 'No', HiddenReadonly: expectedValue, Visible: 'visible value' } });
  expect(navigate).toHaveBeenCalledExactlyOnceWith(
    [direction === 'next' ? 'next' : 'previous'], { queryParams: { origin: 'worklist' }, relativeTo: route }
  );
}

async function navigateWithMissingRetainedParent(shape: 'complex' | 'collection', direction: NavigationDirection): Promise<void> {
  const choice = caseField('Choice');
  const middleName = caseField('PersonMiddleName');
  const field = caseField(shape === 'complex' ? 'PersonLastName' : 'PersonLastNameCollection', shape === 'complex' ? 'Complex' : 'Collection', true);
  if (shape === 'complex') {
    field.field_type.complex_fields = [middleName];
  } else {
    field.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'PersonName', type: 'Complex', complex_fields: [middleName]
    });
  }
  const hidden = wizardPage('hidden', 2, [field], 'Choice="Yes"');
  const current = wizardPage('current', direction === 'next' ? 1 : 3, [choice]);
  const adjacent = wizardPage(direction === 'next' ? 'next' : 'previous', direction === 'next' ? 3 : 1);
  const wizard = new Wizard(direction === 'next' ? [current, hidden, adjacent] : [adjacent, hidden, current]);
  const eventTrigger = Object.assign(new CaseEventTrigger(), { case_fields: [choice, field], show_summary: true });
  const wrongParentValue = shape === 'complex'
    ? { PersonFamilyName: { PersonMiddleName: 'John' } }
    : { AddressList: [{ id: 'row-1', value: { AddressLine1: 'Street' } }] };
  const data = new FormGroup({ Choice: new FormControl('No') } as Record<string, AbstractControl>);
  if (shape === 'complex') {
    data.addControl('PersonFamilyName', new FormGroup({ PersonMiddleName: new FormControl('John') }));
  } else {
    data.addControl('AddressList', new FormArray([new FormGroup({
      id: new FormControl('row-1'), value: new FormGroup({ AddressLine1: new FormControl('Street') })
    })]));
  }
  const form = new FormGroup({ data });
  const route = {};
  const navigate = vi.fn().mockResolvedValue(true);
  const fieldsUtils = new FieldsUtils();
  const fieldsPurger = new FieldsPurger(fieldsUtils);
  const deleteFieldValue = vi.spyOn(fieldsPurger, 'deleteFieldValue');
  const component = Object.assign(Object.create(CaseEditComponent.prototype), {
    wizard, eventTrigger, form, fieldsUtils, fieldsPurger, registrarService: { reset: vi.fn() },
    router: { url: '/cases/CASE-8/event/Update', navigate }, route, navigationOrigin: 'worklist',
    sessionStorageService: { getItem: vi.fn(() => 'saved-url'), setItem: vi.fn() }
  }) as CaseEditComponent;

  await component[direction]('current');

  expect(deleteFieldValue).not.toHaveBeenCalled();
  expect(form.getRawValue().data).toMatchObject(wrongParentValue);
  expect(navigate).toHaveBeenCalledExactlyOnceWith(
    [direction === 'next' ? 'next' : 'previous'], { queryParams: { origin: 'worklist' }, relativeTo: route }
  );
}
