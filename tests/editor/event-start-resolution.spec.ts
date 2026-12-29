import { ActivatedRouteSnapshot } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MultipleTasksExistComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, CaseNotifier, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EventTasksResolverService } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/resolvers/event-tasks-resolver.service';
import { EventStartGuard } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-guard/event-start.guard';
import { EventStartStateMachineService } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/services/event-start-state-machine.service';
import { EventStartStates } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/models';

function resolverRoute(query: Record<string, string>): ActivatedRouteSnapshot {
  return {
    queryParamMap: { get: (key: string) => query[key] ?? null }
  } as unknown as ActivatedRouteSnapshot;
}

describe('Event tasks resolver contracts', () => {
  it('maps the current case and event response to its task list', async () => {
    const caseView = new Subject<object | null>();
    const tasks = [{ id: 'task-1' }];
    const workAllocation = { getTasksByCaseIdAndEventId: vi.fn(() => of({ task_required_for_event: true, tasks })) };
    const config = { logMessage: vi.fn() };
    const resolver = new EventTasksResolverService(
      workAllocation as never,
      config as unknown as AbstractAppConfig,
      { caseView: caseView.asObservable() } as unknown as CaseNotifier
    );
    caseView.next({ case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } });

    await expect(firstValueFrom(resolver.resolve(resolverRoute({ eventId: 'edit', caseId: 'case-1' }))))
      .resolves.toEqual(tasks);
    expect(workAllocation.getTasksByCaseIdAndEventId).toHaveBeenCalledExactlyOnceWith('edit', 'case-1', 'Asylum', 'IA');
    expect(config.logMessage).not.toHaveBeenCalled();
  });

  it('logs and skips lookup when the current case details are unavailable', () => {
    const caseView = new Subject<object | null>();
    const workAllocation = { getTasksByCaseIdAndEventId: vi.fn() };
    const config = { logMessage: vi.fn() };
    const resolver = new EventTasksResolverService(
      workAllocation as never,
      config as unknown as AbstractAppConfig,
      { caseView: caseView.asObservable() } as unknown as CaseNotifier
    );
    caseView.next(null);

    expect(resolver.resolve(resolverRoute({ eventId: 'edit', caseId: 'case-1' }))).toBeUndefined();
    expect(workAllocation.getTasksByCaseIdAndEventId).not.toHaveBeenCalled();
    expect(config.logMessage).toHaveBeenCalledExactlyOnceWith(
      'EventTasksResolverService: caseInfo details not available in session storage for case-1'
    );
  });
});

