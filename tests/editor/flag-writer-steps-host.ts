import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CaseEditDataService, CaseFlagRefdataService, PaletteModule, WriteCaseFlagFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { LinkedCasesService } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { CaseField, CaseFlagDisplayContextParameter } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagStateService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { of, Subject } from 'rxjs';

type FlagWriterMode = 'create' | 'refdata-unavailable' | 'update' | 'create-external' | 'update-external';

const flagWriterContexts: Record<FlagWriterMode, CaseFlagDisplayContextParameter> = {
  create: CaseFlagDisplayContextParameter.CREATE,
  'refdata-unavailable': CaseFlagDisplayContextParameter.CREATE,
  update: CaseFlagDisplayContextParameter.UPDATE_2_POINT_1,
  'create-external': CaseFlagDisplayContextParameter.CREATE_EXTERNAL,
  'update-external': CaseFlagDisplayContextParameter.UPDATE_EXTERNAL
};

export async function mountFlagWriterStepsHost(mode: FlagWriterMode) {
  TestBed.resetTestingModule();
  const update = mode === 'update' || mode === 'update-external';
  const external = mode === 'create-external' || mode === 'update-external';
  const launcher = Object.assign(new CaseField(), {
    id: 'FlagLauncher',
    value: null,
    field_type: { id: 'FlagLauncher', type: 'FlagLauncher' },
    display_context_parameter: flagWriterContexts[mode]
  });
  const flagValue = {
    partyName: external ? 'Applicant' : 'Fictional party',
    ...(external ? { visibility: 'External' } : {}),
    details: [{
      id: 'flag-1',
      value: {
        name: 'Step-free access', flagCode: 'RA0001', status: 'Requested', flagComment: 'Needs step-free access',
        ...(external ? { flagUpdateComment: '', hearingRelevant: 'Yes', path: [], dateTimeCreated: '2025-01-01T00:00:00.000' } : {})
      }
    }]
  };
  const flags = Object.assign(new CaseField(), {
    id: 'partyFlags',
    field_type: { id: 'Flags', type: 'Complex', complex_fields: [] },
    value: structuredClone(flagValue),
    formatted_value: structuredClone(flagValue)
  });
  const refdata = new Subject<object[]>();
  let requestedReview = false;

  TestBed.overrideModule(MediaViewerModule, { set: { imports: [], declarations: [], exports: [], providers: [] } });
  await TestBed.configureTestingModule({
    imports: [StoreModule.forRoot({}), EffectsModule.forRoot([]), PaletteModule],
    providers: [
      provideHttpClient(),
      provideRouter([]),
      CaseFlagStateService,
      { provide: ActivatedRoute, useValue: { snapshot: {
        params: { eid: update ? 'updateFlag' : 'createFlag', page: 'flags' },
        data: {
          case: { case_type: { id: 'TestCase', jurisdiction: { id: 'TEST' } } },
          eventTrigger: { supplementary_data: { HMCTSServiceId: 'TEST' }, case_fields: [flags, launcher] }
        }
      } } },
      { provide: CaseFlagRefdataService, useValue: { getCaseFlagsRefdata: () => refdata } },
      { provide: CaseEditDataService, useValue: {
        clearFormValidationErrors: (): void => undefined,
        caseTitle$: of('Synthetic flag case'),
        setTriggerSubmitEvent: (value: boolean): void => { requestedReview = value; }
      } },
      { provide: LinkedCasesService, useValue: { resetLinkedCaseData: (): void => undefined } },
      { provide: RpxTranslationService, useValue: {
        language: 'en', language$: of('en'), getTranslation$: (value: string) => of(value)
      } }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(WriteCaseFlagFieldComponent);
  const writer = fixture.componentInstance;
  writer.caseField = launcher;
  writer.formGroup = new FormGroup({});

  const container = document.createElement('section');
  container.dataset.testid = 'flag-writer-steps';
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Continue flag journey';
  const output = document.createElement('output');
  output.dataset.testid = 'flag-writer-steps-evidence';
  container.append(fixture.nativeElement, next, output);
  document.body.appendChild(container);

  const renderEvidence = () => {
    output.textContent = JSON.stringify({
      selectedType: writer.flagType,
      errorMessages: writer.errorMessages,
      reviewRequested: requestedReview,
      valid: writer.formGroup.valid,
      details: flags.value.details,
      originalDetails: flags.formatted_value.details
    });
  };

  next.addEventListener('click', () => {
    writer.next();
    fixture.detectChanges();
    if (refdata.observed) {
      // Deliver the response after the selection step's initial render, as an HTTP boundary would.
      if (mode === 'refdata-unavailable') {
        refdata.error(new Error('Flag reference data unavailable'));
      } else if (mode === 'create-external') {
        refdata.next([{ name: 'Party', childFlags: [
          {
            name: 'Step-free access', flagCode: 'RA0001', Path: ['Party', 'Step-free access'], childFlags: [],
            flagComment: false, defaultStatus: 'Requested', isParent: false, externallyAvailable: true
          },
          {
            name: 'Other', flagCode: 'OT0001', Path: ['Party', 'Other'], childFlags: [],
            flagComment: true, defaultStatus: 'Requested', isParent: false, externallyAvailable: false
          }
        ] }]);
        refdata.complete();
      } else {
        refdata.next([{ name: 'Root', childFlags: [{
          name: 'Step-free access', flagCode: 'RA0001', isParent: false, flagComment: true,
          Path: ['Root', 'Step-free access']
        }] }]);
        refdata.complete();
      }
      fixture.detectChanges();
    }
    renderEvidence();
  });

  fixture.detectChanges();
  renderEvidence();
  return true;
}
