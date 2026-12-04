import { describe, expect, it, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { ActivatedRouteSnapshot, convertToParamMap, NavigationEnd, UrlSegment } from '@angular/router';
import { AlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { CaseViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-view/case-view.component';
import { SimpleChange } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { EventTriggerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-trigger/event-trigger.component';
import { CaseResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PUI_CASE_MANAGER } from '../../projects/core-lib/case/editor-source/lib/shared/utils';
import { CaseFullAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component';
import { CaseViewEventIds } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/case-view-event-ids.enum';
import { NavigationOrigin } from '../../projects/core-lib/case/feedback/state/lib/navigation/navigation-origin.model';

export const registered = true;

describe('Case view tabs migration contract', () => {
  it('preserves direct construction outside Angular injection context', () => {
    const originalConstructorArguments = Array.from({ length: 19 }, (): undefined => undefined);

    expect(() => Reflect.construct(CaseFullAccessViewComponent, originalConstructorArguments)).not.toThrow();
  });

  it('scrolls a URL-selected tab into view after the initial visible tab set', () => {
    const component = Object.create(CaseFullAccessViewComponent.prototype);
    const scroll = vi.fn();
    const realign = vi.fn();
    const zoneStability = new Subject<void>();
    component.location = { path: () => '/cases/1#Roles%20and%20Access' };
    component.zone = { onStable: zoneStability };
    component.tabGroup = {
      _tabs: { toArray: () => ['One', 'Two', 'Three', 'Four', 'Five', 'Roles and Access'].map(textLabel => ({ textLabel })) },
      _tabHeader: { _scrollToLabel: scroll }, realignInkBar: realign, selectedIndex: 0
    };
    component.requestTabAlignment = vi.fn();
    component.organiseTabPosition();

    expect(component.selectedTabIndex).toBe(5);
    expect(component.tabGroup.selectedIndex).toBe(5);
    expect(scroll).not.toHaveBeenCalled();
    expect(realign).not.toHaveBeenCalled();

    (component as unknown as { alignSelectedTab: () => void }).alignSelectedTab.call(component);

    expect(scroll).toHaveBeenCalledExactlyOnceWith(5);
    expect(realign).toHaveBeenCalledExactlyOnceWith();
    expect(zoneStability.observed).toBe(false);
  });

  it('announces an ordinary event with the ignore-warning query and guards duplicate clicks', async () => {
    const announceError = vi.fn();
    const announceNavigation = vi.fn();
    const route = { snapshot: {} };
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      isEventButtonClicked: false,
      ignoreWarning: true,
      caseDetails: { case_id: 'CASE-1' },
      route,
      errorNotifierService: { announceError },
      navigationNotifierService: { announceNavigation },
      loadingService: { register: vi.fn(() => 'spinner'), addSharedSpinner: vi.fn() },
      isDraft: vi.fn(() => false)
    }) as CaseFullAccessViewComponent;

    await component.applyTrigger({ id: 'edit' } as never);
    await component.applyTrigger({ id: 'duplicate' } as never);

    expect(announceError).toHaveBeenCalledExactlyOnceWith(null);
    expect(announceNavigation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      queryParams: { ignoreWarning: true }, etid: 'edit', relativeTo: route
    }));
    expect(component.isEventButtonClicked).toBe(true);
  });

  it('releases the query-management spinner and click guard when navigation rejects', async () => {
    const failure = new Error('navigation failed');
    const unregister = vi.fn();
    const navigate = vi.fn().mockRejectedValue(failure);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      isEventButtonClicked: false,
      ignoreWarning: false,
      caseDetails: { case_id: 'CASE-2' },
      errorNotifierService: { announceError: vi.fn() },
      router: { navigate },
      loadingService: { register: vi.fn(() => 'query-spinner'), unregister, addSharedSpinner: vi.fn() }
    }) as CaseFullAccessViewComponent;

    await expect(component.applyTrigger({ id: CaseViewEventIds.QueryManagementRaiseQuery } as never)).rejects.toBe(failure);

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/query-management/query/CASE-2']);
    expect(unregister).toHaveBeenCalledExactlyOnceWith('query-spinner');
    expect(component.isEventButtonClicked).toBe(false);
  });

  it('shows a case-flag banner for active flags and identifies an external flag launcher', () => {
    const isLauncher = vi.spyOn(FieldsUtils, 'isFlagLauncherCaseField').mockImplementation((field) => field?.id === 'launcher');
    const countFlags = vi.spyOn(FieldsUtils, 'countActiveFlagsInCaseField').mockReturnValue(2);
    const fields = [
      { id: 'launcher', display_context_parameter: '#ARGUMENT(READ,EXTERNAL)' },
      { id: 'active-flag', value: { flagCode: 'OTHER' } }
    ];
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { tabs: [{ label: 'Flags', fields }] },
      caseFlagsReadExternalMode: '#ARGUMENT(READ,EXTERNAL)',
      potentiallyViolentPersonFlagPrefix: 'Potentially violent person.'
    }) as CaseFullAccessViewComponent;

    expect(component.hasActiveCaseFlags()).toBe(true);
    expect(component.caseFlagsExternalUser).toBe(true);
    expect(component.notificationBannerConfig).toMatchObject({
      description: 'There are 2 active flags on this case.', triggerOutputEventText: 'Flags', showLink: true
    });
    expect(countFlags).toHaveBeenCalledOnce();
    isLauncher.mockRestore();
    countFlags.mockRestore();
  });

  it('keeps event buttons disabled only while callback errors remain', () => {
    const component = Object.create(CaseFullAccessViewComponent.prototype) as CaseFullAccessViewComponent;
    component.error = { callbackErrors: [{}] };
    expect(component.isTriggerButtonDisabled()).toBe(true);
    component.error = { details: { field_errors: [{}] } };
    expect(component.isTriggerButtonDisabled()).toBe(true);
    component.error = { callbackErrors: [], details: { field_errors: [] } };
    expect(component.isTriggerButtonDisabled()).toBeFalsy();
  });

  it('resumes a draft with its case context and warning query parameters', async () => {
    const announceNavigation = vi.fn();
    const route = { snapshot: {} };
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      isEventButtonClicked: false, ignoreWarning: true,
      caseDetails: { case_id: 'DRAFT-1', case_type: { jurisdiction: { id: 'JUR' }, id: 'TYPE' } },
      route, errorNotifierService: { announceError: vi.fn() }, navigationNotifierService: { announceNavigation },
      loadingService: { register: vi.fn(() => 'spinner'), addSharedSpinner: vi.fn() }, isDraft: () => true
    }) as CaseFullAccessViewComponent;

    await component.applyTrigger({ id: 'resume-event' } as never);

    expect(announceNavigation).toHaveBeenCalledExactlyOnceWith({
      action: NavigationOrigin.DRAFT_RESUMED, jid: 'JUR', ctid: 'TYPE', etid: 'resume-event',
      queryParams: { ignoreWarning: true, draft: 'DRAFT-1', origin: 'viewDraft' }
    });
  });

  it('deletes a draft after confirmation and clears the event-click guard', async () => {
    const announceNavigation = vi.fn();
    const unregister = vi.fn();
    const deleteDraft = vi.fn(() => of({}));
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      isEventButtonClicked: false, ignoreWarning: false, caseDetails: { case_id: 'DRAFT-2' }, dialogConfig: {},
      errorNotifierService: { announceError: vi.fn() }, navigationNotifierService: { announceNavigation },
      dialog: { open: vi.fn(() => ({ afterClosed: () => of('Delete') })) },
      loadingService: { register: vi.fn(() => 'delete-spinner'), unregister, addSharedSpinner: vi.fn() },
      draftService: { deleteDraft }
    }) as CaseFullAccessViewComponent;

    await component.applyTrigger({ id: CaseViewEventIds.DELETE } as never);

    expect(deleteDraft).toHaveBeenCalledExactlyOnceWith('DRAFT-2', 'caller');
    expect(unregister).toHaveBeenCalledExactlyOnceWith('delete-spinner');
    expect(announceNavigation).toHaveBeenCalledExactlyOnceWith({ action: NavigationOrigin.DRAFT_DELETED });
    expect(component.isEventButtonClicked).toBe(false);
  });

  it('does not delete a draft when the confirmation dialog is cancelled', async () => {
    const deleteDraft = vi.fn();
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      isEventButtonClicked: false, caseDetails: { case_id: 'DRAFT-3' }, dialogConfig: {},
      errorNotifierService: { announceError: vi.fn() }, navigationNotifierService: { announceNavigation: vi.fn() },
      dialog: { open: () => ({ afterClosed: () => of('Cancel') }) },
      loadingService: { register: vi.fn(), unregister: vi.fn(), addSharedSpinner: vi.fn() },
      draftService: { deleteDraft }
    }) as CaseFullAccessViewComponent;

    await component.applyTrigger({ id: CaseViewEventIds.DELETE } as never);

    expect(deleteDraft).not.toHaveBeenCalled();
    expect(component.isEventButtonClicked).toBe(false);
  });

  it('keeps the case-flag banner hidden when no launcher or no active flags exist', () => {
    const isLauncher = vi.spyOn(FieldsUtils, 'isFlagLauncherCaseField').mockImplementation(field => field?.id === 'launcher');
    const countFlags = vi.spyOn(FieldsUtils, 'countActiveFlagsInCaseField').mockReturnValue(0);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { tabs: [{ label: 'Flags', fields: [{ id: 'launcher', display_context_parameter: 'INTERNAL' }, { id: 'flag', value: {} }] }] },
      caseFlagsReadExternalMode: '#ARGUMENT(READ,EXTERNAL)'
    }) as CaseFullAccessViewComponent;

    expect(component.hasActiveCaseFlags()).toBe(false);
    expect(component.caseFlagsExternalUser).toBe(false);
    component.caseDetails.tabs = [{ label: 'Other', fields: [{ id: 'flag', value: {} }] }] as never;
    expect(component.hasActiveCaseFlags()).toBe(false);
    expect(countFlags).toHaveBeenCalledOnce();
    isLauncher.mockRestore();
    countFlags.mockRestore();
  });

  it('prefixes the banner for an active potentially violent person flag', () => {
    const isLauncher = vi.spyOn(FieldsUtils, 'isFlagLauncherCaseField').mockImplementation(field => field?.id === 'launcher');
    const countFlags = vi.spyOn(FieldsUtils, 'countActiveFlagsInCaseField').mockReturnValue(1);
    const fields = [{ id: 'launcher', display_context_parameter: 'INTERNAL' }, { id: 'flag', value: { flagCode: 'PF0021' } }];
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { tabs: [{ label: 'Flags', fields }] },
      caseFlagsReadExternalMode: '#ARGUMENT(READ,EXTERNAL)',
      potentiallyViolentPersonFlagPrefix: 'Potentially violent person.',
      hasActivePotentiallyViolentPersonFlag: () => true
    }) as CaseFullAccessViewComponent;

    expect(component.hasActiveCaseFlags()).toBe(true);
    expect(component.notificationBannerConfig.description).toBe('Potentially violent person. There is 1 active flag on this case.');
    isLauncher.mockRestore();
    countFlags.mockRestore();
  });

  it('converts a special role tab path to its rendered label and scrolls it into view', () => {
    const scroll = vi.fn();
    const realignInkBar = vi.fn();
    const navigate = vi.fn();
    const tabs = ['Overview', 'Roles and access'];
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      location: { path: () => '/cases/case-details/J/T/1/roles-and-access' },
      zone: { onStable: of(undefined) }, selectedTabIndex: 0,
      caseDetails: { case_id: '1', case_type: { jurisdiction: { id: 'J' }, id: 'T' } },
      router: { navigate },
      tabGroup: { _tabs: { toArray: () => tabs.map(textLabel => ({ textLabel })) }, _tabHeader: { _scrollToLabel: scroll }, realignInkBar },
      requestTabAlignment: vi.fn()
    }) as CaseFullAccessViewComponent;

    component.organiseTabPosition();
    (component as unknown as { alignSelectedTab: () => void }).alignSelectedTab.call(component);

    expect(component.selectedTabIndex).toBe(1);
    expect(component.tabGroup.selectedIndex).toBe(1);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0);
    expect(realignInkBar).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['cases', 'case-details', 'J', 'T', '1'], { fragment: 'Roles and access' });
  });

  it('leaves link selection unchanged when its label is not rendered', () => {
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      selectedTabIndex: 2,
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Overview' }] }, selectedIndex: 2 }
    }) as CaseFullAccessViewComponent;

    component.onLinkClicked('Missing tab');

    expect(component.selectedTabIndex).toBe(2);
    expect(component.tabGroup.selectedIndex).toBe(2);
  });

  it('exposes case print capability and label rules from the case field contract', () => {
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { case_type: { printEnabled: true } }
    }) as CaseFullAccessViewComponent;
    const launcher = { field_type: { type: 'ComponentLauncher' }, display_context_parameter: '#ARGUMENT(CaseFileView)' };

    expect(component.isPrintEnabled()).toBe(true);
    expect(component.isFieldToHaveNoLabel(launcher as never)).toBe(true);
    expect(component.isFieldToHaveNoLabel({ ...launcher, display_context_parameter: 'READ' } as never)).toBe(false);
    expect(component.isFieldToHaveNoLabel({ ...launcher, field_type: { type: 'Text' } } as never)).toBe(false);
  });

  it('reports tabs from all three tab collections and updates callback state', () => {
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      sortedTabs: [], prependedTabs: [], appendedTabs: []
    }) as CaseFullAccessViewComponent;
    expect(component.hasTabsPresent()).toBe(false);
    component.sortedTabs = [{ id: 'case', label: 'Case' }] as never;
    expect(component.hasTabsPresent()).toBe(true);
    component.sortedTabs = [];
    component.appendedTabs = [{ id: 'history', label: 'History' }] as never;
    expect(component.hasTabsPresent()).toBe(true);

    component.callbackErrorsNotify({ ignoreWarning: true, triggerText: 'Continue', eventId: 'update' } as never);
    expect(component.ignoreWarning).toBe(true);
    expect(component.triggerText).toBe('Continue');
    expect(component.eventId).toBe('update');
  });

  it('uses the first eligible unsorted tab and falls back to the first sorted tab', () => {
    const preferred = { id: 'preferred', label: 'Preferred', fields: [] as never[] };
    const fallback = { id: 'fallback', label: 'Fallback', fields: [] as never[] };
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { tabs: [{ id: 'other' }, preferred] }, sortedTabs: [preferred, fallback]
    }) as CaseFullAccessViewComponent;

    expect(component.findPreSelectedActiveTab()).toBe(preferred);
    component.caseDetails.tabs = [{ id: 'other', label: 'Other', fields: [] as never[], order: 1 }];
    expect(component.findPreSelectedActiveTab()).toBe(preferred);
    component.sortedTabs = [fallback];
    expect(component.findPreSelectedActiveTab()).toBe(fallback);
  });

  it('routes the active tab label and forwards case identity to activity polling', () => {
    const navigate = vi.fn();
    const postViewActivity = vi.fn(() => of([]));
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { case_id: 'CASE-3', case_type: { jurisdiction: { id: 'J' }, id: 'T' } },
      tabGroup: { _tabs: [{ isActive: false, textLabel: 'Overview' }, { isActive: true, textLabel: 'History' }] },
      router: { navigate }, activityPollingService: { postViewActivity }
    }) as CaseFullAccessViewComponent;

    component.tabChanged(0);
    component.postViewActivity();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['cases', 'case-details', 'J', 'T', 'CASE-3'], { fragment: 'History' });
    expect(postViewActivity).toHaveBeenCalledExactlyOnceWith('CASE-3');
  });

  it('clears callback state and unsubscribes only an active subscription', () => {
    const resetErrors = vi.fn();
    const activeSubscription = { unsubscribe: vi.fn() };
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      resetErrors, ignoreWarning: true, triggerText: 'Continue', isEventButtonClicked: true
    }) as CaseFullAccessViewComponent;

    component.clearErrorsAndWarnings();
    component.unsubscribe(activeSubscription);
    component.unsubscribe(undefined);

    expect(resetErrors).toHaveBeenCalledOnce();
    expect(component.ignoreWarning).toBe(false);
    expect(component.triggerText).toBe('Go');
    expect(component.isEventButtonClicked).toBe(false);
    expect(activeSubscription.unsubscribe).toHaveBeenCalledOnce();
  });

  it('organises a prepended tab route and selects its rendered label after navigation', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      location: { path: () => '/cases/J/T/CASE-4/custom-tab' },
      caseDetails: { case_id: 'CASE-4', case_type: { jurisdiction: { id: 'J' }, id: 'T' } },
      prependedTabs: [{ id: 'custom-tab', label: 'Custom tab', fields: [] }], appendedTabs: [],
      router: { navigate }, zone: { onStable: of(undefined) }, selectedTabIndex: 0,
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Overview' }, { textLabel: 'Custom tab' }] }, _tabHeader: { _scrollToLabel: vi.fn() }, realignInkBar: vi.fn() },
      requestTabAlignment: vi.fn()
    }) as CaseFullAccessViewComponent;

    component.organiseTabPosition();
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['cases', 'case-details', 'J', 'T', 'CASE-4', 'custom-tab']);
    expect(component.selectedTabIndex).toBe(1);
  });

  it('chooses a rendered default-focus tab when a regular route has no additional tab match', async () => {
    const defaultTab = { id: 'summary', label: 'Summary', defaultFocus: true, fields: [] as never[] };
    const sort = vi.fn((tabs) => tabs);
    const navigate = vi.fn().mockResolvedValue(true);
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      location: { path: () => '/cases/J/T/CASE-5' },
      caseDetails: { case_id: 'CASE-5', case_type: { jurisdiction: { id: 'J' }, id: 'T' }, tabs: [defaultTab] },
      prependedTabs: [], appendedTabs: [], sortedTabs: [defaultTab], orderService: { sort },
      router: { navigate }, zone: { onStable: of(undefined) }, selectedTabIndex: 0,
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Summary' }] }, _tabHeader: { _scrollToLabel: vi.fn() }, realignInkBar: vi.fn() },
      requestTabAlignment: vi.fn()
    }) as CaseFullAccessViewComponent;

    component.organiseTabPosition();
    await Promise.resolve();

    expect(sort).toHaveBeenCalledExactlyOnceWith([defaultTab]);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['cases', 'case-details', 'J', 'T', 'CASE-5'], { fragment: 'Summary' });
    expect(component.selectedTabIndex).toBe(0);
  });

  it('rewrites a special hearings path to the rendered tab fragment', () => {
    const navigate = vi.fn();
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      location: { path: () => '/cases/J/T/CASE-6/hearings' },
      caseDetails: { case_id: 'CASE-6', case_type: { jurisdiction: { id: 'J' }, id: 'T' } },
      router: { navigate }, zone: { onStable: of(undefined) }, selectedTabIndex: 0,
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Overview' }, { textLabel: 'Hearings' }] }, _tabHeader: { _scrollToLabel: vi.fn() }, realignInkBar: vi.fn() },
      requestTabAlignment: vi.fn()
    }) as CaseFullAccessViewComponent;

    component.organiseTabPosition();

    expect(component.selectedTabIndex).toBe(1);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['cases', 'case-details', 'J', 'T', 'CASE-6'], { fragment: 'Hearings' });
  });

  it('tracks route fragment changes and refreshes prepended tabs on input changes', () => {
    const events = new Subject<unknown>();
    const requestTabAlignment = vi.fn();
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      router: { events }, selectedTabIndex: 0,
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Overview' }, { textLabel: 'Roles and access' }] }, selectedIndex: 0 },
      init: vi.fn(), crf: { detectChanges: vi.fn() }, organiseTabPosition: vi.fn(), requestTabAlignment, subs: []
    }) as CaseFullAccessViewComponent;

    component['checkRouteAndSetCaseViewTab']();
    events.next(new NavigationEnd(1, '/cases/1#Roles%20and%20access', '/cases/1'));
    component.ngOnChanges({ prependedTabs: new SimpleChange([], [{ id: 'roles' }], false) });

    expect(component.selectedTabIndex).toBe(1);
    expect(component.tabGroup.selectedIndex).toBe(1);
    expect(requestTabAlignment).toHaveBeenCalledOnce();
    expect(component['init']).toHaveBeenCalledOnce();
    expect(component['crf'].detectChanges).toHaveBeenCalledOnce();
    expect(component.organiseTabPosition).toHaveBeenCalledOnce();
    events.complete();
  });

  it('releases all owned subscriptions during teardown when the case is not route-owned', () => {
    const owned = Array.from({ length: 6 }, () => ({ unsubscribe: vi.fn() }));
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      activityPollingService: { isEnabled: true }, route: { snapshot: { data: { case: null } } },
      activitySubscription: owned[0], caseSubscription: owned[1], callbackErrorsSubject: owned[2],
      errorSubscription: owned[3], subscription: owned[4], subs: [owned[5]]
    }) as CaseFullAccessViewComponent;

    component.ngOnDestroy();

    for (const subscription of owned) expect(subscription.unsubscribe).toHaveBeenCalledOnce();
  });

  it('initializes the case view, polling, route watcher, case flags and callback error stream', () => {
    const hrefs = new Subject<string>();
    const errors = new Subject<{ status: number }>();
    const events = new Subject<unknown>();
    const callAngularRouter = vi.fn();
    const removeItem = vi.fn();
    const resetLinkedCaseData = vi.fn();
    const resetInitialCaseFlags = vi.fn();
    const postViewActivity = vi.fn(() => of([]));
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { case_id: 'CASE-7', tabs: [], metadataFields: [], case_type: {} },
      orderService: { sort: (tabs: never[]): never[] => tabs ?? [] },
      errorNotifierService: { errorSource: errors },
      convertHrefToRouterService: { getHrefMarkdownLinkContent: () => hrefs, callAngularRouter },
      sessionStorageService: { removeItem }, activityPollingService: { isEnabled: true, postViewActivity },
      ngZone: { runOutsideAngular: (work: () => void) => work() }, router: { events },
      linkedCasesService: { resetLinkedCaseData }, caseFlagStateService: { resetInitialCaseFlags }, subs: []
    }) as CaseFullAccessViewComponent;

    component.ngOnInit();
    hrefs.next('https://example.invalid/case');
    const received: unknown[] = [];
    component.callbackErrorsSubject.subscribe(value => received.push(value));
    errors.next({ status: 401 });
    errors.next({ status: 500 });

    expect(component.activeCaseFlags).toBe(false);
    expect(component.sortedTabs).toEqual([]);
    expect(removeItem).toHaveBeenCalledExactlyOnceWith('eventUrl');
    expect(postViewActivity).toHaveBeenCalledExactlyOnceWith('CASE-7');
    expect(callAngularRouter).toHaveBeenCalledExactlyOnceWith('https://example.invalid/case');
    expect(resetLinkedCaseData).toHaveBeenCalledOnce();
    expect(resetInitialCaseFlags).toHaveBeenCalledOnce();
    expect(received).toEqual([{ status: 500 }]);
    expect(component.error).toEqual({ status: 500 });
  });

  it('builds the cross-tab form value and clears existing errors when case triggers change', () => {
    const announceError = vi.fn();
    const clear = vi.fn();
    const tabs = [{ id: 'overview', label: 'Overview', fields: [{ id: 'A', value: 'value', field_type: { type: 'Text', fixed_list_items: [] as never[] } }], show_condition: null as string | null }];
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { tabs, metadataFields: [{ id: 'META', value: 'metadata' }], triggers: [{}] },
      orderService: { sort: (items: never[]): never[] => items ?? [] }, error: { status: 500 },
      errorNotifierService: { announceError }, alertService: { clear }
    }) as CaseFullAccessViewComponent;

    component['init']();

    expect(component.caseFields.map(field => field.id)).toEqual(['A', 'META']);
    expect(component.formGroup.get('data')?.value).toEqual({ A: 'value', META: 'metadata' });
    expect(announceError).toHaveBeenCalledExactlyOnceWith(null);
    expect(clear).toHaveBeenCalledOnce();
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
