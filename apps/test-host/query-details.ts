import { provideHttpClient } from '@angular/common/http';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import {
  AbstractAppConfig,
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
