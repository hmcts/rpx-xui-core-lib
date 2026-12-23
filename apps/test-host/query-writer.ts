import { provideHttpClient } from '@angular/common/http';
import { JsonPipe } from '@angular/common';
import { ChangeDetectorRef, Component, NgModule } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { BehaviorSubject, of } from 'rxjs';
import { AbstractAppConfig, CaseEventTrigger, CaseField, CaseNotifier, CaseView, SessionStorageService, USER_DETAILS } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseQueriesCollection, QueryCreateContext, QueryListItem } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

const mode = new URLSearchParams(window.location.search).get('mode') ?? 'raise';
const initialSubject = new URLSearchParams(window.location.search).get('subject') === 'oversized' ? 's'.repeat(201) : '';
const context = mode === 'raise' ? QueryCreateContext.NEW_QUERY
  : mode === 'followup' ? QueryCreateContext.FOLLOWUP : QueryCreateContext.RESPOND;
const originalQuery = {
  id: 'writer-query', subject: 'Evidence request', name: 'Applicant Ada',
  body: 'Please explain the evidence', isHearingRelated: 'No', attachments: [],
  createdOn: new Date('2026-11-09T12:00:00.000Z'), createdBy: 'applicant-user', messageType: QueryCreateContext.FOLLOWUP
};
const response = {
  id: 'writer-response', name: 'Caseworker Rowan', body: 'We need one more detail',
  parentId: 'writer-query', isHearingRelated: 'No', attachments: [],
  createdOn: new Date('2026-11-10T12:00:00.000Z'), createdBy: 'staff-user', messageType: QueryCreateContext.RESPOND
};
const existingMessages = mode === 'raise'
  ? [{ id: 'prior-query-row', value: { ...originalQuery, id: 'prior-query', subject: 'Existing query' } }]
  : mode === 'followup'
  ? [{ id: 'writer-query-row', value: originalQuery }, { id: 'writer-response-row', value: response }]
  : [{ id: 'writer-query-row', value: originalQuery }];
const existingCollection: CaseQueriesCollection = {
  partyName: 'Applicant Ada', roleOnCase: 'Applicant', caseMessages: existingMessages
};
const collectionField = Object.assign(new CaseField(), {
  id: 'CaseQueriesCollection', display_context: 'OPTIONAL',
  field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
  value: existingCollection
});
const eventData = Object.assign(new CaseEventTrigger(), { case_fields: [collectionField] });
const queryItem = Object.assign(new QueryListItem(), originalQuery);
const caseDetails = Object.assign(new CaseView(), {
  case_id: 'writer-case', case_type: { id: 'CIVIL-GALLERY', name: 'Civil gallery', jurisdiction: { id: 'CIVIL', name: 'Civil' } },
  state: { id: 'open', name: 'Open' }, tabs: [], metadataFields: []
});
const caseView = new BehaviorSubject(caseDetails);

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `
    <main data-testid="query-writer">
      <h1>Query writer test gallery</h1>
      <p>Fictional local data exercises the public query writer without contacting a service.</p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <ccd-query-write-raise-query *ngIf="context === contexts.NEW_QUERY"
          [formGroup]="form" [submitted]="submitted" [caseDetails]="caseDetails" [showForm]="true"
          [serviceMessage]="'Use this local gallery to exercise the query form.'"
          [queryCreateContext]="context" [eventData]="eventData" [queryItem]="queryItem"
          [validate]="validate" [triggerSubmission]="triggerSubmission"
          (queryDataCreated)="created($event)">
        </ccd-query-write-raise-query>
        <ccd-query-write-respond-to-query *ngIf="context !== contexts.NEW_QUERY"
          [queryItem]="queryItem" [formGroup]="form" [queryCreateContext]="context"
          [submitted]="submitted" [caseQueriesCollections]="collections" [showForm]="true"
          [triggerSubmission]="triggerSubmission" [eventData]="eventData"
          (queryDataCreated)="created($event)">
        </ccd-query-write-respond-to-query>
        <button type="submit">Emit query data</button>
      </form>
      <pre data-testid="query-writer-payload">{{ payload | json }}</pre>
    </main>
  `
})
class QueryWriterGallery {
  constructor(private readonly changeDetectorRef: ChangeDetectorRef) {}

  readonly context = context;
  readonly contexts = QueryCreateContext;
  readonly eventData = eventData;
  readonly queryItem = queryItem;
  readonly caseDetails = caseDetails;
  readonly collections = existingMessages.length ? [existingCollection] : [];
  readonly form = new FormGroup({
    subject: new FormControl(initialSubject, context === QueryCreateContext.NEW_QUERY
      ? [Validators.required, Validators.maxLength(200)] : null),
    body: new FormControl('', Validators.required),
    attachments: new FormControl([]),
    isHearingRelated: new FormControl(false, Validators.required),
    hearingDate: new FormControl(null),
    closeQuery: new FormControl(false)
  });
  readonly validate = () => of({});
  submitted = false;
  triggerSubmission = false;
  payload: object | null = null;

  submit(): void {
    this.submitted = true;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.triggerSubmission = true;
  }

  created(payload: object): void {
    setTimeout(() => {
      this.payload = payload;
      this.triggerSubmission = false;
      this.changeDetectorRef.markForCheck();
    });
  }
}

@NgModule({
  imports: [BrowserModule, JsonPipe, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false })],
  declarations: [QueryWriterGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), provideCoreMarkdown(),
    SessionStorageService,
    { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: () => ['CIVIL'] } },
    { provide: ActivatedRoute, useValue: { snapshot: { params: { dataid: 'writer-query', qid: '3', cid: 'writer-case' } } } },
    { provide: CaseNotifier, useValue: { caseView, fetchAndRefresh: () => of(caseDetails) } }],
  bootstrap: [QueryWriterGallery]
})
class QueryWriterGalleryModule {}

export function startQueryWriterGallery() {
  const roles = mode === 'followup' ? ['pui-case-manager'] : ['caseworker'];
  window.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ id: 'writer-user', uid: 'writer-user', name: 'Test Writer', roles }));
  return platformBrowser().bootstrapModule(QueryWriterGalleryModule);
}
