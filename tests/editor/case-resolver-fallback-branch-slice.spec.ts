import { ActivatedRouteSnapshot, convertToParamMap, UrlSegment } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { NavigationOrigin } from '../../projects/core-lib/case/editor-source/lib/shared/services/navigation/navigation-origin.model';

export const registered = true;

function route(caseId: string | null, child = false): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap(caseId ? { cid: caseId } : {}),
    firstChild: child ? { url: [new UrlSegment('details', {})] } : null,
  } as unknown as ActivatedRouteSnapshot;
}

describe('Case resolver fallback branch contracts', () => {
  it('announces no-read-access when the route has no case ID and safely defaults a missing URL', () => {
    const announceNavigation = vi.fn();
    const resolver = Object.assign(Object.create(CaseResolver.prototype), {
      router: { url: undefined },
      navigationNotifierService: { announceNavigation },
      sessionStorage: { getItem: () => JSON.stringify({ roles: ['caseworker-privatelaw'] }) },
    }) as CaseResolver;

    expect(resolver.resolve(route(null))).toBeUndefined();
    expect(announceNavigation).toHaveBeenCalledExactlyOnceWith({
      action: NavigationOrigin.NO_READ_ACCESS_REDIRECTION,
    });
  });

  it('reuses a matching cached case on a child route without fetching it again', async () => {
    const cachedCase = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };
    const fetchAndRefresh = vi.fn(() => of(cachedCase));
    const setItem = vi.fn();
    const resolver = Object.assign(Object.create(CaseResolver.prototype), {
      router: { url: '/cases/J/T/101/details' },
      caseNotifier: { cachedCaseView: cachedCase, fetchAndRefresh },
      sessionStorage: { setItem },
    }) as CaseResolver;

    await expect(resolver.resolve(route('101', true))).resolves.toBe(cachedCase);
    expect(fetchAndRefresh).not.toHaveBeenCalled();
    expect(setItem).toHaveBeenCalledExactlyOnceWith('caseInfo', JSON.stringify({ caseId: '101', jurisdiction: 'J', caseType: 'T' }));
  });

  it('routes a bad request and an event-submit not-found to their specific recovery pages', async () => {
    const navigate = vi.fn();
    const resolver = Object.assign(Object.create(CaseResolver.prototype), {
      router: { navigate },
      previousUrl: '/cases/J/T/101/trigger/edit/submit',
    });

    await expect(firstValueFrom(resolver.processErrorInCaseFetch({ status: 400 }, '101'))).resolves.toBeNull();
    expect(navigate).toHaveBeenLastCalledWith(['/search/noresults']);
    await expect(firstValueFrom(resolver.processErrorInCaseFetch({ status: 404 }, '101'))).resolves.toBeNull();
    expect(navigate).toHaveBeenLastCalledWith(['/list/case']);
  });

  it('sends a query-response URL back to the default page while resolving its case', async () => {
    const caseView = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };
    const navigate = vi.fn();
    const setItem = vi.fn();
    const fetchAndRefresh = vi.fn(() => of(caseView));
    const resolver = Object.assign(Object.create(CaseResolver.prototype), {
      router: { url: '/cases/J/T/101?eventId=queryManagementRespondQuery', navigate },
      caseNotifier: { cachedCaseView: null, fetchAndRefresh, announceCase: vi.fn() },
      sessionStorage: { getItem: () => JSON.stringify({ roles: ['pui-case-manager'] }), setItem },
      previousUrl: '',
    }) as CaseResolver;

    await expect(resolver.resolve(route('101'))).resolves.toMatchObject({ case_id: '101' });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases']);
    expect(fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('101');
  });

  it('defaults IA private-law caseworkers to their work queue', () => {
    const navigate = vi.fn();
    const resolver = Object.assign(Object.create(CaseResolver.prototype), {
      router: { navigate },
      sessionStorage: { getItem: () => JSON.stringify({ roles: ['caseworker-privatelaw'] }) },
    });

    resolver.goToDefaultPage();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/work/my-work/list']);
  });
});
