import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, NavigationEnd, Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { PVP_DISPLAY_TEXT } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import {
  CaseFullAccessViewComponent, CaseNotifier, CaseViewerComponent, CaseViewerModule, DraftService, viewerRouting
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, AuthService, CaseField, CaseTab, CaseView, FieldType, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { Activity, ActivityPollingService, ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { ErrorNotifierService, NavigationNotifierService } from '@hmcts/rpx-xui-core-lib/case/feedback/state';
import { CurrentUserService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ConvertHrefToRouterService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/convert-href-to-router.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { userEvent } from 'vitest/browser';

export const registered = true;
let fixture: ComponentFixture<CaseFullAccessViewComponent> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; vi.restoreAllMocks(); });

function textField(id: string, value: string): CaseField {
  return Object.assign(new CaseField(), { id, label: id, value, display_context: 'READONLY',
    field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }) });
}
function details(): CaseView {
  return Object.assign(new CaseView(), {
    case_id: '1234567890123456', state: { title_display: '' },
    case_type: { id: 'Synthetic', jurisdiction: { id: 'TEST' }, printEnabled: true },
    triggers: [{ id: 'edit', name: 'Edit case', order: 1 }, { id: 'hidden', name: 'Hidden event', order: 2 }],
    metadataFields: [textField('allowed', 'No')], tabs: [
      Object.assign(new CaseTab(), { id: 'later', label: 'Later', order: 2, fields: [textField('laterValue', 'Second tab value')] }),
      Object.assign(new CaseTab(), { id: 'overview', label: 'Overview', order: 1, fields: [textField('summary', 'Visible case summary')] }),
      Object.assign(new CaseTab(), { id: 'secret', label: 'Conditional tab', order: 0, show_condition: 'allowed="Yes"', fields: [textField('secret', 'Conditional content')] })
    ]
  });
}
interface ViewerFixtureOptions {
  print?: boolean;
  selector?: boolean;
  activityEnabled?: boolean;
  prependedTabs?: CaseTab[];
  appendedTabs?: CaseTab[];
  welshLabels?: Readonly<Record<string, string>>;
  routes?: Routes;
}

