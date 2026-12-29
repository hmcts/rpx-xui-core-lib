import { ActivatedRouteSnapshot } from '@angular/router';
import { firstValueFrom, of, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { EventStartGuard } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-guard/event-start.guard';
import { EVENT_START_FIRST_PAGE_REDIRECT } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-utils/case-edit.utils';

export const registered = true;

const caseDetails = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };
const route = { params: { cid: '101', eid: 'edit' }, queryParams: {} } as unknown as ActivatedRouteSnapshot;

function storage(user: object = { id: 'user' }) {
  const values = new Map([["userDetails", JSON.stringify(user)] ]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

function createGuard(options: {
  caseView?: Observable<unknown>;
  fetchAndRefresh?: (caseId: string) => Observable<unknown>;
  getTasks?: (...args: string[]) => Observable<unknown>;
  navigation?: object | null;
  url?: string;
  session?: ReturnType<typeof storage>;
  cookie?: string;
} = {}) {
  const session = options.session ?? storage();
  const router = {
    url: options.url ?? '/cases/case-details/J/T/101/trigger/edit',
    getCurrentNavigation: () => options.navigation ?? null,
    navigate: vi.fn(),
  };
  const notifier = {
    caseView: options.caseView ?? of(caseDetails),
    fetchAndRefresh: options.fetchAndRefresh ?? vi.fn(() => of(caseDetails)),
  };
  const work = { getTasksByCaseIdAndEventId: options.getTasks ?? vi.fn(() => of({ task_required_for_event: false, tasks: [] })) };
  const config = { logMessage: vi.fn() };
  const cookies = { getCookie: () => options.cookie ?? '' };
  const guard = new EventStartGuard(...[
    work, router, session, config, cookies, notifier,
  ] as unknown as ConstructorParameters<typeof EventStartGuard>);
  return { guard, router, session, notifier, work };
}

describe('EventStartGuard branch contracts', () => {
  it('skips a duplicate work-allocation request after the first-page redirect', async () => {
    const getTasks = vi.fn(() => of({ task_required_for_event: false, tasks: [] }));
    const { guard, work } = createGuard({
      getTasks,
      navigation: { extras: { state: { [EVENT_START_FIRST_PAGE_REDIRECT]: true } } },
    });

    await expect(firstValueFrom(guard.canActivate(route))).resolves.toBe(true);
    expect(work.getTasksByCaseIdAndEventId).not.toHaveBeenCalled();
  });

  it('fetches missing case details and adds the preferred language to existing client context', async () => {
    const session = storage({ uid: 'user' });
    session.setItem(CaseEditComponent.CLIENT_CONTEXT, JSON.stringify({ client_context: { user_task: { complete_task: true } } }));
    const fetchAndRefresh = vi.fn(() => of(caseDetails));
    const getTasks = vi.fn(() => of({ task_required_for_event: false, tasks: [] }));
    const { guard, work } = createGuard({ caseView: of(null), fetchAndRefresh, getTasks, session, cookie: 'cy' });

    await expect(firstValueFrom(guard.canActivate(route))).resolves.toBe(true);
    expect(fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('101');
    expect(work.getTasksByCaseIdAndEventId).toHaveBeenCalledExactlyOnceWith('edit', '101', 'T', 'J');
    expect(JSON.parse(session.getItem(CaseEditComponent.CLIENT_CONTEXT)!)).toEqual({
      client_context: { user_task: { complete_task: true }, user_language: { language: 'cy' } },
    });
  });

  it('redirects when an event-required task starts outside the event-start route', async () => {
    const getTasks = vi.fn(() => of({ task_required_for_event: true, tasks: [] }));
    const { guard, router } = createGuard({ getTasks });

    await expect(firstValueFrom(guard.canActivate(route))).resolves.toBe(false);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(
      ['/cases/case-details/J/T/101/event-start'],
      { queryParams: { caseId: '101', eventId: 'edit', taskId: undefined } },
    );
  });

  it('allows a repeated guard activation on the event-start route without navigating again', async () => {
    const getTasks = vi.fn(() => of({ task_required_for_event: true, tasks: [] }));
    const { guard, router } = createGuard({ url: '/cases/case-details/J/T/101/event-start', getTasks });

    await expect(firstValueFrom(guard.canActivate(route))).resolves.toBe(true);

    expect(getTasks).toHaveBeenCalledExactlyOnceWith('edit', '101', 'T', 'J');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('blocks ambiguous unselected tasks and routes to the multiple-tasks page', () => {
    const { guard, router } = createGuard();
    const tasks = ['task-1', 'task-2'].map(id => ({
      id, assignee: 'user', task_state: 'assigned', jurisdiction: 'J', case_type_id: 'T', case_id: '101',
    }));

    expect(guard.checkTaskInEventNotRequired({ tasks } as never, '101', '', 'edit', 'user')).toBe(false);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/J/T/101/multiple-tasks-exist']);
  });

  it.each([
    { name: 'missing storage', value: null },
    { name: 'invalid JSON', value: '{' },
  ])('does not claim another user task when userDetails is $name', async ({ value }) => {
    const session = storage();
    if (value === null) session.removeItem('userDetails');
    else session.setItem('userDetails', value);
    const getTasks = vi.fn(() => of({
      task_required_for_event: false,
      tasks: [{ id: 'other-task', assignee: 'another-user', task_state: 'assigned' }],
    }));
    const { guard, router } = createGuard({ session, getTasks });

    await expect(firstValueFrom(guard.canActivate(route))).resolves.toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(session.getItem(CaseEditComponent.TASK_EVENT_COMPLETION_INFO)).toBeNull();
    expect(JSON.parse(session.getItem(CaseEditComponent.CLIENT_CONTEXT)!)).toEqual({
      client_context: { user_language: { language: 'en' } },
    });
  });
});
