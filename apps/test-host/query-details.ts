import { provideHttpClient } from '@angular/common/http';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Router, RouterOutlet, withDisabledInitialNavigation } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import {
  AbstractAppConfig,
  CaseField,
  CaseNotifier,
  SessionStorageService,
  USER_DETAILS
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  QueryCreateContext,
  QueryItemResponseStatus,
  QueryListItem,
  QueryReadModule
} from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';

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
  readonly query = query;
  readonly responseStatus = QueryItemResponseStatus.RESPONDED;
  responseDecision = false;
  private readonly sessionStorage = inject(SessionStorageService);

  useRoles(roles: string[]): void {
    this.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles }));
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

function wrapperMessage(id: string, subject: string, name: string, body: string, createdOn: string, options: {
  parentId?: string;
  messageType?: string;
  isClosed?: string;
  isHmctsStaff?: string;
} = {}) {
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

const wrapperQueryCollection = Object.assign(new CaseField(), {
  id: 'CaseQueriesCollection',
  field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
  value: {
    partyName: 'Applicant Ada',
    roleOnCase: 'Applicant',
    caseMessages: [
      wrapperMessage('evidence-request', 'Evidence request', 'Applicant Ada', 'Please review the evidence', '2026-11-09T12:00:00.000Z'),
      wrapperMessage('evidence-response', 'Evidence request', 'Caseworker Rowan', 'The response is complete', '2026-11-10T12:00:00.000Z', {
        parentId: 'evidence-request', messageType: QueryCreateContext.RESPOND, isHmctsStaff: 'Yes'
      }),
      wrapperMessage('closed-request', 'Closed evidence request', 'Applicant Ada', 'Please review the closed evidence', '2026-11-09T12:00:00.000Z'),
      wrapperMessage('closed-response', 'Closed evidence request', 'Caseworker Rowan', 'The closed response is complete', '2026-11-10T12:00:00.000Z', {
        parentId: 'closed-request', messageType: QueryCreateContext.RESPOND, isHmctsStaff: 'Yes', isClosed: 'Yes'
      })
    ]
  }
});

const wrapperCaseDetails = {
  tabs: [{ fields: [wrapperQueryField, wrapperQueryCollection] }]
};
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
  window.sessionStorage.setItem(USER_DETAILS, JSON.stringify({ roles: ['caseworker'] }));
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
      { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: () => ['CIVIL'] } },
      { provide: CaseNotifier, useValue: { caseView: wrapperCaseView, fetchAndRefresh: () => of(wrapperCaseDetails) } }
    ]
  }).then(async application => {
    await application.injector.get(Router).navigateByUrl('/query-management-wrapper/case-123');
    return application;
  });
}
