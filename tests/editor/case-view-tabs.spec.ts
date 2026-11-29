import { describe, expect, it, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { ActivatedRouteSnapshot, convertToParamMap, UrlSegment } from '@angular/router';
import { AlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { CaseViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-view/case-view.component';
import { SimpleChange } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { EventTriggerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-trigger/event-trigger.component';
import { CaseResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PUI_CASE_MANAGER } from '../../projects/core-lib/case/editor-source/lib/shared/utils';
import { CaseFullAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component';

export const registered = true;

describe('Case view tabs migration contract', () => {
  it('selects a URL fragment by label and scrolls the selected tab into view', () => {
    const component = Object.create(CaseFullAccessViewComponent.prototype);
    const scroll = vi.fn();
    const realign = vi.fn();
    component.location = { path: () => '/cases/1#Roles%20and%20Access' };
    component.zone = { onStable: of(undefined) };
    component.tabGroup = {
      _tabs: { toArray: () => ['One', 'Two', 'Three', 'Four', 'Five', 'Roles and Access'].map(textLabel => ({ textLabel })) },
      _tabHeader: { _scrollToLabel: scroll }, realignInkBar: realign, selectedIndex: 0
    };
    component.organiseTabPosition();
    expect(component.selectedTabIndex).toBe(5);
    expect(component.tabGroup.selectedIndex).toBe(5);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(5);
    expect(realign).toHaveBeenCalled();
  });
});

describe('Case resolver cache identity', () => {
  const caseView = (id: string) => ({
    case_id: id,
    case_type: { id: 'type-' + id, jurisdiction: { id: 'jur-' + id } },
    tabs: [] as never[]
  });
  const route = (id: string, child = false) => ({
    paramMap: convertToParamMap({ cid: id }),
    firstChild: child ? { url: [new UrlSegment('details', {})] } : null
  }) as unknown as ActivatedRouteSnapshot;

  function setup() {
    const load = vi.fn((id: string) => of(caseView(id)));
    const notifier = new CaseNotifier({ getCaseViewV2: load } as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
    const announce = vi.spyOn(notifier, 'announceCase');
    const getDraft = vi.fn((id: string) => of(caseView(id)));
    const navigate = vi.fn();
    const setItem = vi.fn();
    type Dependencies = ConstructorParameters<typeof CaseResolver>;
    const resolver = new CaseResolver(notifier, { getDraft } as unknown as Dependencies[1],
      {} as Dependencies[2], { events: new Subject(), url: '/cases', navigate } as unknown as Dependencies[3],
      { getItem: (): string | null => null, setItem } as unknown as Dependencies[4]);
    return { resolver, load, announce, getDraft, navigate, setItem };
  }

  it('reuses a matching child case and announces matching root views', async () => {
    const { resolver, load, announce } = setup();
    const initial = await resolver.resolve(route('101'));
    announce.mockClear();
    expect(await resolver.resolve(route('101', true))).toBe(initial);
    expect(announce).not.toHaveBeenCalled();
    expect(await resolver.resolve(route('101'))).toBe(initial);
    expect(announce).toHaveBeenCalledExactlyOnceWith(initial);
    expect(load).toHaveBeenCalledExactlyOnceWith('101');
  });

  it('loads the requested child case and records its own case information', async () => {
    const { resolver, load, announce, setItem } = setup();
    await resolver.resolve(route('101'));
    announce.mockClear();
    setItem.mockClear();
    const next = await resolver.resolve(route('202', true));
    expect(load.mock.calls).toEqual([['101'], ['202']]);
    expect(next.case_id).toBe('202');
    expect(announce).toHaveBeenCalledExactlyOnceWith(next);
    expect(setItem).toHaveBeenCalledExactlyOnceWith('caseInfo', JSON.stringify({
      caseId: '202', jurisdiction: 'jur-202', caseType: 'type-202'
    }));
  });

  it('loads a requested draft through the draft service', async () => {
    const { resolver, load, getDraft, announce } = setup();
    await resolver.resolve(route('101'));
    announce.mockClear();
    const draft = await resolver.resolve(route('DRAFT303', true));
    expect(draft.case_id).toBe('DRAFT303');
    expect(getDraft).toHaveBeenCalledExactlyOnceWith('DRAFT303');
    expect(load).toHaveBeenCalledExactlyOnceWith('101');
    expect(announce).toHaveBeenCalledExactlyOnceWith(draft);
  });

  it('preserves lookup redirects and rejects other failures without writing case information', async () => {
    const { resolver, load, navigate, announce, setItem } = setup();
    await resolver.resolve(route('101'));
    announce.mockClear();
    setItem.mockClear();
    load.mockReturnValueOnce(throwError(() => ({ status: 403 })));
    expect(await resolver.resolve(route('202', true))).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/restricted-case-access/202']);
    navigate.mockClear();
    load.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    expect(await resolver.resolve(route('204', true))).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/search/noresults']);
    const failure = { status: 401 };
    load.mockReturnValueOnce(throwError(() => failure));
    await expect(resolver.resolve(route('203', true))).rejects.toBe(failure);
    expect(load.mock.calls).toEqual([['101'], ['202'], ['204'], ['203']]);
    expect(announce).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('Case resolver fallback migration contract', () => {
  it('routes restricted and missing cases without emitting a case', () => {
    const resolver = Object.create(CaseResolver.prototype);
    const navigate = vi.fn();
    resolver.router = { navigate };
    resolver.previousUrl = '/cases';
    const results: unknown[] = [];
    resolver.processErrorInCaseFetch({ status: 403 }, '123').subscribe((value: unknown) => results.push(value));
    expect(navigate).toHaveBeenCalledWith(['/cases/restricted-case-access/123']);
    resolver.processErrorInCaseFetch({ status: 404 }, '123').subscribe((value: unknown) => results.push(value));
    expect(navigate).toHaveBeenCalledWith(['/search/noresults']);
    expect(results).toEqual([null, null]);
  });
  it('prioritises case manager roles and falls back safely for malformed user details', () => {
    const resolver = Object.create(CaseResolver.prototype);
    const navigate = vi.fn();
    let stored = '';
    resolver.router = { navigate };
    resolver.sessionStorage = { getItem: () => stored };
    stored = JSON.stringify({ roles: ['caseworker-civil'] });
    resolver.goToDefaultPage();
    expect(navigate).toHaveBeenCalledWith(['/work/my-work/list']);
    stored = JSON.stringify({ roles: ['caseworker-civil', PUI_CASE_MANAGER] });
    resolver.goToDefaultPage();
    expect(navigate).toHaveBeenCalledWith(['/cases']);
    navigate.mockClear();
    stored = '{';
    resolver.goToDefaultPage();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases']);
  });
});

describe('Event trigger migration contract', () => {
  it('filters hidden triggers and selects the sole remaining event', () => {
    type Dependencies = ConstructorParameters<typeof EventTriggerComponent>;
    const component = new EventTriggerComponent(
      { getEventsToHide: () => ['hidden'] } as unknown as Dependencies[0],
      new FormBuilder(),
      { sort: (items: unknown[]) => items } as unknown as Dependencies[2]
    );
    const visible = { id: 'visible', name: 'Visible' };
    component.triggers = [visible, { id: 'hidden', name: 'Hidden' }] as typeof component.triggers;
    component.ngOnChanges({ triggers: new SimpleChange(undefined, component.triggers, true) });
    expect(component.triggers).toEqual([visible] as typeof component.triggers);
    expect(component.triggerForm.get('trigger').value).toEqual(visible);
    expect(component.triggerForm.valid).toBe(true);
  });
});

describe('Case view alert migration contract', () => {
  it('shows a safe message for a case lookup failure and suppresses access errors', () => {
    const alerts = new AlertService({ events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: (value: string) => of(value) } as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: unknown[] = [];
    const subscription = alerts.errors.subscribe(alert => messages.push(alert.message));
    const component = Object.create(CaseViewComponent.prototype);
    component.alertService = alerts;
    component.checkErrorGettingCaseView({ status: 500, message: 'Lookup failed' });
    component.checkErrorGettingCaseView({ status: 401, message: 'Unauthorised' });
    component.checkErrorGettingCaseView({ status: 403, message: 'Forbidden' });
    expect(messages).toEqual(['Unable to load case details. Please try again.']);
    subscription.unsubscribe();
  });
});
