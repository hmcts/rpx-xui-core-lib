import { BehaviorSubject, firstValueFrom, of, Subject } from 'rxjs';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { CurrentUserService, USER_INFO_SESSION_KEY } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { UserDetails, UserInfo } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

function storage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); })
  };
}

function user(id = 'user-1'): UserInfo {
  return { id, forename: 'Ada', surname: 'Lovelace', email: 'ada@example.com', active: true, roles: ['caseworker'] };
}

beforeEach(() => CurrentUserService.resetUserDetails());

describe('CurrentUserService Toolkit session contract', () => {
  it('changes the non-secret transient generation on token replacement and reset', () => {
    const session = storage();
    CurrentUserService.writeUserInfo(session, { ...user(), token: 'Bearer first' });
    const first = CurrentUserService.getTransientGeneration(session);
    expect(first).toBeGreaterThan(0);
    CurrentUserService.writeUserInfo(session, { ...user(), token: 'Bearer second' });
    const second = CurrentUserService.getTransientGeneration(session);
    expect(second).toBeGreaterThan(first as number);
    expect(session.values.get(USER_INFO_SESSION_KEY)).not.toContain('Bearer first');
    expect(session.values.get(USER_INFO_SESSION_KEY)).not.toContain('Bearer second');
    CurrentUserService.resetUserDetails(session);
    expect(CurrentUserService.getTransientGeneration(session)).toBeNull();
    CurrentUserService.writeUserInfo(session, { ...user('user-2'), token: 'Bearer third' });
    expect(CurrentUserService.getTransientGeneration(session)).toBeGreaterThan(second as number);
  });

  it('reads the legacy userDetails key and rejects absent, malformed and non-object values', () => {
    const session = storage();
    const service = new CurrentUserService(session as never);
    session.values.set(USER_INFO_SESSION_KEY, JSON.stringify(user()));
    expect(service.getUserInfo()).toEqual(user());
    expect(session.getItem).toHaveBeenCalledWith(USER_INFO_SESSION_KEY);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      for (const value of [null, '{bad', 'null', '[]', '"text"']) {
        if (value === null) session.values.delete(USER_INFO_SESSION_KEY);
        else session.values.set(USER_INFO_SESSION_KEY, value);
        expect(service.getUserInfo()).toBeNull();
      }
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'safeJsonParse failed to parse JSON.' }));
    } finally {
      consoleError.mockRestore();
    }
  });

  it('writes safe identity data under the legacy key and validates stored JSON', () => {
    const session = storage();
    const service = new CurrentUserService(session as never);
    service.setUserInfo(user());
    expect(session.setItem).toHaveBeenCalledWith(USER_INFO_SESSION_KEY, JSON.stringify(user()));
    session.values.set(USER_INFO_SESSION_KEY, '{bad');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(CurrentUserService.isStoredUserInfoValid(session)).toBe(false);
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'safeJsonParse failed to parse JSON.' }));
    } finally {
      consoleError.mockRestore();
    }
    session.values.delete(USER_INFO_SESSION_KEY);
    expect(CurrentUserService.isStoredUserInfoValid(session)).toBe(true);
  });

  it('keeps sensitive identity fields out of storage and binds transient token to the current user', () => {
    const session = storage();
    const info = { ...user(), token: 'Bearer secret', iss: 'issuer', ssoProvider: 'provider', sub: 'subject', subname: 'subject name' };
    CurrentUserService.writeUserInfo(session, info);
    expect(JSON.parse(session.values.get(USER_INFO_SESSION_KEY)!)).toEqual(user());
    expect(info.token).toBe('Bearer secret');
    expect(CurrentUserService.getTransientToken(session)).toBe('Bearer secret');
    session.values.set(USER_INFO_SESSION_KEY, JSON.stringify(user('another-user')));
    expect(CurrentUserService.getTransientToken(session)).toBeNull();
  });

  it('preserves assignments and timeout without persisting the bearer token', () => {
    const session = storage();
    const details: UserDetails = {
      userInfo: { ...user('user-2'), token: 'Bearer secret' },
      canShareCases: true,
      sessionTimeout: { idleModalDisplayTime: 10, totalIdleTime: 30 },
      roleAssignmentInfo: [{ jurisdiction: 'IA', isCaseAllocator: true }]
    };
    CurrentUserService.setUserDetails(session, details);
    const stored = session.values.get(USER_INFO_SESSION_KEY)!;
    expect(JSON.parse(stored).roleAssignmentInfo).toEqual(details.roleAssignmentInfo);
    expect(CurrentUserService.readUserInfo(session)).toEqual(user('user-2'));
    expect(CurrentUserService.readUserDetails(session)).toEqual({ ...details, userInfo: user('user-2') });
    expect(stored).not.toContain('Bearer secret');
  });

  it('does not share a transient token with another storage instance for the same user ID', () => {
    const first = storage();
    const second = storage();
    CurrentUserService.writeUserInfo(first, { ...user(), token: 'Bearer first' });
    second.values.set(USER_INFO_SESSION_KEY, JSON.stringify(user()));
    expect(CurrentUserService.getTransientToken(first)).toBe('Bearer first');
    expect(CurrentUserService.getTransientToken(second)).toBeNull();
    CurrentUserService.writeUserInfo(second, { ...user(), token: 'Bearer second' });
    expect(CurrentUserService.getTransientToken(first)).toBe('Bearer first');
    expect(CurrentUserService.getTransientToken(second)).toBe('Bearer second');
  });

  it('clears only the requested storage owner during a scoped reset', () => {
    const first = storage();
    const second = storage();
    CurrentUserService.writeUserInfo(first, { ...user(), token: 'Bearer first' });
    CurrentUserService.writeUserInfo(second, { ...user(), token: 'Bearer second' });
    CurrentUserService.resetUserDetails(first);
    expect(CurrentUserService.getTransientToken(first)).toBeNull();
    expect(CurrentUserService.getTransientToken(second)).toBe('Bearer second');
  });

  it('does not retain a new transient token when storage rejects the write', () => {
    const session = storage();
    CurrentUserService.writeUserInfo(session, { ...user(), token: 'Bearer previous' });
    expect(CurrentUserService.getTransientToken(session)).toBe('Bearer previous');
    session.setItem.mockImplementation(() => { throw new Error('storage unavailable'); });
    expect(() => CurrentUserService.writeUserInfo(session, { ...user(), token: 'Bearer replacement' })).toThrow('storage unavailable');
    expect(CurrentUserService.getTransientToken(session)).toBeNull();
  });

  it('never returns sensitive fields from a legacy persisted session record', () => {
    const session = storage();
    session.values.set(USER_INFO_SESSION_KEY, JSON.stringify({
      ...user(), token: 'Bearer legacy', iss: 'issuer', ssoProvider: 'provider', sub: 'subject', subname: 'subject name',
      roleAssignmentInfo: [{ jurisdiction: 'IA', isCaseAllocator: true }]
    }));
    expect(CurrentUserService.readUserInfo(session)).toEqual(user());
    expect(new CurrentUserService(session as never).getUserInfo()).toEqual(user());
    expect(CurrentUserService.getTransientToken(session)).toBeNull();
  });

  it('scrubs legacy stored credentials without losing role assignments', () => {
    const session = storage();
    session.values.set(USER_INFO_SESSION_KEY, JSON.stringify({
      ...user(), token: 'Bearer old', sub: 'legacy-subject', roleAssignmentInfo: [{ jurisdiction: 'IA', isCaseAllocator: true }]
    }));
    CurrentUserService.scrubStoredUserInfo(session);
    const stored = JSON.parse(session.values.get(USER_INFO_SESSION_KEY)!);
    expect(stored).toEqual({ ...user(), roleAssignmentInfo: [{ jurisdiction: 'IA', isCaseAllocator: true }] });
    expect(JSON.stringify(stored)).not.toContain('Bearer old');
  });

  it('returns a safe empty details record before any store response is loaded', () => {
    expect(CurrentUserService.readUserDetails(storage())).toEqual({
      canShareCases: false,
      sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 },
      userInfo: null
    });
  });

  it('prefers id, falls back to uid, and handles missing identity', () => {
    const session = storage();
    session.values.set(USER_INFO_SESSION_KEY, '{"id":"id-1","uid":"uid-1"}');
    expect(CurrentUserService.readUserId(session)).toBe('id-1');
    session.values.set(USER_INFO_SESSION_KEY, '{"uid":"uid-1"}');
    expect(CurrentUserService.readUserId(session)).toBe('uid-1');
    session.values.delete(USER_INFO_SESSION_KEY);
    expect(CurrentUserService.readUserId(session)).toBeNull();
  });

  it('exposes the full store response and its UserInfo separately', async () => {
    const session = storage();
    const details: UserDetails = { userInfo: user(), canShareCases: false, sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 } };
    const service = new CurrentUserService(session as never, of(details));
    expect(await firstValueFrom(service.getUserDetails())).toBe(details);
    expect(await firstValueFrom(service.getUserInfo$())).toBe(details.userInfo);
  });

  it('accepts selectors over primitive store state', async () => {
    const details: UserDetails = { userInfo: user(), canShareCases: false, sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 } };
    const selected = await firstValueFrom(CurrentUserService.selectUserDetails<number>(
      new BehaviorSubject(7), state => state === 7 ? details : { ...details, userInfo: null }
    ));

    expect(selected).toBe(details);
  });

  it('preserves selector-only store adapters', async () => {
    const details: UserDetails = { userInfo: user(), canShareCases: false, sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 } };
    const store = {
      select: <Selected>(selector: (state: number) => Selected) => of(selector(7))
    };

    const selected = await firstValueFrom(CurrentUserService.selectUserDetails<number>(
      store, state => state === 7 ? details : { ...details, userInfo: null }
    ));

    expect(selected).toBe(details);
  });

  it('preserves a consumer-owned details shape with a nullable field', async () => {
    type ConsumerUserDetails = Omit<UserDetails, 'roleAssignmentInfo'> & {
      roleAssignmentInfo?: UserDetails['roleAssignmentInfo'] | null;
    };
    type ConsumerState = { userDetails: ConsumerUserDetails };
    const details: ConsumerUserDetails = {
      userInfo: user(),
      canShareCases: false,
      sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 },
      roleAssignmentInfo: null
    };
    const state: ConsumerState = { userDetails: details };
    const selectDetails = (currentState: ConsumerState): ConsumerUserDetails => currentState.userDetails;

    const selected = await firstValueFrom(CurrentUserService.selectUserDetails<ConsumerState, ConsumerUserDetails>(of(state), selectDetails));
    const consumerRoleAssignments: ConsumerUserDetails['roleAssignmentInfo'] = selected.roleAssignmentInfo;

    expect(consumerRoleAssignments).toBeNull();
    expect(selected).toBe(details);
  });

  it('suppresses repeated selected references while preserving distinct consumer-owned results', () => {
    type ConsumerDetails = UserDetails & { extension: string };
    type ConsumerState = { current: ConsumerDetails };
    const first: ConsumerDetails = {
      userInfo: user(),
      canShareCases: false,
      sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 },
      extension: 'first'
    };
    const second: ConsumerDetails = { ...first, extension: 'second' };
    const state$ = new Subject<ConsumerState>();
    const emitted: ConsumerDetails[] = [];
    const subscription = CurrentUserService.selectUserDetails<ConsumerState, ConsumerDetails>(state$, state => state.current)
      .subscribe(value => emitted.push(value));

    state$.next({ current: first });
    state$.next({ current: first });
    state$.next({ current: second });
    subscription.unsubscribe();

    expect(emitted).toEqual([first, second]);
    expect(emitted[0]).toBe(first);
    expect(emitted[1]).toBe(second);
  });
});
