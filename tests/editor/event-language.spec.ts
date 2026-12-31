import { ActivatedRouteSnapshot } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { EventStartGuard } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-guard/event-start.guard';
import { EventStartStateMachineService } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/services/event-start-state-machine.service';
import { ReadCookieService } from '../../projects/core-lib/case/editor-source/lib/shared/services/cookie/read-cookie-service';

const caseDetails = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };
const task = { id: 'task-1', assignee: 'user', task_state: 'assigned', jurisdiction: 'J', case_type_id: 'T', case_id: '101' };

function storage() {
  const values = new Map([['userDetails', JSON.stringify({ id: 'user' })]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe('Event language cookie and task context', () => {
  it('returns an empty string for an absent document or preference cookie', () => {
    expect(new ReadCookieService().getCookie('exui-preferred-language')).toBe('');
    expect(new ReadCookieService({ cookie: 'exui-preferred-language-other=cy' }).getCookie('exui-preferred-language')).toBe('');
    expect(new ReadCookieService({ cookie: '' }).getCookie('exui-preferred-language')).toBe('');
  });

  it('keeps the raw value after the first equals sign and matches the exact cookie name', async () => {
    const cookie = new ReadCookieService({ cookie: 'preference-old=cy; preference=value=a==;other=x' });
    expect(cookie.getCookie('preference')).toBe('value=a==');
    expect(cookie.getCookie('other')).toBe('x');

    const key = 'exui-preferred-language';
    await assertTaskLanguage(key + '=cy=invalid', 'en');
    await assertTaskLanguage(key + '=fr; ' + key + '=cy', 'en');
    await assertTaskLanguage(key + '=cy; ' + key + '=en', 'cy');
    await assertTaskLanguage(key + '= cy ', 'cy');
  });

  it.each([
    { label: 'an absent preference', cookie: 'other=cy', language: 'en' },
    { label: 'an empty preference', cookie: 'exui-preferred-language=', language: 'en' },
    { label: 'an explicit Welsh preference', cookie: 'exui-preferred-language=cy', language: 'cy' },
  ])('retains the assigned task and language in both event-start paths with $label', ({ cookie, language }) =>
    assertTaskLanguage(cookie, language));

  async function assertTaskLanguage(cookie: string, language: string) {
    const cookies = new ReadCookieService({ cookie });
    const guardStorage = storage();
    const fsmStorage = storage();
    const config = { logMessage: vi.fn() };
    const router = { getCurrentNavigation: (): null => null, navigate: vi.fn().mockResolvedValue(true) };
    const guard = new EventStartGuard(...[
      { getTasksByCaseIdAndEventId: () => of({ tasks: [task], task_required_for_event: false }) },
      router, guardStorage, config, cookies, { caseView: of(caseDetails) },
    ] as unknown as ConstructorParameters<typeof EventStartGuard>);
    const route = { params: { cid: '101', eid: 'edit' }, queryParams: { tid: task.id } };
    const activation = guard.canActivate(route as unknown as ActivatedRouteSnapshot);
    expect(JSON.parse(guardStorage.getItem('clientContext')).client_context.user_language).toEqual({ language });
    await expect(firstValueFrom(activation)).resolves.toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();

    const fsm = new EventStartStateMachineService(config as unknown as ConstructorParameters<typeof EventStartStateMachineService>[0]);
    const context = {
      tasks: [task], caseId: '101', eventId: 'edit', taskId: task.id,
      router, route, sessionStorageService: fsmStorage, cookieService: cookies,
    } as unknown as Parameters<typeof fsm.initialiseStateMachine>[0];
    const machine = fsm.initialiseStateMachine(context);
    fsm.createStates(machine);
    fsm.addTransitions();
    fsm.startStateMachine(machine);
    expect(machine.isComplete).toBe(true);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/J/T/101/trigger/edit'], { relativeTo: route });

    for (const session of [guardStorage, fsmStorage]) {
      expect(JSON.parse(session.getItem('clientContext'))).toEqual({
        client_context: { user_task: { task_data: task, complete_task: true }, user_language: { language } },
      });
      expect(JSON.parse(session.getItem('taskEventCompletionInfo'))).toEqual({
        caseId: '101', eventId: 'edit', userId: 'user', taskId: task.id, createdTimestamp: expect.any(Number),
      });
    }
  }
});
