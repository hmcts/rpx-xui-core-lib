import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { Alert, AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import {
  ErrorNotifierService,
  FocusService,
  NavigationNotifierService,
  NavigationOrigin
} from '@hmcts/rpx-xui-core-lib/case/feedback/state';
import type { AlertLevel, AlertStatusParams } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { Alert as SourceAlert } from '../../projects/core-lib/case/editor-source/lib/shared/domain/alert/alert.model';
import { AlertService as SourceAlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { ErrorNotifierService as SourceErrorNotifierService } from '../../projects/core-lib/case/editor-source/lib/shared/services/error/error-notifier.service';
import { NavigationNotifierService as SourceNavigationNotifierService } from '../../projects/core-lib/case/editor-source/lib/shared/services/navigation/navigation-notifier.service';
import { FocusService as SourceFocusService } from '../../projects/core-lib/case/editor-source/lib/shared/services/window/focus.service';

import { EventTriggerResolver } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/services/event-trigger.resolver';
import { AlertIconClassPipe } from '../../projects/core-lib/case/editor-alert/lib/alert/alert-icon-class.pipe';
import { NotificationBannerComponent } from '../../projects/core-lib/case/editor-notification-banner/lib/notification-banner/notification-banner.component';
import { NotificationBannerHeaderClass, NotificationBannerType } from '../../projects/core-lib/case/editor-notification-banner/lib/notification-banner/enums';
import { CommonModule } from '@angular/common';

export const registered = true;

describe('Public feedback entry identity', () => {
  it('shares one alert and notifier injection token with existing editor-source imports', () => {
    const translationService = { getTranslation$: (phrase: string) => of(phrase) };
    TestBed.configureTestingModule({
      providers: [
        AlertService,
        ErrorNotifierService,
        NavigationNotifierService,
        FocusService,
        { provide: Router, useValue: { events: new Subject<NavigationStart>(), url: '/case' } },
        { provide: RpxTranslationService, useValue: translationService }
      ]
    });

    expect(AlertService).toBe(SourceAlertService);
    expect(ErrorNotifierService).toBe(SourceErrorNotifierService);
    expect(NavigationNotifierService).toBe(SourceNavigationNotifierService);
    expect(FocusService).toBe(SourceFocusService);
    expect(Alert).toBe(SourceAlert);
    expect(TestBed.inject(AlertService)).toBe(TestBed.inject(SourceAlertService));
    expect(TestBed.inject(ErrorNotifierService)).toBe(TestBed.inject(SourceErrorNotifierService));
    expect(TestBed.inject(NavigationNotifierService)).toBe(TestBed.inject(SourceNavigationNotifierService));
    expect(TestBed.inject(FocusService)).toBe(TestBed.inject(SourceFocusService));

    const status: AlertStatusParams = { phrase: 'Case {id} saved', replacements: { id: '123' }, preserve: true };
    const level: AlertLevel = 'success';
    expect([status.phrase, level, NavigationOrigin.DRAFT_DELETED]).toEqual(['Case {id} saved', 'success', 0]);
  });
});

describe('Editor alert migration contract', () => {
  it('maps success and warning alert types to their legacy icon classes', () => {
    const pipe = new AlertIconClassPipe();

    expect(pipe.transform('success')).toBe('icon-tick');
    expect(pipe.transform('warning')).toBe('icon-alert');
  });

  it('renders every Toolkit notification banner state with its configured heading and class', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [NotificationBannerComponent]
    }).compileComponents();

    const states = [
      [NotificationBannerType.INFORMATION, NotificationBannerHeaderClass.INFORMATION, 'Important'],
      [NotificationBannerType.WARNING, NotificationBannerHeaderClass.WARNING, 'Warning'],
      [NotificationBannerType.ERROR, NotificationBannerHeaderClass.ERROR, 'Error'],
      [NotificationBannerType.SUCCESS, NotificationBannerHeaderClass.SUCCESS, 'Success']
    ] as const;

    for (const [bannerType, headerClass, headingText] of states) {
      const fixture = TestBed.createComponent(NotificationBannerComponent);
      fixture.componentInstance.notificationBannerConfig = {
        bannerType,
        headingText,
        description: 'There are 4 active flags on this case.',
        showLink: false,
        headerClass
      };
      fixture.detectChanges();
      const banner = fixture.nativeElement.querySelector('.govuk-notification-banner') as HTMLElement;
      expect(banner.textContent).toContain(headingText);
      expect(banner.classList).toContain(headerClass);
      fixture.destroy();
    }
  });

  for (const level of ['warning', 'success'] as const) {
    it(`updates ${level} translations asynchronously and releases them on clear`, () => {
      const translation = new Subject<string>();
      const service = new AlertService({ events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: () => translation } as unknown as ConstructorParameters<typeof AlertService>[1]);
      const messages: string[] = [];
      const subscription = service.alerts.subscribe(alert => { if (alert) messages.push(alert.message); });
      service[level]({ phrase: 'Synthetic message' });
      expect(messages).toEqual([]);
      translation.next('English source');
      translation.next('Welsh test translation');
      expect(messages).toEqual(['English source', 'Welsh test translation']);
      service.clear();
      expect(translation.observed).toBe(false);
      translation.next('late');
      expect(messages).toEqual(['English source', 'Welsh test translation']);
      subscription.unsubscribe();
    });
  }

  for (const [level, stream] of [['error', 'errors'], ['warning', 'warnings'], ['success', 'successes']] as const) {
    it(`publishes hot ${level} alerts on their own stream and clears it`, () => {
      const translate = vi.fn((phrase: string) => of(phrase));
      const translateWithReplacements = vi.fn((phrase: string, replacements: Record<string, string>) =>
        of(phrase.replace('{case}', replacements.case)));
      const service = new AlertService(
        { events: new Subject(), url: '/case' } as unknown as Router,
        { getTranslation$: translate, getTranslationWithReplacements$: translateWithReplacements } as unknown as RpxTranslationService
      );
      service[level]({ phrase: 'Earlier alert' });
      service[level]({ phrase: 'Earlier {case}', replacements: { case: 'case-1' } });

      const messages: (Alert | null)[] = [];
      const subscription = service[stream].subscribe(alert => messages.push(alert));
      expect(messages).toEqual([]);
      service[level]({ phrase: 'Current alert' });
      service[level]({ phrase: 'Current {case}', replacements: { case: 'case-2' } });
      service.clear();

      expect(translate).toHaveBeenLastCalledWith('Current alert');
      expect(translateWithReplacements).toHaveBeenLastCalledWith('Current {case}', { case: 'case-2' });
      expect(messages).toEqual([{ level, message: 'Current alert' }, { level, message: 'Current case-2' }, null]);
      subscription.unsubscribe();
      service.ngOnDestroy();
    });
  }

  it('honors route-specific preservation and only clears on an unpreserved navigation start', () => {
    const events = new Subject<NavigationStart | NavigationEnd>();
    const service = new AlertService(
      { events, url: '/cases/case-1/' } as unknown as Router,
      { getTranslation$: (phrase: string) => of(phrase) } as RpxTranslationService
    );
    expect(service.currentUrlIncludesInfo(true, ['case-1', '/cases'])).toBe(true);
    expect(service.currentUrlIncludesInfo(true, ['case-1', 'missing'])).toBe(false);
    expect(service.currentUrlIncludesInfo(false, ['case-1'])).toBe(false);
    expect(service.currentUrlIncludesInfo(false, ['case-2'])).toBe(true);

    service.setPreserveAlerts(true);
    expect(service.preserveMessages('Keep')).toBe('Keep');
    service.setPreserveAlerts(false);
    expect(service.preserveMessages('Clear')).toBe('');
    service.setPreserveAlerts(true, ['case-2']);
    expect(service.isPreserveAlerts()).toBe(false);
    service.setPreserveAlerts(true, ['case-1', '/cases']);
    expect(service.isPreserveAlerts()).toBe(true);
    service.success({ phrase: 'Kept through one navigation' });

    const clear = vi.spyOn(service, 'clear');
    events.next(new NavigationEnd(1, '/case-1', '/case-1'));
    expect(clear).not.toHaveBeenCalled();
    events.next(new NavigationStart(2, '/case-2'));
    expect(clear).not.toHaveBeenCalled();
    expect(service.isPreserveAlerts()).toBe(false);
    expect(service.preservedSuccess).toBe('Kept through one navigation');
    events.next(new NavigationStart(3, '/case-3'));
    expect(clear).toHaveBeenCalledOnce();
    expect(service.preservedSuccess).toBe('');
    service.ngOnDestroy();
  });

  it('releases router and translation subscriptions when the alert owner is destroyed', () => {
    const events = new Subject<NavigationStart>();
    const translation = new Subject<string>();
    const service = new AlertService({ events, url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: () => translation } as unknown as ConstructorParameters<typeof AlertService>[1]);
    service.warning({ phrase: 'Synthetic message' });
    expect(events.observed).toBe(true);
    expect(translation.observed).toBe(true);
    (service as AlertService & { ngOnDestroy(): void }).ngOnDestroy();
    expect(events.observed).toBe(false);
    expect(translation.observed).toBe(false);
  });

  it('shows the event-trigger failure message and preserves its rejection', async () => {
    const router = { events: new Subject<NavigationStart>(), url: '/cases/case-details/TEST/Type/123', navigate: vi.fn() };
    const translations = { getTranslation$: (phrase: string) => of((phrase || '').trim()) };
    const alerts = new AlertService(router as unknown as ConstructorParameters<typeof AlertService>[0], translations as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: string[] = [];
    const subscription = alerts.errors.subscribe(alert => { if (alert) messages.push(alert.message); });
    const failure = { status: 503, message: 'Unable to start the synthetic event' };
    const announceError = vi.fn();
    type Dependencies = ConstructorParameters<typeof EventTriggerResolver>;
    const resolver = new EventTriggerResolver(
      { getEventTrigger: () => throwError(() => failure) } as unknown as Dependencies[0],
      alerts,
      { get: () => of({}) } as unknown as Dependencies[2],
      { announceProfile: vi.fn() } as unknown as Dependencies[3],
      router as unknown as Dependencies[4],
      {} as Dependencies[5],
      { announceError } as unknown as Dependencies[6],
      {} as Dependencies[7],
      {} as Dependencies[8]
    );
    const route = {
      parent: { paramMap: convertToParamMap({ jurisdiction: 'TEST', caseType: 'Type', cid: '123' }) },
      paramMap: convertToParamMap({ eid: 'synthetic-event' }),
      queryParamMap: convertToParamMap({}), queryParams: {}, firstChild: null
    } as unknown as ActivatedRouteSnapshot;
    try {
      await expect(resolver.resolve(route)).rejects.toBe(failure);
      expect(messages).toEqual([failure.message]);
      expect(alerts.preservedError).toBe(failure.message);
      expect(announceError).toHaveBeenCalledExactlyOnceWith(failure);
      expect(router.navigate).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
      alerts.clear();
    }
  });

  for (const level of ['success', 'warning'] as const) {
    it(`does not replace a newer ${level} with a delayed error translation`, () => {
      const delayed = new Subject<string>();
      const service = new AlertService(
        { events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0],
        { getTranslation$: (value: string) => value === 'error' ? delayed : of(value) } as unknown as ConstructorParameters<typeof AlertService>[1]
      );
      const messages: string[] = [];
      const subscription = service.alerts.subscribe(alert => { if (alert) messages.push(`${alert.level}:${alert.message}`); });
      service.error({ phrase: 'error' });
      service[level]({ phrase: 'newer' });
      delayed.next('late error');
      expect(messages).toEqual([`${level}:newer`]);
      service.clear();
      subscription.unsubscribe();
    });
  }
  it('keeps a preserved error translated after the permitted navigation', () => {
    const events = new Subject<NavigationStart>();
    const translations = new BehaviorSubject('English');
    const service = new AlertService({ events, url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: () => translations } as unknown as ConstructorParameters<typeof AlertService>[1]);
    service.setPreserveAlerts(true);
    service.error({ phrase: 'Error' });
    expect(service.preservedError).toBe('English');
    events.next(new NavigationStart(1, '/next'));
    translations.next('Welsh test translation');
    expect(service.preservedError).toBe('Welsh test translation');
    events.next(new NavigationStart(2, '/next-again'));
    translations.next('late translation');
    expect(service.preservedError).toBe('');
  });
  it('keeps the newer error active when an error observer replaces it synchronously', () => {
    const first = new BehaviorSubject('first');
    const second = new BehaviorSubject('second');
    const service = new AlertService({ events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: (value: string) => value === 'first' ? first : second } as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: string[] = [];
    const legacyMessages: string[] = [];
    const legacySubscription = service.alerts.subscribe(alert => { if (alert) legacyMessages.push(alert.message); });
    const subscription = service.errors.subscribe(alert => {
      if (!alert) return;
      messages.push(alert.message);
      if (alert.message === 'first') service.error({ phrase: 'second' });
    });
    service.error({ phrase: 'first' });
    first.next('stale');
    service.clear();
    second.next('after clear');
    expect(messages).toEqual(['first', 'second']);
    expect(legacyMessages).toEqual(['second']);
    subscription.unsubscribe();
    legacySubscription.unsubscribe();
  });
  it('ignores late translations for a replaced error', () => {
    const first = new Subject<string>();
    const second = new Subject<string>();
    const service = new AlertService({ events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: (value: string) => value === 'first' ? first : second } as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: string[] = [];
    const subscription = service.errors.subscribe(alert => { if (alert) messages.push(alert.message); });
    service.error({ phrase: 'first' });
    service.error({ phrase: 'second' });
    second.next('current');
    first.next('stale');
    expect(messages).toEqual(['current']);
    service.clear();
    subscription.unsubscribe();
  });
  it('updates an active error when the translation arrives and stops after navigation clears it', () => {
    const events = new Subject<NavigationStart>();
    const translations = new BehaviorSubject('Unable to load case details. Please try again.');
    const service = new AlertService({ events, url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: () => translations } as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: string[] = [];
    const subscription = service.errors.subscribe(alert => { if (alert) messages.push(alert.message); });
    service.error({ phrase: 'Unable to load case details. Please try again.' });
    translations.next('Welsh test translation');
    expect(messages).toEqual(['Unable to load case details. Please try again.', 'Welsh test translation']);
    events.next(new NavigationStart(1, '/next'));
    translations.next('late translation');
    expect(messages).toEqual(['Unable to load case details. Please try again.', 'Welsh test translation']);
    subscription.unsubscribe();
  });
  it('uses the replacement translation stream for errors and stops it on clear', () => {
    const translations = new Subject<string>();
    const translate = vi.fn().mockReturnValue(translations);
    const service = new AlertService({ events: new Subject(), url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslationWithReplacements$: translate } as unknown as ConstructorParameters<typeof AlertService>[1]);
    const messages: string[] = [];
    const subscription = service.errors.subscribe(alert => { if (alert) messages.push(alert.message); });
    service.error({ phrase: 'Cannot open {case}', replacements: { case: '123' } });
    expect(translate).toHaveBeenCalledExactlyOnceWith('Cannot open {case}', { case: '123' });
    translations.next('Cannot open 123');
    service.clear();
    translations.next('late');
    expect(messages).toEqual(['Cannot open 123']);
    subscription.unsubscribe();
  });
  it('preserves a success through one navigation then clears it on the next', () => {
    const events = new Subject<NavigationStart>();
    const service = new AlertService({ events, url: '/case' } as unknown as ConstructorParameters<typeof AlertService>[0], { getTranslation$: (value: string) => of(value) } as unknown as ConstructorParameters<typeof AlertService>[1]);
    service.success({ phrase: 'Saved', preserve: true });
    expect(service.preservedSuccess).toBe('Saved');
    events.next(new NavigationStart(1, '/next'));
    expect(service.preservedSuccess).toBe('Saved');
    events.next(new NavigationStart(2, '/other'));
    expect(service.preservedSuccess).toBe('');
  });
});

describe('Event trigger resolver migration behavior', () => {
  function createResolver(parentParams: Record<string, string> | undefined, routeParams: Record<string, string>) {
    const eventTrigger = { id: 'event-1', case_id: 'case-123' };
    const getEventTrigger = vi.fn(() => of(eventTrigger));
    const navigate = vi.fn();
    const router = { url: '/tasks', navigate };
    const route = {
      parent: parentParams ? { paramMap: convertToParamMap(parentParams) } : undefined,
      paramMap: convertToParamMap(routeParams),
      params: routeParams,
      queryParamMap: convertToParamMap({}), queryParams: {}, firstChild: null
    } as unknown as ActivatedRouteSnapshot;
    type Dependencies = ConstructorParameters<typeof EventTriggerResolver>;
    const resolver = new EventTriggerResolver(
      { getEventTrigger } as unknown as Dependencies[0],
      { error: vi.fn(), setPreserveAlerts: vi.fn() } as unknown as Dependencies[1],
      { get: () => of({}) } as unknown as Dependencies[2],
      { announceProfile: vi.fn() } as unknown as Dependencies[3],
      router as unknown as Dependencies[4],
      {} as Dependencies[5],
      { announceError: vi.fn() } as unknown as Dependencies[6],
      {} as Dependencies[7],
      { getItem: vi.fn(() => null) } as unknown as Dependencies[8]
    );

    return { eventTrigger, getEventTrigger, navigate, resolver, route };
  }

  it('uses the case event route for existing cases and preserves case type for create-case events', async () => {
    const { eventTrigger, getEventTrigger, navigate, resolver, route } = createResolver(
      { jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123' }, { eid: 'event-1' }
    );

    await expect(resolver.resolve(route)).resolves.toBe(eventTrigger);

    expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'event-1', 'case-123', 'false');
    expect(navigate).not.toHaveBeenCalled();
    const createCase = createResolver({ jurisdiction: 'TEST', caseType: 'Type' }, { eid: 'event-1' });
    await expect(createCase.resolver.resolve(createCase.route)).resolves.toBe(createCase.eventTrigger);
    expect(createCase.getEventTrigger).toHaveBeenCalledExactlyOnceWith('Type', 'event-1', null, 'false');
  });

  it('uses current-route identifiers when the parent route does not contain them', async () => {
    const { eventTrigger, getEventTrigger, resolver, route } = createResolver({}, {
      jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123', eid: 'event-1'
    });

    await expect(resolver.resolve(route)).resolves.toBe(eventTrigger);

    expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'event-1', 'case-123', 'false');
  });

  it('uses current-route identifiers when the route has no parent', async () => {
    const { eventTrigger, getEventTrigger, resolver, route } = createResolver(undefined, {
      jurisdiction: 'TEST', caseType: 'Type', cid: 'case-123', eid: 'event-1'
    });

    await expect(resolver.resolve(route)).resolves.toBe(eventTrigger);

    expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'event-1', 'case-123', 'false');
  });

});

describe('Editor notifier migration contract', () => {
  it('replays the latest error to late subscribers without copying it', () => {
    const notifier = new ErrorNotifierService();
    const error = { status: 503 };
    notifier.announceError(error);
    let received: unknown;
    const subscription = notifier.error.subscribe(value => received = value);
    expect(received).toBe(error);
    subscription.unsubscribe();
  });
  it('replays the latest navigation to late subscribers without copying it', () => {
    const notifier = new NavigationNotifierService();
    const navigation = { action: 'open' };
    notifier.announceNavigation(navigation);
    let received: unknown;
    const subscription = notifier.navigation.subscribe(value => received = value);
    expect(received).toBe(navigation);
    subscription.unsubscribe();
  });
});
