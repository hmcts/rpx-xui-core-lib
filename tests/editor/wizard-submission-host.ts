import { CommonModule } from '@angular/common';
import { HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AbstractAppConfig, AuthService, CasesService, HttpErrorService, HttpService, LoadingModule, CaseEventData, CaseEventTrigger, CaseField, CaseView, FieldType, ShowCondition, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseEditComponent, CaseEditPageComponent, CaseEditorModule, SearchFiltersModule, editorRouting } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { RequestOptionsBuilder } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { Observable, of, Subject, throwError } from 'rxjs';

// Real router, guard, editor/page/submit components, forms and cleanup services.
// Host configuration, synthetic profile HTTP responses and public consumer callbacks
// are controlled. No event-submission HTTP request is sent or asserted here.
interface CallbackEvidence {
  validationCallbacks: { pageId: string; payload: CaseEventData }[];
  submissionCallbacks: CaseEventData[];
  unexpectedRequests: string[];
  routerEvents: string[];
}
const evidence = signal<CallbackEvidence>({ validationCallbacks: [], submissionCallbacks: [], unexpectedRequests: [], routerEvents: [] });
let fixture: ComponentFixture<WizardApp> | undefined;
let holdNextSubmission = false;
let pendingSubmission: Subject<object> | undefined;
let syntheticProfileRoles: string[] = [];

interface WizardSubmissionHostOptions {
  showEventNotes?: boolean | null;
  profileRoles?: string[];
  caseFlagSubmission?: boolean;
  reviewPageProjection?: boolean;
}

function field(id: string, label: string, type: string, value: unknown): CaseField {
  return Object.assign(new CaseField(), {
    id, label, display_context: 'OPTIONAL',
    field_type: Object.assign(new FieldType(), { id: type, type }),
    wizardProps: Object.assign(new WizardPageField(), { case_field_id: id, page_column_no: 1 }), value
  });
}
function page(id: string, label: string, order: number, fields: CaseField[], condition?: string): WizardPage {
  return Object.assign(new WizardPage(), {
    id, label, order, case_fields: fields,
    wizard_page_fields: fields.map(item => Object.assign(new WizardPageField(), { case_field_id: item.id, page_column_no: 1 })),
    show_condition: condition,
    parsedShowCondition: ShowCondition.getInstance(condition)
  });
}
function eventTrigger(endButtonLabel: string | null, options: WizardSubmissionHostOptions): CaseEventTrigger {
  const note = field('note', 'Unrelated note', 'Text', 'Saved note');
  const showExtra = field('showExtra', 'Show extra details', 'YesOrNo', 'No');
  const extra = field('extra', 'Extra detail', 'Text', '');
  const finalNote = field('finalNote', 'Final note', 'Text', '');
  const flagLauncher = field('flagLauncher', 'Flag', 'FlagLauncher', '');
  if (options.reviewPageProjection) {
    Object.assign(note, { order: 2, show_summary_change_option: true });
    Object.assign(showExtra, { order: 1, show_summary_change_option: true });
    Object.assign(extra, { show_summary_change_option: true, value: 'Stored hidden detail' });
    Object.assign(finalNote, { order: 0, show_summary_change_option: true, value: 'Stored final note' });
  }
  const showEventNotes = Object.hasOwn(options, 'showEventNotes') ? options.showEventNotes : false;
  return Object.assign(new CaseEventTrigger(), {
    id: 'update', name: 'Synthetic wizard event', event_token: 'synthetic-wizard-token',
    show_summary: true, show_event_notes: showEventNotes, can_save_draft: false,
    ...(endButtonLabel === null ? {} : { end_button_label: endButtonLabel }),
    case_fields: [note, showExtra, extra, finalNote, ...(options.caseFlagSubmission ? [flagLauncher] : [])],
    wizard_pages: [page('details', 'Details', 1, [note, showExtra]),
      page('extra', 'Extra details', 2, [extra], 'showExtra="Yes"'),
      page('review', 'Review details', 3, [finalNote])]
  });
}
const caseDetails: CaseView = {
  case_id: '1234123412341234', case_type: { id: 'CASE', name: 'Synthetic case', jurisdiction: { id: 'TEST', name: 'Test' } },
  state: { id: 'Open', name: 'Open' }, channels: [], tabs: [], triggers: [], events: [], metadataFields: []
};

@Component({ standalone: false, template: `
  <ccd-case-edit [eventTrigger]="trigger" [caseDetails]="details"
    [validate]="validate" [submit]="submit" [saveDraft]="saveDraft" />
` })
class WizardRouteHost {
  trigger = inject(ActivatedRoute).snapshot.data['eventTrigger'] as CaseEventTrigger;
  details = caseDetails;
  validate = (payload: CaseEventData, pageId: string): Observable<object> => {
    evidence.update(value => ({ ...value, validationCallbacks: [...value.validationCallbacks, { pageId, payload: structuredClone(payload) }] }));
    // Echo the actual page callback payload; do not filter or reconstruct expected fields.
    return of({ data: structuredClone(payload.data) });
  };
  submit = (payload: CaseEventData): Observable<object> => {
    evidence.update(value => ({ ...value, submissionCallbacks: [...value.submissionCallbacks, structuredClone(payload)] }));
    if (holdNextSubmission) {
      holdNextSubmission = false;
      pendingSubmission = new Subject<object>();
      return pendingSubmission.asObservable();
    }
    return of({ id: caseDetails.case_id, jurisdiction: 'TEST', case_type: 'CASE' });
  };
  saveDraft = (): Observable<never> => throwError(() => new Error('Unexpected consumer draft callback in a non-draft wizard'));
}

