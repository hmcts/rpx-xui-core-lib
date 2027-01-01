import { CommonModule, Location } from '@angular/common';
import { Component, Input, NO_ERRORS_SCHEMA, NgZone, Pipe, PipeTransform, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { By } from '@angular/platform-browser';
import { RpxTranslatePipe, RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of, Subject } from 'rxjs';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CaseView } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/case-view.model';
import { CaseViewerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-viewer.component';
import { CaseFullAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component';
import { CaseBasicAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-basic-access-view/case-basic-access-view.component';
import { CaseReviewSpecificAccessRejectComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-review-specific-access-reject/case-review-specific-access-reject.component';
import { CaseSpecificAccessSuccessComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-specific-access-success/case-specific-access-success.component';
import { CallbackErrorsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/error/callback-errors.component';
import { EventTriggerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-trigger/event-trigger.component';
import { CaseNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case.notifier';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import { ConvertHrefToRouterService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/convert-href-to-router.service';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services';
import { OrderService } from '../../projects/core-lib/case/editor-source/lib/shared/services/order/order.service';
import { ActivityPollingService, AlertService, DraftService, ErrorNotifierService, LoadingService, NavigationNotifierService, SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { CcdTabFieldsPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-tab-fields.pipe';
import { FieldReadModule, PlaceholderService, READ_FIELD_RESOLVER, ReadTextFieldComponent } from '../../projects/core-lib/case/read-fields/public-api';
import { FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { NotificationBannerModule } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

@Component({ selector: 'cut-alert', template: '<div><ng-content></ng-content></div>', standalone: false })
class AlertStub {
  @Input() public type: string;
}

@Component({ selector: 'ccd-loading-spinner', template: '', standalone: false })
class LoadingSpinnerStub {}

@Component({ selector: 'editor-test-route-target', template: '', standalone: false })
class RouteTargetStub {}

let fixture: ReturnType<typeof TestBed.createComponent<CaseViewerComponent>>;
let caseView: Subject<CaseView>;

export async function createCaseViewerHost(accessProcess: string, accessGranted: string) {
  const routeCase = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', jurisdiction: { id: 'IA' }, printEnabled: true },
    tabs: [],
    basicFields: { caseNameHmctsInternal: 'Fictional case' },
    metadataFields: [
      { id: '[ACCESS_PROCESS]', value: accessProcess },
      { id: '[ACCESS_GRANTED]', value: accessGranted }
    ]
  } as unknown as CaseView;

  return createHost({ case: routeCase });
}

export async function createCaseViewerFullAccessHost(mode?: 'delayed-trigger-failure') {
  const tabLabels = [
    'Overview',
    'Case history and previous events',
    'Documents and correspondence',
    'Applications and hearing outcomes',
    'People and organisations involved',
    'Linked cases and references',
    'Financial details and payments',
    'Orders, directions and deadlines'
  ];
  const routeCase = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', jurisdiction: { id: 'IA' } },
    triggers: [{ id: 'edit', name: 'Edit case', order: 1 }],
    tabs: tabLabels.map((label, index) => ({
      id: `tab-${index}`,
      label,
      defaultFocus: index === 0,
      fields: [{ id: `summary-${index}`, label: 'Summary', value: index === 0 ? 'Fictional summary' : `${label} details`, field_type: { id: 'Text', type: 'Text' } }]
    })),
    metadataFields: []
  } as unknown as CaseView;
  return createHost({ case: routeCase }, mode === 'delayed-trigger-failure');
}

export async function createCaseFlagsBannerHost() {
  const routeCase = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', jurisdiction: { id: 'IA' } },
    triggers: [],
    tabs: [
      { id: 'overview', label: 'Overview', order: 1, fields: [{ id: 'summary', label: 'Summary', value: 'Fictional summary', field_type: { id: 'Text', type: 'Text' } }] },
      { id: 'financial', label: 'Financial details and payments', order: 2, fields: [] },
      { id: 'flags', label: 'Case flags', order: 3, fields: [
        { id: 'launcher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' }, display_context_parameter: '#ARGUMENT(READ)' },
        { id: 'partyFlags', field_type: { id: 'Flags', type: 'Complex', complex_fields: [] },
          value: { details: [{ id: 'active', value: { name: 'Synthetic concern', status: 'Active' } }] } }
      ] }
    ],
    metadataFields: []
  } as unknown as CaseView;
  return createHost({ case: routeCase });
}

export async function createPvpCollectionBannerHost() {
  const routeCase = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', jurisdiction: { id: 'IA' } },
    triggers: [],
    tabs: [{ id: 'flags', label: 'Case flags', order: 1, fields: [
      { id: 'launcher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' }, display_context_parameter: '#ARGUMENT(READ)' },
      { id: 'partyFlags', field_type: { id: 'Flags', type: 'Complex', complex_fields: [] },
        value: { details: [{ id: 'ordinary', value: { flagCode: 'PF0003', status: 'Active' } }] } },
      { id: 'collectionFlags', field_type: { id: 'Collection', type: 'Collection', collection_field_type: { id: 'Flags', type: 'Complex', complex_fields: [] } },
        value: [{ id: 'collection-item-1', value: { details: [{ id: 'pvp', value: { flagCode: 'PF0021', status: 'Active' } }] } }] }
    ] }],
    metadataFields: []
  } as unknown as CaseView;
  return createHost({ case: routeCase });
}

export function alignCaseViewerTabFromFragment(label: string) {
  const view = fixture.debugElement.query(By.directive(CaseFullAccessViewComponent))
    .componentInstance as CaseFullAccessViewComponent;
  const fragmentPath = `/cases/case-details/IA/civil/CASE-123#${encodeURIComponent(label)}`;
  (view as unknown as { location: Pick<Location, 'path'> }).location = { path: () => fragmentPath };
  view.organiseTabPosition();
  fixture.changeDetectorRef.detectChanges();
}

export function caseViewerUsesNoopNgZone(): boolean {
  return TestBed.inject(NgZone).constructor.name === 'NoopNgZone';
}

export function readCaseViewerTabScrollDistance(): number {
  const view = fixture.debugElement.query(By.directive(CaseFullAccessViewComponent))
    .componentInstance as CaseFullAccessViewComponent;
  return (view.tabGroup as unknown as { _tabHeader?: { scrollDistance?: number } })?._tabHeader?.scrollDistance ?? 0;
}

export function notifyCaseViewerCallbackErrors() {
  TestBed.inject(ErrorNotifierService).announceError({
    status: 400,
    callbackWarnings: ['Synthetic event warning'],
    details: { eventId: 'edit' }
  });
}

export async function createCaseViewerNotifierHost() {
  return createHost({});
}

export function emitCaseViewerDetails(accessProcess: string, accessGranted: string) {
  const caseDetails = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', jurisdiction: { id: 'IA' }, printEnabled: true },
    tabs: [],
    metadataFields: [
      { id: '[ACCESS_PROCESS]', value: accessProcess },
      { id: '[ACCESS_GRANTED]', value: accessGranted }
    ]
  } as unknown as CaseView;
  caseView.next(caseDetails);
  fixture.changeDetectorRef.detectChanges();
}

export function readCaseViewerRequestUrl() {
  const component = fixture.debugElement.query(By.directive(CaseBasicAccessViewComponent)).componentInstance as CaseBasicAccessViewComponent;
  return component.getRequestUrl(component.accessType);
}

export async function createCaseAccessOutcomeHost(outcome: 'success' | 'rejected') {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CaseReviewSpecificAccessRejectComponent, CaseSpecificAccessSuccessComponent, TranslateStub],
    providers: [{
      provide: ActivatedRoute,
      useValue: {
        snapshot: {
          params: { cid: '1234123412341234' },
          data: {
            case: {
              case_id: 'CASE-123',
              case_type: { id: 'civil', jurisdiction: { id: 'IA' } }
            }
          }
        }
      }
    }]
  }).compileComponents();

  const fixture = outcome === 'rejected'
    ? TestBed.createComponent(CaseReviewSpecificAccessRejectComponent)
    : TestBed.createComponent(CaseSpecificAccessSuccessComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  return true;
}

async function createHost(routeData: Record<string, unknown>, delayedTriggerFailure = false) {
  // Match Manage Cases only on the dedicated event resolver failure page.
  if (delayedTriggerFailure) {
    await import('zone.js');
  }
  TestBed.resetTestingModule();
  caseView = new Subject<CaseView>();

  await TestBed.configureTestingModule({
    imports: [CommonModule, FieldReadModule, CaseReferenceModule, NotificationBannerModule, MatTabsModule, ReactiveFormsModule, RouterModule.forRoot([{ path: '**', component: RouteTargetStub }]), RpxTranslationPipeModule],
    declarations: [CaseViewerComponent, CaseBasicAccessViewComponent, CaseFullAccessViewComponent, CallbackErrorsComponent, EventTriggerComponent, AlertStub, LoadingSpinnerStub, RouteTargetStub, CcdTabFieldsPipe],
    schemas: [NO_ERRORS_SCHEMA],
    providers: [
      ...(delayedTriggerFailure ? [provideZoneChangeDetection()] : []),
      { provide: ActivatedRoute, useValue: { snapshot: { data: routeData } } },
      { provide: CaseNotifier, useValue: { caseView } },
      { provide: AbstractAppConfig, useValue: { getEventsToHide: (): string[] => [] } },
      { provide: OrderService, useValue: { sort: (items: unknown[]) => items ?? [] } },
      { provide: CasesService, useValue: { getCourtOrHearingCentreName: () => of([]) } },
      { provide: ActivityPollingService, useValue: { isEnabled: false } },
      { provide: NavigationNotifierService, useValue: {} },
      { provide: MatDialog, useValue: {} },
      { provide: AlertService, useValue: { clear: (): void => undefined } },
      { provide: DraftService, useValue: {} },
      ErrorNotifierService,
      { provide: ConvertHrefToRouterService, useValue: { getHrefMarkdownLinkContent: () => of('Default'), callAngularRouter: (): void => undefined } },
      { provide: SessionStorageService, useValue: { removeItem: (): void => undefined } },
      { provide: RpxTranslatePipe, useValue: { transform: (value: string) => value } },
      { provide: RpxTranslationService, useValue: {
        language: 'en',
        language$: of('en'),
        getTranslation$: (phrase: string) => of(phrase),
        getTranslationWithReplacements$: (phrase: string) => of(phrase),
        getTranslationWithYesOrNo$: (phrase: string) => of(phrase)
      } },
      { provide: LoadingService, useValue: {} },
      { provide: LinkedCasesService, useValue: { resetLinkedCaseData: (): void => undefined } },
      { provide: CaseFlagStateService, useValue: { resetInitialCaseFlags: (): void => undefined } },
      { provide: READ_FIELD_RESOLVER, useValue: { resolve: () => ReadTextFieldComponent } },
      FieldsUtils,
      PlaceholderService,
      Location
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(CaseViewerComponent);
  document.body.appendChild(fixture.nativeElement);
  if (delayedTriggerFailure) {
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const zone = TestBed.inject(NgZone);
    const notifier = TestBed.inject(ErrorNotifierService);
    const view = fixture.debugElement.query(By.directive(CaseFullAccessViewComponent))
      .componentInstance as CaseFullAccessViewComponent;
    Object.assign(window, {
      __coreRejectViewerTrigger: () => zone.run(() => {
        if (!NgZone.isInAngularZone()) {
          throw new Error('Expected Zone-backed event resolution');
        }
        const rejected = { status: 500, message: 'Unable to start Edit case', details: { eventId: 'edit' } };
        notifier.announceError(rejected);
        return view.error === rejected;
      })
    });
    return true;
  }
  fixture.detectChanges();
  return true;
}