describe('Event start guard case identity', () => {
  it('loads case details when the notifier still contains a different case', async () => {
    const oldCase = { case_id: 'old-case', case_type: { id: 'OldType', jurisdiction: { id: 'OldJurisdiction' } } };
    const newCase = { case_id: 'new-case', case_type: { id: 'NewType', jurisdiction: { id: 'NewJurisdiction' } } };
    const caseView = new BehaviorSubject(oldCase);
    const caseNotifier = {
      caseView: caseView.asObservable(),
      fetchAndRefresh: vi.fn(() => of(newCase))
    };
    const workAllocation = { getTasksByCaseIdAndEventId: vi.fn(() => of({ task_required_for_event: false, tasks: [] })) };
    const router = { url: '/cases/case-details/NewJurisdiction/NewType/new-case', navigate: vi.fn(), getCurrentNavigation: (): null => null };
    const sessionStorage = {
      getItem: vi.fn((key: string) => key === 'userDetails' ? JSON.stringify({ id: 'user-1' }) : null),
      setItem: vi.fn(), removeItem: vi.fn()
    };
    const guard = new EventStartGuard(
      workAllocation as never, router as never, sessionStorage as never,
      { logMessage: vi.fn() } as never, { getCookie: () => 'en' } as never, caseNotifier as never
    );

    await expect(firstValueFrom(guard.canActivate({
      params: { cid: 'new-case', eid: 'edit' }, queryParams: {}
    } as never))).resolves.toBe(true);

    expect(caseNotifier.fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('new-case');
    expect(workAllocation.getTasksByCaseIdAndEventId).toHaveBeenCalledExactlyOnceWith(
      'edit', 'new-case', 'NewType', 'NewJurisdiction'
    );
  });

  it('rejects activation when refreshed case details are unavailable', async () => {
    const oldCase = { case_id: 'old-case', case_type: { id: 'OldType', jurisdiction: { id: 'OldJurisdiction' } } };
    const caseNotifier = {
      caseView: of(oldCase),
      fetchAndRefresh: vi.fn(() => of(null))
    };
    const workAllocation = { getTasksByCaseIdAndEventId: vi.fn() };
    const router = { url: '/cases/case-details/NewJurisdiction/NewType/new-case', navigate: vi.fn(), getCurrentNavigation: (): null => null };
    const sessionStorage = {
      getItem: vi.fn((key: string) => key === 'userDetails' ? JSON.stringify({ id: 'user-1' }) : null),
      setItem: vi.fn(), removeItem: vi.fn()
    };
    const guard = new EventStartGuard(
      workAllocation as never, router as never, sessionStorage as never,
      { logMessage: vi.fn() } as never, { getCookie: () => 'en' } as never, caseNotifier as never
    );

    await expect(firstValueFrom(guard.canActivate({
      params: { cid: 'new-case', eid: 'edit' }, queryParams: {}
    } as never))).resolves.toBe(false);

    expect(caseNotifier.fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('new-case');
    expect(workAllocation.getTasksByCaseIdAndEventId).not.toHaveBeenCalled();
  });
});

describe('Multiple tasks page', () => {
  function createComponent() {
    const loading = {
      hasSharedSpinner: vi.fn(() => true),
      unregisterSharedSpinner: vi.fn()
    };
    const route = {
      snapshot: {
        data: { case: { case_id: 'case-1', case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } } }
      }
    };
    const component = new MultipleTasksExistComponent(route as never, loading as unknown as LoadingService);
    return { component, loading };
  }

  it('uses resolved case identity without clearing a shared spinner from another owner', () => {
    const { component, loading } = createComponent();
    expect([component.jurisdiction, component.caseType, component.caseId]).toEqual(['IA', 'Asylum', 'case-1']);
    expect(loading.unregisterSharedSpinner).not.toHaveBeenCalled();
  });
});

describe('No-task event navigation fallback', () => {
  it.each<{ tasks: unknown[] | undefined }>([{ tasks: undefined }, { tasks: [] }])('uses resolved case metadata when tasks are $tasks', ({ tasks }) => {
    const service = new EventStartStateMachineService({} as never);
    const state = { trigger: vi.fn() };
    const navigate = vi.fn();
    const route = {
      snapshot: { data: { case: { case_type: { id: 'Civil', jurisdiction: { id: 'IA' } } } } }
    };

    service.entryActionForStateNoTask(state as never, {
      tasks,
      caseId: 'case-1',
      route,
      router: { navigate }
    } as never);

    expect(state.trigger).toHaveBeenCalledWith(EventStartStates.FINAL);
    expect(navigate).toHaveBeenCalledWith(
      ['/cases/case-details/IA/Civil/case-1/no-tasks-available'], { relativeTo: route }
    );
  });
});

describe('Event-start task routing parity', () => {
  type Context = Parameters<EventStartStateMachineService['initialiseStateMachine']>[0];
  type Task = Context['tasks'][number];

  function task(id: string, assignee: string | null): Task {
    return { id, assignee, task_state: assignee ? 'assigned' : 'unassigned',
      jurisdiction: 'IA', case_type_id: 'Asylum', case_id: 'case-1' } as Task;
  }

  function run(tasks: Task[], taskId: string | null, user: { id?: string; uid?: string }, language: string | null) {
    const session = new Map([['userDetails', JSON.stringify(user)], ['unrelated', 'keep']]);
    const storage = {
      getItem: vi.fn((key: string) => session.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => { session.set(key, value); }),
      removeItem: vi.fn()
    };
    const route = { snapshot: { data: { case: { case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } } } } };
    const navigate = vi.fn();
    const context = { tasks, taskId, caseId: 'case-1', eventId: 'edit', router: { navigate }, route,
      sessionStorageService: storage, cookieService: { getCookie: () => language } } as unknown as Context;
    const service = new EventStartStateMachineService({ logMessage: vi.fn() } as never);
    const machine = service.initialiseStateMachine(context);
    service.createStates(machine);
    service.addTransitions();
    service.startStateMachine(machine);
    expect(machine.currentState.id).toBe(EventStartStates.FINAL);
    expect(session.get('unrelated')).toBe('keep');
    expect(session.get('userDetails')).toBe(JSON.stringify(user));
    expect(storage.removeItem).not.toHaveBeenCalled();
    return { context, session, storage, navigate, route };
  }

  for (const scenario of [
    { name: 'task tab selects its owned task among multiple assignments', selectedId: 'second',
      user: { id: 'user-1' }, language: 'cy', expectedLanguage: 'cy',
      tasks: [task('first', 'user-1'), task('second', 'user-1')] },
    { name: 'event dropdown selects the only owned task', selectedId: null,
      user: { id: 'user-1' }, language: null, expectedLanguage: 'en',
      tasks: [task('other', 'other-user'), task('second', 'user-1'), task('unassigned', null)] },
    { name: 'legacy uid retains ownership and language', selectedId: 'second',
      user: { uid: 'user-1' }, language: 'cy', expectedLanguage: 'cy',
      tasks: [task('second', 'user-1')] }
  ]) {
    it(scenario.name, () => {
      const { tasks, selectedId, user, language, expectedLanguage } = scenario;
      const before = Date.now();
      const { context, session, storage, navigate, route } = run(tasks, selectedId, user, language);
      const selected = tasks.find(item => item.id === 'second');
      expect(context.selectedTask).toBe(selected);
      expect(navigate).toHaveBeenCalledExactlyOnceWith(
        ['/cases/case-details/IA/Asylum/case-1/trigger/edit'], { relativeTo: route }
      );
      expect(storage.setItem.mock.calls.map(([key]) => key)).toEqual(['taskEventCompletionInfo', 'clientContext']);
      const completion = JSON.parse(session.get('taskEventCompletionInfo'));
      expect(completion).toEqual({ caseId: 'case-1', eventId: 'edit', userId: 'user-1',
        taskId: 'second', createdTimestamp: expect.any(Number) });
      expect(completion.createdTimestamp).toBeGreaterThanOrEqual(before);
      expect(completion.createdTimestamp).toBeLessThanOrEqual(Date.now());
      expect(JSON.parse(session.get('clientContext'))).toEqual({ client_context: {
        user_task: { task_data: selected, complete_task: true },
        user_language: { language: expectedLanguage }
      } });
    });
  }

  for (const scenario of [
    { name: 'unassigned task cannot start an event', tasks: [task('one', null)], suffix: 'task-unassigned' },
    { name: 'another user assignment cannot start an event', tasks: [task('one', 'other-user')], suffix: 'task-assigned' },
    { name: 'ambiguous owned tasks require explicit selection', tasks: [task('one', 'user-1'), task('two', 'user-1')],
      suffix: 'multiple-tasks-exist' }
  ]) {
    it(scenario.name, () => {
      const { tasks, suffix } = scenario;
      const { context, session, storage, navigate, route } = run(tasks, null, { id: 'user-1' }, 'en');
      expect(context.selectedTask).toBeUndefined();
      const options = suffix === 'multiple-tasks-exist' ? { relativeTo: route } : {
        queryParams: suffix === 'task-assigned' ? tasks[0] : {}, relativeTo: route
      };
      expect(navigate).toHaveBeenCalledExactlyOnceWith(
        [`/cases/case-details/IA/Asylum/case-1/${suffix}`], options
      );
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(session.has('clientContext')).toBe(false);
      expect(session.has('taskEventCompletionInfo')).toBe(false);
    });
  }

  it.each([
    { name: 'missing storage', value: null },
    { name: 'invalid JSON', value: '{' },
  ])('routes an assigned task safely when userDetails is $name', ({ value }) => {
    const session = new Map<string, string>();
    if (value !== null) session.set('userDetails', value);
    const storage = {
      getItem: vi.fn((key: string) => session.get(key) ?? null),
      setItem: vi.fn((key: string, stored: string) => { session.set(key, stored); }),
      removeItem: vi.fn()
    };
    const route = { snapshot: { data: { case: { case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } } } } };
    const navigate = vi.fn();
    const tasks = [task('owned-by-someone-else', 'another-user')];
    const context = { tasks, taskId: null, caseId: 'case-1', eventId: 'edit', router: { navigate }, route,
      sessionStorageService: storage, cookieService: { getCookie: () => 'en' } } as unknown as Context;
    const service = new EventStartStateMachineService({ logMessage: vi.fn() } as never);
    const machine = service.initialiseStateMachine(context);
    service.createStates(machine);
    service.addTransitions();
    service.startStateMachine(machine);

    expect(machine.currentState.id).toBe(EventStartStates.FINAL);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      ['/cases/case-details/IA/Asylum/case-1/task-assigned'], { queryParams: tasks[0], relativeTo: route }
    );
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'missing storage', value: null },
    { name: 'invalid JSON', value: '{' },
  ])('does not store task completion if userDetails becomes $name before task start', ({ value }) => {
    const session = new Map<string, string>();
    if (value !== null) session.set('userDetails', value);
    const storage = {
      getItem: vi.fn((key: string) => session.get(key) ?? null),
      setItem: vi.fn((key: string, stored: string) => { session.set(key, stored); }),
      removeItem: vi.fn()
    };
    const route = { snapshot: { data: { case: { case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } } } } };
    const navigate = vi.fn();
    const selectedTask = task('selected-task', 'user-1');
    const service = new EventStartStateMachineService({ logMessage: vi.fn() } as never);
    service.entryActionForStateOneTaskAssignedToUser({ trigger: vi.fn() } as never, {
      tasks: [selectedTask], selectedTask, taskId: null, caseId: 'case-1', eventId: 'edit',
      router: { navigate }, route, sessionStorageService: storage, cookieService: { getCookie: () => 'en' }
    } as unknown as Context);

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      ['/cases/case-details/IA/Asylum/case-1/task-assigned'], { queryParams: selectedTask, relativeTo: route }
    );
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
