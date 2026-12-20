import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { AbstractAppConfig, CaseField, CaseNotifier, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { QueryCreateContext, QueryReadModule, type QueryMessage } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

export const registered = true;

@Component({
  standalone: true,
  imports: [QueryReadModule],
  template: '<ccd-read-query-management-field [caseField]="queryField" />'
})
class QueryManagementRouteHost {
  readonly queryField = Object.assign(new CaseField(), {
    id: 'QueryManagement',
    field_type: { id: 'QueryManagement', type: 'ComponentLauncher' },
    value: {}
  });
}

@Component({
  standalone: true,
  template: '<output data-testid="follow-up-destination">{{ caseId }}/{{ sequence }}/{{ queryId }}</output>'
})
class FollowUpDestination {
  private readonly route = inject(ActivatedRoute);
  readonly caseId = this.route.snapshot.paramMap.get('caseId');
  readonly sequence = this.route.snapshot.paramMap.get('sequence');
  readonly queryId = this.route.snapshot.paramMap.get('queryId');
}

function message(id: string, parentId: string | undefined, messageType: string, name: string): QueryMessage {
  return {
    id,
    value: {
      id,
      parentId,
      messageType,
      name,
      subject: 'Evidence required',
      body: 'Please provide the requested evidence.',
      attachments: [] as QueryMessage['value']['attachments'],
      isHearingRelated: 'No',
      createdOn: new Date('2026-12-01T12:00:00Z'),
      createdBy: name,
      isHmctsStaff: messageType === QueryCreateContext.RESPOND ? 'Yes' : 'No'
    }
  };
}

describe('Query Management external follow-up route transition', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('opens the follow-up route with the case, sequence and selected query identifiers', async () => {
    const launcher = Object.assign(new CaseField(), {
      id: 'QueryManagement',
      field_type: { id: 'QueryManagement', type: 'ComponentLauncher' },
      value: {}
    });
    const collection = Object.assign(new CaseField(), {
      id: 'CaseQueriesCollection',
      field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
      value: {
        partyName: 'Applicant',
        roleOnCase: 'Claimant',
        caseMessages: [
          message('id-007', undefined, QueryCreateContext.FOLLOWUP, 'Applicant Ada'),
          message('response-007', 'id-007', QueryCreateContext.RESPOND, 'Caseworker Rowan')
        ]
      }
    });
    const caseView = new BehaviorSubject({ case_type: { jurisdiction: { id: 'CIVIL' } } });
    const routes = [
      {
        path: 'query-management-wrapper/:cid',
        component: QueryManagementRouteHost,
        data: { case: { tabs: [{ fields: [launcher] }] } }
      },
      {
        path: 'query-management/query/:caseId/:sequence/:queryId',
        component: FollowUpDestination
      }
    ];
    const caseDetails = { tabs: [{ fields: [launcher, collection] }] };
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: CaseNotifier,
          useValue: { caseView, fetchAndRefresh: () => of(caseDetails) }
        },
        { provide: SessionStorageService, useValue: { getItem: () => JSON.stringify({ roles: ['pui-case-manager'] }) } },
        { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: (): string[] => [] } },
        { provide: RpxTranslationService, useValue: {
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value),
          getTranslationWithYesOrNo$: (value: string) => of(value)
        } }
      ]
    }).compileComponents();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/query-management-wrapper/case-123', QueryManagementRouteHost);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const querySubject = harness.routeNativeElement?.querySelector('button.govuk-js-link') as HTMLButtonElement;
    expect(querySubject?.textContent).toContain('Evidence required');
    await userEvent.click(querySubject);
    harness.detectChanges();

    const followUp = harness.routeNativeElement?.querySelector('#ask-follow-up-question-external') as HTMLButtonElement;
    expect(followUp).not.toBeNull();
    await userEvent.click(followUp);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('[data-testid="follow-up-destination"]')?.textContent?.trim())
      .toBe('case-123/4/id-007');
    expect(TestBed.inject(Router).url).toBe('/query-management/query/case-123/4/id-007');
  });
});
