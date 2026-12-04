import { ActivatedRouteSnapshot, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { EventTriggerResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

type Dependencies = ConstructorParameters<typeof EventTriggerResolver>;

function makeRoute(options: {
  parent?: Record<string, string>;
  params?: Record<string, string>;
  queryParams?: Record<string, string>;
  childUrl?: string;
} = {}): ActivatedRouteSnapshot {
  const params = options.params ?? {};
  const queryParams = options.queryParams ?? {};
  return {
    parent: options.parent ? { paramMap: convertToParamMap(options.parent) } : undefined,
    paramMap: convertToParamMap(params),
    params,
    queryParamMap: convertToParamMap(queryParams),
    queryParams,
    firstChild: options.childUrl === undefined ? null : { url: [{ path: options.childUrl }] }
  } as unknown as ActivatedRouteSnapshot;
}

function makeResolver(options: {
  storageValue?: string | null;
  routerUrl?: string;
  eventTrigger?: object;
  requestError?: object;
} = {}) {
  const eventTrigger = options.eventTrigger ?? { id: 'event-1', case_id: 'case-123' };
  const getEventTrigger = vi.fn(() => options.requestError
    ? throwError(() => options.requestError)
    : of(eventTrigger));
  const getProfile = vi.fn(() => of({ userId: 'user-1' }));
  const announceProfile = vi.fn();
  const error = vi.fn();
  const setPreserveAlerts = vi.fn();
  const announceError = vi.fn();
  const navigate = vi.fn();
  const router = { url: options.routerUrl ?? '/tasks', navigate };
  const getItem = vi.fn(() => options.storageValue ?? null);
  const resolver = new EventTriggerResolver(
    { getEventTrigger } as unknown as Dependencies[0],
    { error, setPreserveAlerts } as unknown as Dependencies[1],
    { get: getProfile } as unknown as Dependencies[2],
    { announceProfile } as unknown as Dependencies[3],
    router as unknown as Dependencies[4],
    {} as Dependencies[5],
    { announceError } as unknown as Dependencies[6],
    {} as Dependencies[7],
    { getItem } as unknown as Dependencies[8]
  );
  return { resolver, getEventTrigger, getProfile, announceProfile, error, setPreserveAlerts, announceError, navigate, router, getItem, eventTrigger };
}

describe('Event trigger resolver route and cache contracts', () => {
  it('rejects a route with missing jurisdiction data when stored case context is absent or belongs to another case', async () => {
    const route = makeRoute({ params: { cid: 'case-123', eid: 'event-1' } });
    const incompleteContexts = [
      null,
      JSON.stringify({ jurisdiction: 'TEST' }),
      JSON.stringify({ jurisdiction: 'TEST', caseType: 'Type' }),
      JSON.stringify({ jurisdiction: 'TEST', caseType: 'Type', caseId: 'different-case' })
    ];

    for (const storageValue of incompleteContexts) {
      const invalid = makeResolver({ storageValue });
      await expect(invalid.resolver.resolve(route)).resolves.toBeNull();
      expect(invalid.getItem).toHaveBeenCalledExactlyOnceWith('caseInfo');
      expect(invalid.error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Cannot determine jurisdiction and case type' });
      expect(invalid.navigate).toHaveBeenCalledExactlyOnceWith(['/tasks']);
      expect(invalid.getEventTrigger).not.toHaveBeenCalled();
    }
  });

  it('restores missing route context from matching session data and preserves query parameters', async () => {
    const context = { jurisdiction: 'TEST', caseType: 'Type', caseId: 'case-123' };
    const { resolver, getEventTrigger, error, navigate } = makeResolver({ storageValue: JSON.stringify(context) });

    await expect(resolver.resolve(makeRoute({
      params: { cid: 'case-123', eid: 'event-1' }, queryParams: { ignoreWarning: 'true', returnTo: 'tasks' }
    }))).resolves.toBeNull();

    expect(navigate).toHaveBeenCalledExactlyOnceWith([
      '/cases/case-details', 'TEST', 'Type', 'case-123', 'trigger', 'event-1'
    ], { queryParams: { ignoreWarning: 'true', returnTo: 'tasks' } });
    expect(error).not.toHaveBeenCalled();
    expect(getEventTrigger).not.toHaveBeenCalled();
  });

  it.each([
    ['true', 'true'],
    ['false', 'false'],
    ['unexpected', 'false']
  ])('accepts only the supported ignore-warning value %s', async (value, expected) => {
    const { resolver, eventTrigger, getEventTrigger, announceProfile } = makeResolver();

    await expect(resolver.resolve(makeRoute({
      parent: { jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123' },
      params: { cid: 'case-123', eid: 'event-1' }, queryParams: { ignoreWarning: value }
    }))).resolves.toBe(eventTrigger);

    expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'event-1', 'case-123', expected);
    expect(announceProfile).toHaveBeenCalledExactlyOnceWith({ userId: 'user-1' });
  });

  it('reuses a cached event on a child route and fetches again after the cache is reset', async () => {
    const { resolver, eventTrigger, getEventTrigger, getProfile } = makeResolver();
    const rootRoute = makeRoute({
      parent: { jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123' },
      params: { cid: 'case-123', eid: 'event-1' }
    });
    const childRoute = makeRoute({
      parent: { jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123' },
      params: { cid: 'case-123', eid: 'event-1' }, childUrl: 'details'
    });

    await expect(resolver.resolve(rootRoute)).resolves.toBe(eventTrigger);
    await expect(resolver.resolve(childRoute)).resolves.toBe(eventTrigger);
    expect(getEventTrigger).toHaveBeenCalledTimes(1);
    expect(getProfile).toHaveBeenCalledTimes(1);

    resolver.resetCachedEventTrigger();
    await expect(resolver.resolve(childRoute)).resolves.toBe(eventTrigger);
    expect(getEventTrigger).toHaveBeenCalledTimes(2);
    expect(getProfile).toHaveBeenCalledTimes(2);
  });

  it('preserves resolver errors and routes to the case Tasks tab when failure occurs outside the case viewer', async () => {
    const failure = { status: 503, message: 'Unable to load event', details: { upstream: 'CCD' } };
    const { resolver, error, setPreserveAlerts, announceError, navigate } = makeResolver({ requestError: failure });
    const route = makeRoute({
      parent: { jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123' },
      params: { cid: 'case-123', eid: 'event-1' }
    });

    await expect(resolver.resolve(route)).rejects.toBe(failure);

    expect(failure.details).toEqual({ eventId: 'event-1', upstream: 'CCD' });
    expect(setPreserveAlerts).toHaveBeenCalledExactlyOnceWith(true);
    expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Unable to load event' });
    expect(announceError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/case-details/TEST/Type/case-123'], { fragment: 'Tasks' });
  });
});
