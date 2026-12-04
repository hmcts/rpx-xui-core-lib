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
