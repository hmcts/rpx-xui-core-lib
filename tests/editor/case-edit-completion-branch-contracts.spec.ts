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