async function configureViewer(caseDetails: CaseView, options: ViewerFixtureOptions = {}) {
  const errors = new Subject<unknown>();
  const routes = new Subject<NavigationEnd>();
  const navigate = vi.fn().mockResolvedValue(true);
  const announceError = vi.fn((value: unknown) => errors.next(value));
  const activity = new Subject();
  const language = options.welshLabels ? 'cy' : 'en';
  let storedUserDetails: string | null = null;
  const sessionStorage = {
    getItem: (key: string) => key === 'userDetails' ? storedUserDetails : null,
    setItem: (key: string, value: string) => { if (key === 'userDetails') storedUserDetails = value; },
    removeItem: (key: string) => { if (key === 'userDetails') storedUserDetails = null; }
  };
  // Retained viewer/payment integration is outside this viewer-only fixture; real viewer children stay compiled.
  TestBed.overrideModule(MediaViewerModule, { set: { imports: [], declarations: [], exports: [], providers: [] } });
  await TestBed.configureTestingModule({
    imports: [CaseViewerModule, StoreModule.forRoot({}), EffectsModule.forRoot([])],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations(), provideCoreMarkdown(), RpxTranslatePipe,
      AuthService, HttpService, HttpErrorService, LoadingService,
      { provide: AbstractAppConfig, useValue: {
        getEventsToHide: () => ['hidden'],
        getActivityUrl: () => options.activityEnabled ? '/activity' : '',
        getActivityBatchCollectionDelayMs: () => 60_000,
        getActivityMaxRequestPerBatch: () => 30,
        getActivityNexPollRequestMs: () => 60_000,
        getActivityRetry: () => 0
      } },
      ...(options.routes ? [provideRouter(options.routes, withComponentInputBinding())] : [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { case: caseDetails }, params: {}, queryParams: {} } } },
        { provide: Router, useValue: { events: routes, navigate, createUrlTree: (): null => null, serializeUrl: () => '' } },
        { provide: Location, useValue: { path: () => '/cases#Overview', subscribe: () => ({ unsubscribe: (): void => undefined }) } }
      ]),
      { provide: RpxTranslationService, useValue: {
        language$: new BehaviorSubject(language), language,
        getTranslation$: (value: string) => of(options.welshLabels?.[value] ?? value),
        getTranslationWithReplacements$: (value: string, replacements: Record<string, string> = {}, literals: Record<string, string> = {}) =>
          of(value.replace(/%([\w]+)%/g, (_token: string, key: string) => literals[key] ?? replacements[key] ?? `%${key}%`))
      } },
      ...(!options.activityEnabled ? [{ provide: ActivityPollingService, useValue: { isEnabled: false, subscribeToActivity: () => activity } }] : []),
      { provide: ErrorNotifierService, useValue: { errorSource: errors, announceError } },
      { provide: AlertService, useValue: { clear: vi.fn() } },
      { provide: DraftService, useValue: { deleteDraft: vi.fn() } },
      { provide: NavigationNotifierService, useValue: { announceNavigation: vi.fn() } },
      { provide: ConvertHrefToRouterService, useValue: { getHrefMarkdownLinkContent: () => of('Default'), callAngularRouter: vi.fn() } },
      { provide: SessionStorageService, useValue: sessionStorage },
      { provide: LinkedCasesService, useValue: { resetLinkedCaseData: vi.fn() } },
      { provide: CaseFlagStateService, useValue: { resetInitialCaseFlags: vi.fn() } }
    ]
  }).compileComponents();
  const activityService = options.activityEnabled ? TestBed.inject(ActivityService) : undefined;
  const http = TestBed.inject(HttpTestingController);
  if (activityService) {
    CurrentUserService.writeUserInfo(TestBed.inject(SessionStorageService), {
      id: 'viewer-user', token: 'Bearer viewer-token', forename: 'Synthetic', surname: 'Viewer',
      email: 'viewer@example.invalid', active: true, roles: []
    });
    expect(storedUserDetails).not.toContain('viewer-token');
    activityService.verifyUserIsAuthorized();
    const authorization = http.expectOne('/activity/cases/0/activity');
    expect(authorization.request.headers.get('Authorization')).toBe('Bearer viewer-token');
    authorization.flush([]);
  }
  return {
    errors,
    routes,
    navigate,
    announceError,
    activityHttp: options.activityEnabled ? http : undefined
  };
}

async function mount(caseDetails = details(), options: ViewerFixtureOptions = {}) {
  const environment = await configureViewer(caseDetails, options);
  fixture = TestBed.createComponent(CaseFullAccessViewComponent);
  fixture.componentRef.setInput('caseDetails', caseDetails);
  fixture.componentRef.setInput('hasPrint', options.print ?? true);
  fixture.componentRef.setInput('hasEventSelector', options.selector ?? true);
  fixture.componentRef.setInput('prependedTabs', options.prependedTabs ?? []);
  fixture.componentRef.setInput('appendedTabs', options.appendedTabs ?? []);
  document.body.appendChild(fixture.nativeElement);
  await render();
  return {
    ...environment,
    view: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    activityPolling: options.activityEnabled ? TestBed.inject(ActivityPollingService) : undefined
  };
}
async function render() {
  fixture!.changeDetectorRef.markForCheck();
  fixture!.detectChanges();
  await fixture!.whenStable();
  fixture!.detectChanges();
}

