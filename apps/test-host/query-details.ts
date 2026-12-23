import { provideHttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Router, RouterOutlet, withDisabledInitialNavigation } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import {
  AbstractAppConfig,
  CaseField,
  CaseNotifier,
  CasesService,
  HttpService,
  SessionStorageService,
  USER_DETAILS
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  type CaseMessage,
  QueryCreateContext,
  QueryItemResponseStatus,
  QueryListItem,
  type QueryMessage,
  QueryReadModule
} from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import {
  DocumentManagementService,
  provideCoreMarkdown,
  READ_FIELD_RESOLVER,
  ReadDocumentFieldComponent,
  WindowService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';

const caseView = new BehaviorSubject({ case_type: { jurisdiction: { id: 'CIVIL' } } });

function message(messageType: string, name: string, body: string, createdOn: string): QueryListItem {
  return Object.assign(new QueryListItem(), {
    id: `${messageType}-${name}`,
    messageType,
    name,
    body,
    createdOn: new Date(createdOn),
    attachments: []
  });
}

const query = Object.assign(new QueryListItem(), {
  id: 'query-1',
  subject: 'Application evidence',
  name: 'Applicant Ada',
  body: 'Please review the application evidence',
  isHearingRelated: 'No',
  createdOn: new Date('2026-11-09T12:00:00.000Z'),
  attachments: [],
  children: [
    message(QueryCreateContext.RESPOND, 'Caseworker Rowan', 'The application is complete', '2026-11-10T12:00:00.000Z'),
    message(QueryCreateContext.FOLLOWUP, 'Applicant Ada', 'Please clarify the hearing date', '2026-11-11T12:00:00.000Z')
  ]
});

@Component({
  selector: 'core-test-host',
  imports: [QueryReadModule],
  template: `
    <main>
      <h1>Query details test gallery</h1>
      <p>Fictional local data exercises the public query detail component without contacting a service.</p>
      <button type="button" (click)="useRoles(['pui-case-manager'])">Use professional user view</button>
      <button type="button" (click)="useRoles(['civil-judge'])">Use judiciary view</button>
      <ccd-query-details [query]="query" [caseId]="'case-123'"
        [queryResponseStatus]="responseStatus" (hasResponded)="responseDecision = $event">
      </ccd-query-details>
      <output aria-label="Response decision">{{ responseDecision }}</output>
    </main>
  `
})
class QueryDetailsGallery {
  query = query;
  readonly responseStatus = QueryItemResponseStatus.RESPONDED;
  responseDecision = false;
  private readonly sessionStorage = inject(SessionStorageService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  useRoles(roles: string[]): void {
    this.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles }));
    this.query = Object.assign(new QueryListItem(), this.query);
    this.changeDetectorRef.markForCheck();
  }
}

export function startQueryDetailsGallery() {
  window.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles: ['caseworker'] }));
  return bootstrapApplication(QueryDetailsGallery, {
    providers: [
      provideHttpClient(),
      provideRouter([], withDisabledInitialNavigation()),
      provideCoreMarkdown(),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false
      })),
      { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: () => ['CIVIL'] } },
      { provide: CaseNotifier, useValue: { caseView } }
    ]
  });
}

const wrapperQueryField = Object.assign(new CaseField(), {
  id: 'QueryManagement',
  field_type: { id: 'QueryManagement', type: 'ComponentLauncher' },
  value: {}
});

function wrapperMessage(
  id: string, subject: string, name: string, body: string, createdOn: string,
  options: Partial<Pick<CaseMessage, 'parentId' | 'messageType' | 'isClosed' | 'isHmctsStaff' |
    'isHearingRelated' | 'hearingDate' | 'attachments'>> = {}
): QueryMessage {
  return {
    id,
    value: {
      id,
      subject,
      name,
      body,
      createdOn: new Date(createdOn),
      createdBy: name,
      attachments: [],
      isHearingRelated: 'No',
      ...options
    }
  };
}

const wrapperMessages = [
  wrapperMessage('evidence-request', 'Evidence request', 'Applicant Ada', 'Please review the evidence', '2026-11-09T12:00:00.000Z'),
  wrapperMessage('evidence-response', 'Evidence request', 'Caseworker Rowan', 'The response is complete', '2026-11-10T12:00:00.000Z', {
    parentId: 'evidence-request', messageType: QueryCreateContext.RESPOND, isHmctsStaff: 'Yes'
  }),
  wrapperMessage('closed-request', 'Closed evidence request', 'Applicant Ada', 'Please review the closed evidence', '2026-11-09T12:00:00.000Z'),
  wrapperMessage('closed-response', 'Closed evidence request', 'Caseworker Rowan', 'The closed response is complete', '2026-11-10T12:00:00.000Z', {
    parentId: 'closed-request', messageType: QueryCreateContext.RESPOND, isHmctsStaff: 'Yes', isClosed: 'Yes'
  })
];

