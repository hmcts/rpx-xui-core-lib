import { HttpHeaders } from '@angular/common/http';
import { EMPTY, firstValueFrom, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { CurrentUserService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { USER_DETAILS } from '../../projects/core-lib/case/notifier/lib/shared/utils';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';

export const registered = true;

const activityUrl = '/activity-api';

function sessionUser(id: string, token: string) {
  return { id, token, forename: 'Synthetic', surname: 'User', email: 'synthetic@example.invalid', active: true, roles: [] as string[] };
}

function createService({
  url = activityUrl,
  userDetails = JSON.stringify({ id: 'user-1' }),
  transientToken = 'session-token',
  response = []
}: {
  url?: string;
  userDetails?: string | null;
  transientToken?: string | null;
  response?: unknown;
} = {}) {
  const http = {
    get: vi.fn().mockReturnValue(of(response)),
    post: vi.fn().mockReturnValue(of(response))
  };
  const config = { getActivityUrl: vi.fn(() => url) };
  let stored = userDetails;
  const storage = {
    getItem: vi.fn((key: string) => key === USER_DETAILS ? stored : null),
    setItem: vi.fn((key: string, value: string) => { if (key === USER_DETAILS) stored = value; })
  };
  if (transientToken) {
    CurrentUserService.writeUserInfo(storage as never, {
      id: 'user-1', token: transientToken, forename: 'Synthetic', surname: 'User',
      email: 'synthetic@example.invalid', active: true, roles: []
    });
  }
  const service = new ActivityService(http as never, config as never, storage as never);
  return { service, http, config, storage };
}

describe('ActivityService migration contract', () => {
  afterEach(() => vi.restoreAllMocks());

  it('requests activities for the supplied case through the configured URL with session options', async () => {
    const activity = { caseId: 'case-1' };
    const { service, http, config, storage } = createService({ response: [activity] });

    await expect(firstValueFrom(service.getActivities('case-1'))).resolves.toEqual([activity]);

    expect(config.getActivityUrl).toHaveBeenCalledOnce();
    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(USER_DETAILS);
    expect(http.get).toHaveBeenCalledOnce();
    const [url, options, redirectIfNotAuthorised, errorHandler] = http.get.mock.calls[0];
    expect(url).toBe(`${activityUrl}/cases/case-1/activity`);
    expect(options.withCredentials).toBe(true);
    expect(options.observe).toBe('body');
    expect(options.headers).toBeInstanceOf(HttpHeaders);
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(options.headers.get('Authorization')).toBe('session-token');
    expect(redirectIfNotAuthorised).toBe(false);
    expect(errorHandler).toEqual(expect.any(Function));
  });

  it('continues the activity request without an authorization header when session JSON is malformed', async () => {
    const { service, http } = createService({ userDetails: '{not-json', transientToken: null });
    vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});

    await expect(firstValueFrom(service.getActivities('case-2'))).resolves.toEqual([]);

    expect(http.get).toHaveBeenCalledOnce();
    const [, options] = http.get.mock.calls[0];
    expect(options.headers.get('Authorization')).toBeNull();
    expect(options.withCredentials).toBe(true);
  });

  it('does not use a token left in a legacy stored profile for authorization', async () => {
    const { service, http } = createService({
      userDetails: JSON.stringify({ id: 'user-1', token: 'legacy-stored-token' }), transientToken: null
    });

    await expect(firstValueFrom(service.getActivities('case-legacy'))).resolves.toEqual([]);

    expect(http.get.mock.calls[0][1].headers.get('Authorization')).toBeNull();
    expect(http.get.mock.calls[0][1].withCredentials).toBe(true);
  });

  it.each(['view', 'edit'])('posts the %s activity using the case URL and session options', async activityType => {
    const { service, http } = createService();

    await expect(firstValueFrom(service.postActivity('case-3', activityType))).resolves.toEqual([]);

    expect(http.post).toHaveBeenCalledOnce();
    const [url, body, options, redirectIfNotAuthorised] = http.post.mock.calls[0];
    expect(url).toBe(`${activityUrl}/cases/case-3/activity`);
    expect(body).toEqual({ activity: activityType });
    expect(options.headers.get('Authorization')).toBe('session-token');
    expect(options.withCredentials).toBe(true);
    expect(options.observe).toBe('body');
    expect(redirectIfNotAuthorised).toBe(false);
  });

  it('checks authorization once and enables activity after a successful response', () => {
    const { service, http } = createService();

    service.verifyUserIsAuthorized();
    service.verifyUserIsAuthorized();

    expect(http.get).toHaveBeenCalledOnce();
    expect(http.get.mock.calls[0][0]).toBe(`${activityUrl}/cases/0/activity`);
    expect(service.isEnabled).toBe(true);
  });

  it('does not enable activity when the configured URL is empty', () => {
    const { service, http } = createService({ url: '' });

    service.verifyUserIsAuthorized();

    expect(http.get).not.toHaveBeenCalled();
    expect(service.isEnabled).toBeFalsy();
  });

  it.each([401, 403])('keeps activity disabled when authorization returns HTTP %s', status => {
    const { service, http } = createService();
    http.get.mockReturnValue(throwError(() => ({ status })));

    service.verifyUserIsAuthorized();

    expect(service.isEnabled).toBe(false);
  });

  it('keeps activity enabled when authorization returns HTTP 400', () => {
    const { service, http } = createService();
    http.get.mockReturnValue(throwError(() => ({ status: 400 })));

    service.verifyUserIsAuthorized();

    expect(service.isEnabled).toBe(true);
  });

  it('reverifies after a denied user is replaced with an allowed user', () => {
    const { service, http, storage } = createService();
    http.get.mockReturnValueOnce(throwError(() => ({ status: 403 }))).mockReturnValueOnce(of([]));

    service.verifyUserIsAuthorized();
    expect(service.isEnabled).toBe(false);
    CurrentUserService.writeUserInfo(storage, sessionUser('user-2', 'Bearer user-2'));
    expect(service.isEnabled).toBeFalsy();
    service.verifyUserIsAuthorized();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(http.get.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer user-2');
    expect(service.isEnabled).toBe(true);
    expect(storage.getItem(USER_DETAILS)).not.toContain('Bearer user-2');
  });

  it('reverifies after an allowed user is replaced with a denied user', () => {
    const { service, http, storage } = createService();
    http.get.mockReturnValueOnce(of([])).mockReturnValueOnce(throwError(() => ({ status: 403 })));

    service.verifyUserIsAuthorized();
    expect(service.isEnabled).toBe(true);
    CurrentUserService.writeUserInfo(storage, sessionUser('user-2', 'Bearer user-2'));
    expect(service.isEnabled).toBeFalsy();
    service.verifyUserIsAuthorized();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(service.isEnabled).toBe(false);
  });

  it('reverifies when the token changes for the same user', () => {
    const { service, http, storage } = createService();
    service.verifyUserIsAuthorized();
    CurrentUserService.writeUserInfo(storage, sessionUser('user-1', 'Bearer replacement'));

    expect(service.isEnabled).toBeFalsy();
    service.verifyUserIsAuthorized();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(http.get.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer replacement');
  });

  it('ignores a stale in-flight authorization denial after the next user succeeds', () => {
    const { service, http, storage } = createService();
    const firstResponse = new Subject<unknown[]>();
    http.get.mockReturnValueOnce(firstResponse).mockReturnValueOnce(of([]));

    service.verifyUserIsAuthorized();
    CurrentUserService.writeUserInfo(storage, sessionUser('user-2', 'Bearer user-2'));
    service.verifyUserIsAuthorized();
    firstResponse.error({ status: 403 });

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(service.isEnabled).toBe(true);
  });

  it('ignores a stale in-flight authorization success after the next user is denied', () => {
    const { service, http, storage } = createService();
    const firstResponse = new Subject<unknown[]>();
    http.get.mockReturnValueOnce(firstResponse).mockReturnValueOnce(throwError(() => ({ status: 403 })));

    service.verifyUserIsAuthorized();
    CurrentUserService.writeUserInfo(storage, sessionUser('user-2', 'Bearer user-2'));
    service.verifyUserIsAuthorized();
    firstResponse.next([]);
    firstResponse.complete();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(service.isEnabled).toBe(false);
  });

  it('allows a retry when the authorization request completes without a result', () => {
    const { service, http } = createService();
    http.get.mockReturnValueOnce(EMPTY).mockReturnValueOnce(of([]));

    service.verifyUserIsAuthorized();
    expect(service.isEnabled).toBeFalsy();
    service.verifyUserIsAuthorized();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(service.isEnabled).toBe(true);
  });
});
