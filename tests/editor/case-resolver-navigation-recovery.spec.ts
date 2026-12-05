import { ActivatedRouteSnapshot, convertToParamMap, NavigationEnd } from '@angular/router';
import { CaseResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

function route(caseId: string): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap({ cid: caseId }),
    firstChild: null
  } as unknown as ActivatedRouteSnapshot;
}

function setup(status: number, roles: string[]) {
  const events = new Subject<unknown>();
  const failure = { status, message: 'Case lookup failed' };
  const navigate = vi.fn();
  const setItem = vi.fn();
  const fetchAndRefresh = vi.fn(() => throwError(() => failure));
  const router = { events: events.asObservable(), url: '/cases/IA/Asylum/CASE-1', navigate };
  const sessionStorage = {
    getItem: () => JSON.stringify({ roles }),
    setItem
  };
  const resolver = new CaseResolver(
    { cachedCaseView: null, fetchAndRefresh } as never,
    {} as never,
    {} as never,
    router as never,
    sessionStorage as never
  );
  return { resolver, events, failure, navigate, setItem, fetchAndRefresh };
}

function navigateFrom(events: Subject<unknown>, url: string): void {
  events.next(new NavigationEnd(1, url, url));
}

describe('Case resolver navigation-dependent recovery contract', () => {
  it('returns an event-submit 404 to the case list without caching an unavailable case', async () => {
    const context = setup(404, ['caseworker-ia-caseofficer']);
    navigateFrom(context.events, '/cases/IA/Asylum/CASE-1/trigger/edit/submit');

    await expect(context.resolver.resolve(route('CASE-1'))).resolves.toBeNull();

    expect(context.fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('CASE-1');
    expect(context.navigate).toHaveBeenCalledExactlyOnceWith(['/list/case']);
    expect(context.setItem).not.toHaveBeenCalled();
    context.events.complete();
  });

  it('sends an ordinary case 404 to no results rather than using stale event-submit history', async () => {
    const context = setup(404, ['caseworker-ia-caseofficer']);
    navigateFrom(context.events, '/cases/IA/Asylum/CASE-1/trigger/edit/submit');
    navigateFrom(context.events, '/cases/IA/Asylum/CASE-1/history');

    await expect(context.resolver.resolve(route('CASE-1'))).resolves.toBeNull();

    expect(context.navigate).toHaveBeenCalledExactlyOnceWith(['/search/noresults']);
    expect(context.setItem).not.toHaveBeenCalled();
    context.events.complete();
  });

  it('routes a non-404 failure through error and role-specific default pages while preserving the error', async () => {
    const internalUser = setup(503, ['caseworker-privatelaw']);
    navigateFrom(internalUser.events, '/cases/IA/Asylum/CASE-1/history');

    await expect(internalUser.resolver.resolve(route('CASE-1'))).rejects.toBe(internalUser.failure);

    expect(internalUser.navigate.mock.calls).toEqual([[['/error']], [['/work/my-work/list']]]);
    expect(internalUser.setItem).not.toHaveBeenCalled();
    internalUser.events.complete();

    const externalUser = setup(503, ['pui-case-manager']);
    navigateFrom(externalUser.events, '/cases/IA/Asylum/CASE-1/history');

    await expect(externalUser.resolver.resolve(route('CASE-1'))).rejects.toBe(externalUser.failure);

    expect(externalUser.navigate.mock.calls).toEqual([[['/error']], [['/cases']]]);
    expect(externalUser.setItem).not.toHaveBeenCalled();
    externalUser.events.complete();
  });
});