@Component({ standalone: false, template: `
  <router-outlet />
  <pre data-testid="wizard-callback-evidence">{{ serializedEvidence() }}</pre>
` })
class WizardApp {
  serializedEvidence = () => JSON.stringify(evidence());
}

const syntheticApi: HttpInterceptorFn = request => {
  if (request.method === 'GET' && request.url === '/aggregated/caseworkers/:uid/jurisdictions?access=read') {
    return of(new HttpResponse({ status: 200, body: [] }));
  }
  if (request.method === 'GET' && request.url === '/synthetic-ccd/internal/profile') {
    return of(new HttpResponse({ status: 200, body: {
      channels: [], jurisdictions: [], user: { idam: {
        id: 'synthetic-user', email: 'synthetic@example.invalid', forename: 'Synthetic', surname: 'Example', roles: syntheticProfileRoles
      } }
    } }));
  }
  evidence.update(value => ({ ...value, unexpectedRequests: [...value.unexpectedRequests, `${request.method} ${request.url}`] }));
  // Block unexpected API calls instead of reaching any real service.
  return throwError(() => new Error('Unexpected API transport request in the synthetic wizard fixture'));
};

export async function createWizardSubmissionHost(
  endButtonLabel: string | null = 'Send synthetic event',
  options: WizardSubmissionHostOptions = {}
): Promise<void> {
  fixture?.destroy();
  fixture?.nativeElement.remove();
  TestBed.resetTestingModule();
  holdNextSubmission = false;
  pendingSubmission = undefined;
  syntheticProfileRoles = options.profileRoles ?? [];
  evidence.set({ validationCallbacks: [], submissionCallbacks: [], unexpectedRequests: [], routerEvents: [] });
  // Only this isolated synthetic host's known editor keys; do not clear arbitrary storage.
  for (const key of ['eventUrl', 'isPageRefreshed', 'clientContext', 'taskEventCompletionInfo', 'assignNeeded']) sessionStorage.removeItem(key);
  if (!document.querySelector('base')) {
    const base = document.createElement('base'); base.href = '/'; document.head.prepend(base);
  }
  const trigger = eventTrigger(endButtonLabel, options);
  await TestBed.configureTestingModule({
    imports: [CommonModule, MatDialogModule, StoreModule.forRoot({}), EffectsModule.forRoot([]), CaseEditorModule, SearchFiltersModule, LoadingModule,
      RpxTranslationModule.forRoot({ baseUrl: '/synthetic-translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }),
      RouterModule.forRoot([{ path: 'synthetic-wizard', component: WizardRouteHost, data: { eventTrigger: trigger }, children: editorRouting }])],
    declarations: [WizardApp, WizardRouteHost],
    // The consuming Web App provides CasesService outside CaseEditorModule.
    providers: [WindowService, AlertService, HttpErrorService, AuthService, HttpService, RequestOptionsBuilder,
      { provide: CasesService, useValue: { getCaseViewV2: () => of(caseDetails) } },
      provideHttpClient(withInterceptors([syntheticApi])),
      { provide: AbstractAppConfig, useValue: {
        getCaseDataUrl: () => '/synthetic-ccd', logMessage: (): void => undefined
      } }]
  }).compileComponents();
  TestBed.inject(Router).events.subscribe(event => {
    const details = event as { url?: string; reason?: string; error?: unknown };
    const message = [event.constructor.name, details.url, details.reason, details.error && String(details.error)].filter(Boolean).join(' ');
    evidence.update(value => ({ ...value, routerEvents: [...value.routerEvents, message] }));
  });
  fixture = TestBed.createComponent(WizardApp);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await TestBed.inject(Router).navigateByUrl('/synthetic-wizard?origin=caseList');
  await fixture.whenStable();
  fixture.detectChanges();
}

export function readWizardSubmissionState() {
  const editor = fixture?.debugElement.query(By.directive(CaseEditComponent))?.componentInstance as CaseEditComponent | undefined;
  const pageComponent = fixture?.debugElement.query(By.directive(CaseEditPageComponent))?.componentInstance as CaseEditPageComponent | undefined;
  const nextPage = editor && pageComponent?.currentPage && editor.getNextPage({
    wizard: editor.wizard, currentPageId: pageComponent.currentPage.id, eventTrigger: editor.eventTrigger, form: editor.form
  });
  return {
    ...structuredClone(evidence()), routerUrl: fixture ? TestBed.inject(Router).url : null,
    currentPageId: pageComponent?.currentPage?.id, nextPageId: nextPage?.id,
    form: editor?.form?.getRawValue(), validPageIds: editor?.validPageList.map(page => page.id) ?? [],
    wizardPages: editor?.wizard?.pages.map(page => ({
      id: page.id, showCondition: page.show_condition,
      visible: page.parsedShowCondition.match(editor.form.controls['data'].value)
    })) ?? []
  };
}

export function holdWizardSubmission(): void {
  holdNextSubmission = true;
}

export function completeWizardSubmission(): void {
  if (!pendingSubmission) throw new Error('Synthetic wizard submission is not pending');
  pendingSubmission.next({ id: caseDetails.case_id, jurisdiction: 'TEST', case_type: 'CASE' });
  pendingSubmission.complete();
  pendingSubmission = undefined;
}