const workflowMessages = [
  ...wrapperMessages,
  wrapperMessage('hearing-request', 'Awaiting hearing answer', 'Applicant Ada', 'Confirm the hearing arrangements', '2026-11-12T12:00:00.000Z', {
    isHearingRelated: 'Yes',
    hearingDate: '2025-05-12',
    attachments: [{
      id: 'hearing-document',
      value: {
        document_url: '/documents/hearing',
        document_binary_url: '/documents/hearing/binary',
        document_filename: 'hearing-notice.pdf'
      }
    }]
  }),
  wrapperMessage('evidence-followup', 'Evidence request', 'Applicant Ada', 'Please confirm receipt date', '2026-11-13T12:00:00.000Z', {
    parentId: 'evidence-request', messageType: QueryCreateContext.FOLLOWUP
  })
];

const wrapperCaseView = new BehaviorSubject({ case_type: { jurisdiction: { id: 'CIVIL' } } });

@Component({
  selector: 'core-test-host',
  imports: [RouterOutlet],
  template: '<router-outlet />'
})
class QueryManagementWrapperRoot {}

@Component({
  selector: 'core-query-management-wrapper-view',
  imports: [QueryReadModule],
  template: `
    <main>
      <h1>Query management wrapper test gallery</h1>
      <p>Fictional local data exercises the public wrapper without contacting a service.</p>
      <button type="button" (click)="useRoles(['pui-case-manager'])">Use professional user view</button>
      <button type="button" (click)="useRoles(['civil-judge'])">Use judiciary view</button>
      <ccd-read-query-management-field [caseField]="queryField" />
    </main>
  `
})
class QueryManagementWrapperGallery {
  readonly queryField = wrapperQueryField;
  private readonly sessionStorage = inject(SessionStorageService);

  useRoles(roles: string[]): void {
    this.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles }));
  }
}

export function startQueryManagementGallery() {
  const scenario = new URLSearchParams(window.location.search).get('scenario');
  const workflow = scenario === 'workflow' || scenario === 'workflow-multi-followup';
  const multiFollowupServices = scenario === 'workflow' ? [] : ['CIVIL'];
  const messages = workflow ? workflowMessages : wrapperMessages;
  // One legacy reply without a message type exercises the sequential follow-up fallback.
  const caseMessages = scenario === 'legacy-sequential'
    ? messages.map(item => item.id === 'evidence-response'
      ? { ...item, value: { ...item.value, messageType: undefined } }
      : item)
    : messages;
  window.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles: [workflow ? 'pui-case-manager' : 'caseworker'] }));

  const queryCollection = Object.assign(new CaseField(), {
    id: 'CaseQueriesCollection',
    field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
    value: {
      partyName: 'Applicant Ada',
      roleOnCase: 'Applicant',
      caseMessages
    }
  });
  const caseDetails = { tabs: [{ fields: [wrapperQueryField, queryCollection] }] };

  return bootstrapApplication(QueryManagementWrapperRoot, {
    providers: [
      provideHttpClient(),
      provideRouter([{
        path: 'query-management-wrapper/:cid',
        component: QueryManagementWrapperGallery,
        data: { case: { tabs: [{ fields: [wrapperQueryField] }] } }
      }], withDisabledInitialNavigation()),
      provideCoreMarkdown(),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false
      })),
      { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: () => multiFollowupServices } },
      { provide: CaseNotifier, useValue: { caseView: wrapperCaseView, fetchAndRefresh: () => of(caseDetails) } },
      ...(workflow ? [
        { provide: READ_FIELD_RESOLVER, useValue: {
          resolve: (field: CaseField) => {
            if (field.field_type.type !== 'Document') {
              throw new Error(`Unexpected query attachment field type: ${field.field_type.type}`);
            }
            return ReadDocumentFieldComponent;
          }
        } },
        DocumentManagementService,
        WindowService,
        { provide: HttpService, useValue: {} },
        { provide: CasesService, useValue: {} }
      ] : [])
    ]
  }).then(async application => {
    await application.injector.get(Router).navigateByUrl('/query-management-wrapper/case-123');
    return application;
  });
}
