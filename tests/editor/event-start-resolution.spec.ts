import { ActivatedRouteSnapshot } from '@angular/router';
import { firstValueFrom, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MultipleTasksExistComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, CaseNotifier, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EventTasksResolverService } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/resolvers/event-tasks-resolver.service';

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

describe('Multiple tasks page spinner contracts', () => {
  function createComponent(hasSpinner: boolean) {
    const loading = {
      hasSharedSpinner: vi.fn(() => hasSpinner),
      unregisterSharedSpinner: vi.fn()
    };
    const route = {
      snapshot: {
        data: { case: { case_id: 'case-1', case_type: { id: 'Asylum', jurisdiction: { id: 'IA' } } } }
      }
    };
    const component = new MultipleTasksExistComponent(
      route as never,
      loading as unknown as LoadingService
    );
    return { component, loading };
  }

  it('uses the resolved case identity on the error page', () => {
    const { component } = createComponent(false);
    expect([component.jurisdiction, component.caseType, component.caseId]).toEqual(['IA', 'Asylum', 'case-1']);
  });

  it('unregisters the shared spinner when one is active', () => {
    const { component, loading } = createComponent(true);
    component.ngOnInit();
    expect(loading.hasSharedSpinner).toHaveBeenCalledOnce();
    expect(loading.unregisterSharedSpinner).toHaveBeenCalledOnce();
  });

  it('does not unregister a spinner when none is active', () => {
    const { component, loading } = createComponent(false);
    component.ngOnInit();
    expect(loading.hasSharedSpinner).toHaveBeenCalledOnce();
    expect(loading.unregisterSharedSpinner).not.toHaveBeenCalled();
  });
});
