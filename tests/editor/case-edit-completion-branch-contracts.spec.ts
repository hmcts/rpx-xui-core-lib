import { FormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';

export const registered = true;

function storageWithTask(task: object) {
  const context = { client_context: { user_task: { task_data: task }, language: 'en' } };
  const removeItem = vi.fn();
  const setItem = vi.fn((_key: string, value: string) => Object.assign(context, JSON.parse(value)));
  return {
    context,
    removeItem,
    setItem,
    sessionStorageService: {
      getItem: vi.fn(() => JSON.stringify(context)), setItem, removeItem
    }
  };
}

function editor(sessionStorageService: ReturnType<typeof storageWithTask>['sessionStorageService']) {
  return Object.assign(Object.create(CaseEditComponent.prototype), {
    sessionStorageService,
    abstractConfig: { logMessage: vi.fn() }
  }) as CaseEditComponent;
}

describe('Case edit task completion boundary contracts', () => {
  it('does not match when no task is present', () => {
    const getItem = vi.fn();
    const setItem = vi.fn();
    const removeItem = vi.fn();
    const component = editor({ getItem, setItem, removeItem } as never);

    expect(component.taskExistsForThisEvent(
      null as never, null,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1' } as never
    )).toBe(false);

    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });

  it('does not match a task from another case', () => {
    const task = { id: 'task-1', case_id: 'case-other', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never, null,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1' } as never
    )).toBe(false);

    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('discards an unrelated task but preserves client language when its description does not identify this event', () => {
    const task = { id: 'task-1', case_id: 'case-1', description: 'Review the application' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never, null,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(false);

    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.CLIENT_CONTEXT, expect.any(String));
    expect(storage.context.client_context.user_task).toBeUndefined();
    expect(storage.context.client_context.language).toBe('en');
  });

  it('retains a matching task when completion metadata refers to another task id', () => {
    const task = { id: 'task-current', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-previous', caseId: 'case-1', eventId: 'event-1', userId: 'user-1', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(true);

    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.context.client_context.user_task.task_data).toEqual(task);
  });

  it('matches a task when completion metadata matches its task, event, and user', () => {
    const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-1', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1' } as never
    )).toBe(true);

    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.context.client_context.user_task.task_data).toEqual(task);
  });

  it('retains the current task when different-event metadata belongs to another task id', () => {
    const task = { id: 'task-current', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-previous', caseId: 'case-1', eventId: 'event-old', userId: 'user-1', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(true);

    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.context.client_context.user_task.task_data).toEqual(task);
  });

  it('clears completion metadata from a different event while preserving client language', () => {
    const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-1', caseId: 'case-1', eventId: 'event-old', userId: 'user-1', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(false);

    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.CLIENT_CONTEXT, expect.any(String));
    expect(storage.context.client_context.user_task).toBeUndefined();
    expect(storage.context.client_context.language).toBe('en');
  });

  it('clears completion metadata owned by a different user while preserving client language', () => {
    const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      { taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-old', createdTimestamp: Date.now() } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(false);

    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.CLIENT_CONTEXT, expect.any(String));
    expect(storage.context.client_context.user_task).toBeUndefined();
    expect(storage.context.client_context.language).toBe('en');
  });

  it('retains a matching task exactly at the 24-hour completion boundary', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    try {
      const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
      const storage = storageWithTask(task);
      const component = editor(storage.sessionStorageService);

      expect(component.taskExistsForThisEvent(
        task as never,
        { taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-1', createdTimestamp: now.getTime() - 24 * 60 * 60 * 1000 } as never,
        { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
      )).toBe(true);

      expect(storage.removeItem).not.toHaveBeenCalled();
      expect(storage.context.client_context.user_task.task_data).toEqual(task);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retains a matching task with completion metadata from two hours ago', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    try {
      const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
      const storage = storageWithTask(task);
      const component = editor(storage.sessionStorageService);

      expect(component.taskExistsForThisEvent(
        task as never,
        { taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-1', createdTimestamp: now.getTime() - 2 * 60 * 60 * 1000 } as never,
        { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
      )).toBe(true);

      expect(storage.removeItem).not.toHaveBeenCalled();
      expect(storage.context.client_context.user_task.task_data).toEqual(task);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears task and completion context when the completion record is older than one day', () => {
    const task = { id: 'task-1', case_id: 'case-1', description: 'Review event-1' };
    const storage = storageWithTask(task);
    const component = editor(storage.sessionStorageService);

    expect(component.taskExistsForThisEvent(
      task as never,
      {
        taskId: 'task-1', caseId: 'case-1', eventId: 'event-1', userId: 'user-1',
        createdTimestamp: Date.now() - (25 * 60 * 60 * 1000)
      } as never,
      { eventId: 'event-1', caseId: 'case-1', userId: 'user-1', assignNeeded: 'false' } as never
    )).toBe(false);

    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
    expect(storage.context.client_context.user_task).toBeUndefined();
    expect(storage.context.client_context.language).toBe('en');
  });

  it('routes a final page to the submit screen when the summary is enabled', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      router: { url: '/cases/CASE-1/event/details', navigate },
      sessionStorageService: { getItem: vi.fn(() => 'event-url'), setItem: vi.fn() },
      fieldsPurger: { clearHiddenFields: vi.fn() },
      wizard: { nextPage: vi.fn(() => undefined) },
      eventTrigger: { show_summary: true },
      form: new FormGroup({}),
      fieldsUtils: { buildCanShowPredicate: vi.fn(() => 'visible') },
      navigationOrigin: 'case-view', registrarService: { reset: vi.fn() }, route: {}
    }) as CaseEditComponent;

    await component.next('details');

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['submit'], {
      queryParams: { origin: 'case-view' }, relativeTo: component['route']
    });
  });
});
