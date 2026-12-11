import { EventEmitter } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { EventCompletionStateMachineService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/event-completion-state-machine.service';
import { EventCompletionTaskStates } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/event-completion-task-states.model';
import type { EventCompletionStateMachineContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/event-completion-state-machine-context.model';

export const registered = true;

const currentTask: { id: string; assignee: string | null; task_state: string } = {
  id: 'task-1', assignee: 'user-1', task_state: 'assigned'
};

function runCheck(options: {
  response?: unknown;
  fails?: boolean;
  failure?: unknown;
  assignNeeded?: string;
  sessionTask?: unknown;
  task?: unknown;
} = {}) {
  const values = new Map<string, string>();
  if (options.assignNeeded) values.set('assignNeeded', options.assignNeeded);
  if (options.sessionTask !== undefined) {
    values.set('clientContext', JSON.stringify({ client_context: { user_task: { task_data: options.sessionTask } } }));
  }
  const sessionStorageService = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const component = {
    eventCanBeCompleted: new EventEmitter<boolean>(),
    taskCheckFailed: new EventEmitter<void>(),
    setTaskState: vi.fn(),
  };
  const canComplete: boolean[] = [];
  const failed = vi.fn();
  component.eventCanBeCompleted.subscribe(value => canComplete.push(value));
  component.taskCheckFailed.subscribe(failed);
  const alerts = { setPreserveAlerts: vi.fn(), warning: vi.fn(), error: vi.fn() };
  const response = options.fails ? throwError(() => options.failure ?? new Error('task lookup failed')) : of(options.response);
  const service = new EventCompletionStateMachineService({ logMessage: vi.fn() } as never);
  const context = {
    task: options.task ?? currentTask,
    caseId: '101',
    eventId: 'edit',
    reassignedTask: null,
    router: {} as never,
    route: {} as never,
    sessionStorageService,
    workAllocationService: { getTask: vi.fn(() => response) } as never,
    alertService: alerts as never,
    canBeCompleted: false,
    component,
  } as unknown as EventCompletionStateMachineContext;
  const machine = service.initialiseStateMachine(context);
  service.createStates(machine);
  service.addTransitions();
  service.startStateMachine(machine);
  return { machine, component, canComplete, failed, alerts, values, context };
}

describe('Event completion state-machine branch contracts', () => {
  it('creates the six pinned Toolkit event-completion state identifiers', () => {
    const service = new EventCompletionStateMachineService({ logMessage: vi.fn() } as never);
    const machine = service.initialiseStateMachine({} as never);
    service.createStates(machine);

    expect([
      service.stateCheckTasksCanBeCompleted.id,
      service.stateCompleteEventAndTask.id,
      service.stateTaskCompletedOrCancelled.id,
      service.stateTaskAssignedToAnotherUser.id,
      service.stateTaskUnassigned.id,
      service.stateFinal.id,
    ]).toEqual([
      'check-tasks-can-be-completed',
      'complete-event-and-task',
      'task-completed-or-cancelled',
      'task-assigned-to-another-user',
      'task-unassigned',
      'final',
    ]);
  });

  it.each(['completed', 'cancelled', 'terminated'])(
    'routes a %s task to the cancelled-task state without permitting completion', taskState => {
      const { machine, component, canComplete } = runCheck({ response: { task: { ...currentTask, task_state: taskState } } });

      expect(machine.isComplete).toBe(true);
      expect(component.setTaskState).toHaveBeenCalledExactlyOnceWith(EventCompletionTaskStates.TaskCancelled);
      expect(canComplete).toEqual([]);
    }
  );

  it('allows the existing assignee and unknown task states to continue when the session still owns a task', () => {
    for (const response of [
      { task: { ...currentTask, task_state: 'assigned' } },
      { task: { ...currentTask, task_state: 'created' } },
    ]) {
      const { machine, canComplete, values, alerts } = runCheck({ response, sessionTask: currentTask });

      expect(machine.isComplete).toBe(true);
      expect(canComplete).toEqual([true]);
      expect(values.get('assignNeeded')).toBe('false');
      expect(alerts.warning).not.toHaveBeenCalled();
    }
  });

  it('allows an unassigned task with task data in client context and records assignment needed', () => {
    const unassignedTask: typeof currentTask = { ...currentTask, assignee: null, task_state: 'unassigned' };
    const { machine, canComplete, values, context, alerts } = runCheck({
      response: { task: unassignedTask },
      assignNeeded: 'false',
      sessionTask: unassignedTask,
      task: unassignedTask,
    });

    expect(machine.isComplete).toBe(true);
    expect(canComplete).toEqual([true]);
    expect(values.get('assignNeeded')).toBe('true');
    expect(context.workAllocationService.getTask).toHaveBeenCalledOnce();
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it('routes a reassigned task to its warning state unless the user explicitly overrides assignment', () => {
    const reassigned = { task: { ...currentTask, assignee: 'user-2', task_state: 'assigned' } };
    const normal = runCheck({ response: reassigned });
    expect(normal.machine.isComplete).toBe(true);
    expect(normal.component.setTaskState).toHaveBeenCalledExactlyOnceWith(EventCompletionTaskStates.TaskReassigned);
    expect(normal.context.reassignedTask).toEqual(reassigned.task);

    const override = runCheck({ response: reassigned, assignNeeded: 'true - override', sessionTask: currentTask });
    expect(override.machine.isComplete).toBe(true);
    expect(override.canComplete).toEqual([true]);
    expect(override.values.get('assignNeeded')).toBe('true');
  });

  it.each([
    ['a missing task response', { response: { task: null } }],
    ['a response without task state', { response: { task: { id: currentTask.id } } }],
    ['a definitive not-found response', { fails: true, failure: new HttpErrorResponse({ status: 404 }) }],
  ] as const)('offers explicit continue when task completion is unavailable from %s', (_reason, options) => {
    const { machine, component, canComplete, failed, alerts, context } = runCheck(options);

    expect(machine.isComplete).toBe(true);
    expect(component.setTaskState).toHaveBeenCalledExactlyOnceWith(EventCompletionTaskStates.TaskCancelled);
    expect(canComplete).toEqual([]);
    expect(failed).not.toHaveBeenCalled();
    expect(context.taskStatusUnavailable).toBe(true);
    expect(alerts.error).not.toHaveBeenCalled();
    expect(alerts.warning).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'Unauthorized'],
    [403, 'Forbidden'],
    [503, 'Service Unavailable'],
  ])('keeps HTTP %s lookup failures retryable instead of silently bypassing task checks', (status, statusText) => {
    const error = new HttpErrorResponse({ status, statusText });
    const { machine, failed, alerts, canComplete } = runCheck({ fails: true, failure: error });

    expect(machine.isComplete).toBe(true);
    expect(failed).toHaveBeenCalledOnce();
    expect(canComplete).toEqual([]);
    expect(alerts.error).toHaveBeenCalledExactlyOnceWith({ phrase: `Http failure response for (unknown url): ${status} ${statusText}` });
  });

  it('keeps a non-HTTP lookup failure retryable', () => {
    const { machine, failed, alerts, canComplete } = runCheck({ fails: true });

    expect(machine.isComplete).toBe(true);
    expect(failed).toHaveBeenCalledOnce();
    expect(canComplete).toEqual([]);
    expect(alerts.error).toHaveBeenCalledExactlyOnceWith({ phrase: 'task lookup failed' });
  });

  it('does not allow assigned or unassigned transitions when the client context has no task', () => {
    for (const taskState of ['assigned', 'unassigned']) {
      const response = { task: { ...currentTask, task_state: taskState } };
      const { machine, canComplete, values, alerts } = runCheck({ response });

      expect(machine.isComplete).toBe(true);
      expect(canComplete).toEqual([false]);
      expect(values.has('assignNeeded')).toBe(false);
      expect(alerts.warning).toHaveBeenCalledOnce();
      expect(alerts.setPreserveAlerts).toHaveBeenCalledOnce();
    }
  });
});
