import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CaseFlagStateService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseField, CaseFlagDisplayContextParameter } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FlagsReadModule } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

type FlagLauncherFormControl = FormControl & { caseField?: CaseField; component?: { caseField: CaseField } };

const launcher = Object.assign(new CaseField(), {
  id: 'case-flags-workflow',
  display_context: 'READONLY',
  display_context_parameter: '#ARGUMENT(READ)',
  field_type: { id: 'FlagLauncher', type: 'FlagLauncher' },
  value: null
});
let hostLauncher = launcher;

function flag(code: string, name: string, comment: string, status: string, date: string) {
  return { id: code, value: { flagCode: code, name, flagComment: comment, status, dateTimeCreated: date } };
}

function flagsField(id: string, value: Record<string, unknown>): CaseField {
  return Object.assign(new CaseField(), {
    id,
    display_context: 'READONLY',
    field_type: { id: 'Flags', type: 'Complex' },
    value
  });
}

const internalFields = [
  launcher,
  flagsField('applicantFlags', {
    partyName: 'Applicant One', roleOnCase: 'Applicant', groupId: 'applicant-one',
    details: [
      flag('VU1', 'Active non-PVP flag', 'Applicant note', 'Active', '2025-01-05T10:00:00.000'),
      flag('PF0021', 'Inactive PVP flag', 'Inactive applicant note', 'Inactive', '2025-01-06T10:00:00.000')
    ]
  }),
  flagsField('respondentFlags', {
    partyName: 'Respondent One', roleOnCase: 'Respondent', groupId: 'respondent-one',
    details: [flag('PF0021', 'Potentially violent person', 'Use secure waiting room', 'Active', '2025-01-03T10:00:00.000')]
  }),
  flagsField('witnessInternalFlags', {
    partyName: 'Witness One', roleOnCase: 'Witness', groupId: 'witness-one',
    details: [flag('PF0021', 'Potentially violent person', 'Use secure waiting room', 'Active', '2025-01-03T10:00:00.000')]
  }),
  flagsField('witnessExternalFlags', {
    partyName: 'Witness One', roleOnCase: 'Witness', groupId: 'witness-one',
    details: [flag('RA0001', 'Reasonable adjustment', 'Needs step-free access', 'Requested', '2025-01-02T10:00:00.000')]
  }),
  flagsField('caseFlags', {
    details: [flag('CASE001', 'Case-level flag', 'Judge review required', 'Inactive', '2025-01-01T10:00:00.000')]
  })
];

@Component({
  template: `<section data-testid="case-flags-workflow">
    <ccd-read-case-flag-field [caseField]="launcher" [formGroup]="formGroup"
      [topLevelFormGroup]="formGroup"></ccd-read-case-flag-field>
  </section>`,
  standalone: false
})
class CaseFlagsReadHost {
  readonly launcher = hostLauncher;
  readonly formGroup = new FormGroup({ launcher: new FormControl(null) as FlagLauncherFormControl });

  constructor() {
    const control = this.formGroup.controls.launcher as FlagLauncherFormControl;
    control.caseField = this.launcher;
    control.component = { caseField: this.launcher };
  }
}

export async function createCaseFlagsReadHost(mode: 'internal' | 'external', selectedLauncher?: 'primary' | 'secondary') {
  const routeLauncher = Object.assign(new CaseField(), {
    ...launcher,
    display_context_parameter: mode === 'external'
      ? CaseFlagDisplayContextParameter.READ_EXTERNAL
      : '#ARGUMENT(READ)'
  });
  hostLauncher = routeLauncher;
  const routeFields = mode === 'internal'
    ? [routeLauncher, ...internalFields.slice(1)]
    : [routeLauncher,
      flagsField('witnessExternalFlags', {
        partyName: 'Witness One', roleOnCase: 'Witness', groupId: 'witness-one',
        details: [flag('RA0001', 'Reasonable adjustment', 'Needs step-free access', 'Requested', '2025-01-02T10:00:00.000')]
      }),
      flagsField('caseFlags', {
        details: [flag('CASE001', 'Case-level flag', 'Judge review required', 'Inactive', '2025-01-01T10:00:00.000')]
      })];

  const tabs = [{ id: 'case-flags', fields: routeFields }];
  if (mode === 'internal' && selectedLauncher) {
    const supportLauncher = Object.assign(new CaseField(), { ...routeLauncher, id: 'support-flags-workflow' });
    tabs.push({
      id: 'support-flags',
      fields: [supportLauncher, flagsField('supportApplicantFlags', {
        partyName: 'Support Applicant', roleOnCase: 'Applicant',
        details: [flag('SUPPORT001', 'Communication support', 'Telephone interpreter requested', 'Active', '2025-01-08T10:00:00.000')]
      })]
    });
    if (selectedLauncher === 'secondary') hostLauncher = supportLauncher;
  }

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, FlagsReadModule],
    declarations: [CaseFlagsReadHost],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { data: { case: { tabs } } } } },
      { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      { provide: CaseFlagStateService, useValue: {} },
      { provide: RpxTranslationService, useValue: { language: 'en', language$: of('en'), getTranslation$: (phrase: string) => of(phrase) } }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseFlagsReadHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
}