describe('Full-access case viewer rendered contracts', () => {
  it('uses supplied case details before route data and renders later supplied tab changes', async () => {
    const routeDetails = details();
    routeDetails.case_type.id = 'RouteCaseType';
    routeDetails.metadataFields = [textField('[ACCESS_PROCESS]', 'STANDARD'), textField('[ACCESS_GRANTED]', 'BASIC')];
    const suppliedDetails = details();
    suppliedDetails.case_type.id = 'InputCaseType';
    suppliedDetails.metadataFields = [textField('[ACCESS_PROCESS]', 'CHALLENGED'), textField('[ACCESS_GRANTED]', 'SPECIFIC')];
    suppliedDetails.tabs = [
      Object.assign(new CaseTab(), { id: 'input-overview', label: 'Input overview', order: 1, fields: [] }),
      Object.assign(new CaseTab(), { id: 'input-extra', label: 'Input extra tab', order: 2, fields: [] })
    ];
    TestBed.overrideProvider(CaseNotifier, { useValue: { caseView: new Subject<CaseView>().asObservable() } });
    await configureViewer(routeDetails);
    const viewer = TestBed.createComponent(CaseViewerComponent);
    const root = viewer.nativeElement as HTMLElement;
    const tabLabels = () => Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent.trim());

    try {
      viewer.componentRef.setInput('caseDetails', suppliedDetails);
      viewer.componentRef.setInput('hasPrint', false);
      viewer.componentRef.setInput('hasEventSelector', false);
      viewer.detectChanges();
      await viewer.whenStable();
      viewer.detectChanges();

      expect(viewer.componentInstance.caseDetails).toBe(suppliedDetails);
      expect(viewer.componentInstance.caseDetails.case_type.id).toBe('InputCaseType');
      expect(viewer.componentInstance.caseDetails.tabs[0].id).toBe('input-overview');
      expect(viewer.componentInstance.userAccessType).toBe('CHALLENGED');
      expect(viewer.componentInstance.accessGranted).toBe(true);
      expect(tabLabels()).toEqual(['Input overview', 'Input extra tab']);

      const updatedDetails = { ...suppliedDetails, tabs: [suppliedDetails.tabs[0]] };
      viewer.componentRef.setInput('caseDetails', updatedDetails);
      viewer.detectChanges();
      await viewer.whenStable();
      viewer.detectChanges();

      expect(viewer.componentInstance.caseDetails).toBe(updatedDetails);
      expect(tabLabels()).toEqual(['Input overview']);
    } finally {
      viewer.destroy();
    }
  });

  it('renders active activity banners after the initial viewer render and a batched poll response', async () => {
    const caseDetails = details();
    const { root, activityPolling, activityHttp } = await mount(caseDetails, { activityEnabled: true });

    expect(root.querySelector('ccd-activity .activityComponent')).not.toBeNull();
    expect(root.querySelector('ccd-activity-banner')).toBeNull();

    const viewActivity = activityHttp!.expectOne(request =>
      request.url === `/activity/cases/${caseDetails.case_id}/activity` && request.method === 'POST'
    );
    expect(viewActivity.request.body).toEqual({ activity: 'view' });
    viewActivity.flush([]);

    activityPolling!.flushRequests();
    activityHttp!.expectOne(request =>
      request.url === `/activity/cases/${caseDetails.case_id}/activity` && request.method === 'GET'
    ).flush([Object.assign(new Activity(), {
      caseId: caseDetails.case_id,
      editors: [{ forename: 'Synthetic', surname: 'Editor' }],
      viewers: [{ forename: 'Synthetic', surname: 'Viewer' }],
      unknownEditors: 0,
      unknownViewers: 0
    })]);
    await render();

    expect(Array.from(root.querySelectorAll('ccd-activity-banner')).map(banner => banner.getAttribute('bannerType')))
      .toEqual(['editor', 'viewer']);
    expect(root.textContent).toContain('This case is being updated by Synthetic Editor');
    expect(root.textContent).toContain('Synthetic Viewer is viewing this case');
    activityHttp!.verify();
  });

  it('sorts and filters tabs using actual case values and renders the selected real field reader', async () => {
    const { view, root } = await mount();
    expect(Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent!.trim())).toEqual(['Overview', 'Later']);
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Visible case summary');
    expect(root.textContent).not.toContain('Conditional content');
    expect(view.formGroup.get('data')!.value).toMatchObject({ allowed: 'No', summary: 'Visible case summary' });
    (root.querySelectorAll<HTMLElement>('[role="tab"]')[1]).click();
    await render();
    expect(root.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain('Later');
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Second tab value');
  });

  it('omits the tablist when a hidden CCD tab suppresses its configured duplicate', async () => {
    const caseDetails = details();
    caseDetails.tabs = caseDetails.tabs.filter(tab => tab.id === 'secret');
    const duplicate = Object.assign(new CaseTab(), { id: 'secret', label: 'Configured duplicate', fields: [] });

    const { view, root } = await mount(caseDetails, { prependedTabs: [duplicate] });

    expect(view.viewerTabs).toEqual([]);
    expect(root.querySelector('[role="tablist"]')).toBeNull();
  });

  it('preserves CCD special-tab positions and prepends only missing special tabs', async () => {
    const caseDetails = details();
    caseDetails.tabs = [
      Object.assign(new CaseTab(), { id: 'overview', label: 'Overview', order: 1, fields: [textField('summary', 'Visible summary')] }),
      Object.assign(new CaseTab(), {
        id: 'ccdTasks', label: 'CCD tasks', order: 2,
        fields: [textField('TaskLauncher', '')]
      }),
      Object.assign(new CaseTab(), { id: 'caseNotes', label: 'Case notes', order: 3, fields: [] })
    ];
    const rolesFallback = Object.assign(new CaseTab(), { id: 'roles-and-access', label: 'Roles and access', fields: [] });

    const { view, root } = await mount(caseDetails, { prependedTabs: [rolesFallback] });

    expect(Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent!.trim())).toEqual([
      'Roles and access', 'Overview', 'CCD tasks', 'Case notes'
    ]);
    expect(view.viewerTabs.map(tab => tab.contentType)).toEqual(['roles-and-access', 'case', 'tasks', 'case']);
  });

  it('renders CCD special tabs in CCD order without fallback duplicates', async () => {
    const caseDetails = details();
    caseDetails.tabs = [
      Object.assign(new CaseTab(), { id: 'overview', label: 'Overview', order: 1, fields: [textField('summary', 'Visible summary')] }),
      Object.assign(new CaseTab(), {
        id: 'ccdTasks', label: 'CCD tasks', order: 2,
        fields: [textField('TaskLauncher', '')]
      }),
      Object.assign(new CaseTab(), {
        id: 'ccdRoles', label: 'CCD roles', order: 3,
        fields: [textField('RolesLauncher', '')]
      }),
      Object.assign(new CaseTab(), {
        id: 'ccdHearings', label: 'CCD hearings', order: 4,
        fields: [textField('HearingsLauncher', '')]
      }),
      Object.assign(new CaseTab(), { id: 'caseNotes', label: 'Case notes', order: 5, fields: [] })
    ];
    const fallbackTabs = [
      Object.assign(new CaseTab(), { id: 'tasks', label: 'Tasks', fields: [] }),
      Object.assign(new CaseTab(), { id: 'roles-and-access', label: 'Roles and access', fields: [] })
    ];
    const hearingsFallback = Object.assign(new CaseTab(), { id: 'hearings', label: 'Hearings', fields: [] });

    const { view, root } = await mount(caseDetails, {
      selector: false,
      prependedTabs: fallbackTabs,
      appendedTabs: [hearingsFallback]
    });

    expect(Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent!.trim())).toEqual([
      'Overview', 'CCD tasks', 'CCD roles', 'CCD hearings', 'Case notes'
    ]);
    expect(view.viewerTabs.map(tab => tab.contentType)).toEqual([
      'case', 'tasks', 'roles-and-access', 'hearings', 'case'
    ]);

    const taskTab = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'))
      .find(tab => tab.textContent!.trim() === 'CCD tasks')!;
    await userEvent.click(taskTab);
    await render();
    expect(root.querySelector('exui-tasks-ce')).not.toBeNull();
  });

  it('selects the rendered tab after route navigation and releases route listeners on destroy', async () => {
    const { root, view, routes, errors } = await mount();
    expect(routes.observed).toBe(true);
    routes.next(new NavigationEnd(7, '/cases#Later', '/cases#Later'));
    await render();
    expect(root.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain('Later');
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Second tab value');
    const ownedRouteSubs = (view as unknown as { subs: Array<{ closed: boolean }> }).subs;
    expect(ownedRouteSubs.some(sub => !sub.closed)).toBe(true);
    fixture!.destroy(); fixture = undefined;
    // The module's CaseResolver also observes Router events for its own lifetime.
    expect(ownedRouteSubs.every(sub => sub.closed)).toBe(true);
    expect(errors.observed).toBe(false);
    routes.next(new NavigationEnd(8, '/cases#Overview', '/cases#Overview'));
    expect(view.selectedTabIndex).toBe(1);
  });

  it('selects a visible Welsh case tab from its English fragment and prefers a rendered label', async () => {
    const caseDetails = details();
    caseDetails.tabs[0].label = 'Case notes';
    caseDetails.tabs.push(Object.assign(new CaseTab(), {
      id: 'related-notes', label: 'Nodiadau achos', order: 3, fields: [textField('related', 'Related notes value')]
    }));
    const { root, routes, view } = await mount(caseDetails, {
      welshLabels: { 'Case notes': 'Nodiadau achos', 'Nodiadau achos': 'Nodiadau eraill' }
    });

    const headers = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'));
    expect(headers.map(header => header.textContent?.trim())).toEqual(['Overview', 'Nodiadau achos', 'Nodiadau eraill']);
    const [overview, notes, related] = headers;
    expect(overview.getAttribute('aria-selected')).toBe('true');

    routes.next(new NavigationEnd(7, '/cases#Conditional%20tab', '/cases#Conditional%20tab'));
    await render();
    expect(overview.getAttribute('aria-selected')).toBe('true');

    routes.next(new NavigationEnd(8, '/cases#Case%20notes', '/cases#Case%20notes'));
    await render();
    expect(notes.getAttribute('aria-selected')).toBe('true');
    expect(notes.id).toMatch(/^mat-tab-group-[\w-]+-label-\d+$/);
    const notesPanel = Array.from(root.querySelectorAll('[role="tabpanel"]'))
      .find(panel => panel.id === notes.getAttribute('aria-controls'));
    expect(notesPanel?.textContent).toContain('Second tab value');

    routes.next(new NavigationEnd(9, '/cases#Overview', '/cases#Overview'));
    await render();
    expect(overview.getAttribute('aria-selected')).toBe('true');

    routes.next(new NavigationEnd(10, '/cases#Nodiadau%20achos', '/cases#Nodiadau%20achos'));
    await render();
    expect(notes.getAttribute('aria-selected')).toBe('true');
    expect(related.getAttribute('aria-selected')).toBe('false');

    routes.next(new NavigationEnd(11, '/cases#Overview', '/cases#Overview'));
    await render();
    expect(overview.getAttribute('aria-selected')).toBe('true');

    vi.spyOn(TestBed.inject(Location), 'path').mockReturnValue('/cases#Case%20notes');
    view.organiseTabPosition();
    await render();
    expect(notes.getAttribute('aria-selected')).toBe('true');
  });

  it('keeps the fragment on the selected case tab when two Welsh labels match', async () => {
    const caseDetails = details();
    caseDetails.tabs[0].label = 'Case notes';
    caseDetails.tabs.push(Object.assign(new CaseTab(), {
      id: 'contact-notes', label: 'Contact notes', order: 3, fields: [textField('contact', 'Contact notes value')]
    }));
    const { root, routes, navigate, view } = await mount(caseDetails, {
      welshLabels: { 'Case notes': 'Nodiadau achos', 'Contact notes': 'Nodiadau achos' }
    });

    const [overview, caseNotes, contactNotes] = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'));
    expect([overview, caseNotes, contactNotes].map(header => header.textContent?.trim()))
      .toEqual(['Overview', 'Nodiadau achos', 'Nodiadau achos']);
    expect(overview.getAttribute('aria-selected')).toBe('true');

    const location = TestBed.inject(Location);
    const path = vi.spyOn(location, 'path');
    const tabChanged = vi.spyOn(view, 'tabChanged');
    const casePath = '/cases/case-details/TEST/Synthetic/1234567890123456';
    const savedFragment = casePath + '#CONTACT%20%20NOTES';
    let nextNavigationId = 7;
    let echoedNavigation = Promise.resolve();
    const relay = (url: string) => {
      path.mockReturnValue(url);
      routes.next(new NavigationEnd(nextNavigationId++, url, url));
    };
    navigate.mockImplementation((commands: string[], extras?: { fragment?: string }) => {
      const url = '/' + commands.join('/') + (extras?.fragment ? '#' + encodeURIComponent(extras.fragment) : '');
      if (url !== location.path(true)) {
        echoedNavigation = Promise.resolve().then(() => relay(url));
      }
      return echoedNavigation.then(() => true);
    });
    navigate.mockClear();

    relay(savedFragment);
    await render();
    await echoedNavigation;
    await render();

    expect(tabChanged).toHaveBeenCalledWith(2);
    expect({
      path: location.path(true),
      rewrittenFragments: navigate.mock.calls.map(([, extras]) => extras?.fragment),
      firstNotesSelected: caseNotes.getAttribute('aria-selected'),
      secondNotesSelected: contactNotes.getAttribute('aria-selected')
    }).toEqual({
      path: savedFragment, rewrittenFragments: [], firstNotesSelected: 'false', secondNotesSelected: 'true'
    });
    const panel = Array.from(root.querySelectorAll('[role="tabpanel"]'))
      .find(candidate => candidate.id === contactNotes.getAttribute('aria-controls'));
    expect(panel?.textContent).toContain('Contact notes value');

    relay(casePath);
    contactNotes.focus();
    expect(document.activeElement).toBe(contactNotes);
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(overview);
    await userEvent.keyboard('{Enter}');
    await render();
    await echoedNavigation;
    await render();
    expect(navigate).toHaveBeenCalledWith(
      ['cases', 'case-details', 'TEST', 'Synthetic', '1234567890123456'],
      { fragment: 'Overview' }
    );
    expect(location.path(true)).toBe(casePath + '#Overview');
    expect(overview.getAttribute('aria-selected')).toBe('true');
  });

  it('links Print to the printer for the current case', async () => {
    const caseDetails = details();
    await configureViewer(caseDetails, {
      routes: [{
        path: 'cases/case-details/:jurisdiction/:caseType/:cid',
        children: [
          {
            path: '',
            pathMatch: 'full',
            component: CaseFullAccessViewComponent,
            data: {
              case: caseDetails,
              caseDetails,
              hasPrint: true,
              hasEventSelector: true,
              prependedTabs: [],
              appendedTabs: []
            }
          },
          ...viewerRouting
        ]
      }]
    });
    const harness = await RouterTestingHarness.create();
    const casePath = '/cases/case-details/TEST/Synthetic/1234567890123456';
    await harness.navigateByUrl(casePath, CaseFullAccessViewComponent);

    const print = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('#case-viewer-control-print');
    expect(print?.textContent.trim()).toBe('Print');
    expect(print?.getAttribute('href')).toBe(casePath + '/print');
  });

  it('renders print only when both host and case configuration allow it and the case is not a draft', async () => {
    const { root } = await mount();
    expect(root.querySelector<HTMLAnchorElement>('#case-viewer-control-print')).not.toBeNull();
    fixture!.componentRef.setInput('hasPrint', false);
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
    fixture!.componentRef.setInput('hasPrint', true);
    fixture!.componentInstance.caseDetails.case_type.printEnabled = false;
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
    fixture!.componentInstance.caseDetails.case_type.printEnabled = true;
    fixture!.componentInstance.caseDetails.case_id = 'DRAFT123';
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
  });

  it('hides print and event controls when the host disables both inputs', async () => {
    const { root } = await mount(details(), { print: false, selector: false });
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
    expect(root.querySelector('ccd-event-trigger')).toBeNull();
  });

  it('filters hidden events and disables the real Go button for callback errors until the selection changes', async () => {
    const { root, errors, view } = await mount();
    const select = root.querySelector<HTMLSelectElement>('ccd-event-trigger select')!;
    expect(Array.from(select.options).map(option => option.textContent!.trim())).toEqual(['Edit case']);
    const button = root.querySelector<HTMLButtonElement>('ccd-event-trigger button')!;
    expect(button.disabled).toBe(false);
    errors.next({ status: 400, callbackErrors: ['Synthetic callback rejection'] });
    await render();
    expect(button.disabled).toBe(true);
    expect(root.querySelector('#errors')!.textContent).toContain('Synthetic callback rejection');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await render();
    expect(button.disabled).toBe(false);
    expect(view.ignoreWarning).toBe(false);
    expect(button.textContent!.trim()).toBe('Go');
  });

  it('shows specific validation errors and ignores access-denied notifications without replacing the current case', async () => {
    const { root, errors, view } = await mount();
    const original = view.caseDetails;
    const callbackErrors: unknown[] = [];
    const callbackSubscription = view.callbackErrorsSubject.subscribe(error => callbackErrors.push(error));
    for (const status of [401, 403]) {
      errors.next({ status, message: 'Do not display denied details' });
      await render();
      expect(root.textContent).not.toContain('Do not display denied details');
      expect(view.error).toBeUndefined();
      expect(callbackErrors).toEqual([]);
    }
    callbackSubscription.unsubscribe();
    errors.next({ status: 400, message: 'Fix the entered field', details: { field_errors: [{ message: 'Answer is required' }] } });
    await render();
    expect(root.querySelector('#edit-case-event_error-details-heading')!.textContent).toContain('The callback data failed validation');
    expect(root.textContent).toContain('Answer is required');
    expect(root.querySelector('#edit-case-event_error-summary-heading')).toBeNull();
    expect(view.caseDetails).toBe(original);
    fixture!.destroy(); fixture = undefined;
    expect(errors.observed).toBe(false);
  });

  it('routes non-denied 400, 404 and 500 notifications to the callback stream and clears event submission', async () => {
    const { errors, view } = await mount();
    const callbackErrors: unknown[] = [];
    const subscription = view.callbackErrorsSubject.subscribe(error => callbackErrors.push(error));
    try {
      for (const status of [400, 404, 500]) {
        const error = { status, message: `Synthetic ${status} failure` };
        view.isEventButtonClicked = true;
        errors.next(error);
        expect(view.error).toBe(error);
        expect(view.isEventButtonClicked).toBe(false);
        expect(callbackErrors.at(-1)).toBe(error);
      }
      expect(callbackErrors).toHaveLength(3);
    } finally {
      subscription.unsubscribe();
    }
  });

  for (const external of [false, true]) {
    it(`keeps active case-flag notifications ${external ? 'hidden for external' : 'visible for internal'} display mode`, async () => {
      const data = details();
      data.tabs.push(Object.assign(new CaseTab(), { id: 'flags', label: 'Case flags', order: 3, fields: [
        Object.assign(new CaseField(), { id: 'launcher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' }, display_context_parameter: external ? '#ARGUMENT(READ,EXTERNAL)' : '#ARGUMENT(READ)' }),
        Object.assign(new CaseField(), { id: 'partyFlags', field_type: { id: 'Flags', type: 'Complex', complex_fields: [] },
          value: { details: [{ id: 'active', value: { name: 'Synthetic concern', flagCode: 'PF0003', status: 'Active' } }, { id: 'inactive', value: { status: 'Inactive' } }] } })
      ] }));
      const { root, view } = await mount(data);
      expect(view.activeCaseFlags).toBe(true);
      expect(view.caseFlagsExternalUser).toBe(external);
      const banner = root.querySelector('ccd-notification-banner');
      if (external) expect(banner).toBeNull();
      else {
        expect(banner!.textContent).toContain('There is 1 active flag on this case.');
        expect(banner!.textContent).not.toContain(PVP_DISPLAY_TEXT);
        expect(banner!.querySelector('a')!.textContent).toBe('View case flags');
      }
    });
  }
});
