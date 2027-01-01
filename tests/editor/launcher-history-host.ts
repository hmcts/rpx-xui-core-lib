import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { FlagsReadModule } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { HistoryReadModule } from '@hmcts/rpx-xui-core-lib/case/history-read';
import { AbstractAppConfig, CaseField, CaseNotifier, FormatTranslatorService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { QueryReadModule } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { CaseFlagStateService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

function field(id: string, type: string, value: unknown, fieldTypeId = id): CaseField {
  return Object.assign(new CaseField(), { id, field_type: { id: fieldTypeId, type }, value });
}

const flagLauncher = Object.assign(field('FlagLauncher', 'FlagLauncher', null), {
  display_context_parameter: '#ARGUMENT(READ)'
});
const queryLauncher = field('QueryManagement', 'ComponentLauncher', null);
const eventHistory = field('History', 'CaseHistoryViewer', [
  { id: 2, event_name: 'Owner changed', summary: 'Owner changed', timestamp: '2026-12-12T10:00:00Z', state_id: 'Open', state_name: 'Open', user_first_name: 'Alex', user_last_name: 'Smith' },
  { id: 1, event_name: 'Case created', summary: 'Case created', timestamp: '2026-12-11T10:00:00Z', state_id: 'Open', state_name: 'Open', user_first_name: 'Jo', user_last_name: 'Jones' }
]);
const caseDetails = { tabs: [{ fields: [flagLauncher, queryLauncher,
  field('applicantFlags', 'Complex', {
    partyName: 'Applicant', roleOnCase: 'Applicant', groupId: 'applicant',
    details: [{ id: 'adjustment', value: { flagCode: 'RA0001', name: 'Reasonable adjustment', status: 'Active', dateTimeCreated: '2026-12-10T10:00:00Z' } }]
  }, 'Flags'),
  field('CaseQueriesCollection', 'Complex', {
    partyName: 'Applicant', roleOnCase: 'Applicant', caseMessages: [{ id: 'evidence', value: {
      id: 'evidence', subject: 'Evidence request', name: 'Applicant', body: 'Please provide evidence',
      isHearingRelated: 'No', createdOn: new Date('2026-12-11T12:00:00Z'), createdBy: 'Applicant', attachments: []
    } }]
  })
] }] };

@Component({
  selector: 'core-launcher-history-test-host',
  imports: [FlagsReadModule, QueryReadModule, HistoryReadModule, ReactiveFormsModule],
  template: `<main data-testid="launcher-mini-app-controls">
    <ccd-read-case-flag-field [caseField]="flagLauncher" [formGroup]="form" [topLevelFormGroup]="form" />
    <ccd-read-query-management-field [caseField]="queryLauncher" />
    <ccd-case-history-viewer-field [caseField]="eventHistory" />
  </main>`
})
class LauncherHistoryHost {
  readonly flagLauncher = flagLauncher;
  readonly queryLauncher = queryLauncher;
  readonly eventHistory = eventHistory;
  readonly form = new FormGroup({ launcher: Object.assign(new FormControl(null), {
    caseField: flagLauncher, component: { caseField: flagLauncher }
  }) });
}

export async function createLauncherHistoryHost(): Promise<void> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [LauncherHistoryHost],
    providers: [
      provideRouter([]),
      FormatTranslatorService,
      { provide: ActivatedRoute, useValue: { snapshot: { params: { cid: '1234' }, data: { case: caseDetails } } } },
      { provide: CaseFlagStateService, useValue: {} },
      { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: (): string[] => [] } },
      { provide: CaseNotifier, useValue: { caseView: of(caseDetails), fetchAndRefresh: () => of(caseDetails) } },
      { provide: SessionStorageService, useValue: { getItem: () => JSON.stringify({ roles: ['caseworker'] }) } },
      { provide: RpxTranslationService, useValue: {
        language: 'en', language$: of('en'), getTranslation$: (text: string) => of(text),
        getTranslationWithReplacements$: (text: string) => of(text),
        getTranslationWithYesOrNo$: (_text: string, value: string) => of(value)
      } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(LauncherHistoryHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
}
