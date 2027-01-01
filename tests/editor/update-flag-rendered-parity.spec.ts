import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import { CaseFlagDisplayContextParameter, CaseFlagFormFields, CaseFlagStatus } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { FlagDetailDisplayWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

@Pipe({ name: 'updateFlagTitleDisplay', standalone: false })
class UpdateFlagTitleDisplayStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

async function renderUpdateFlag(displayContextParameter: string): Promise<{
  fixture: ComponentFixture<UpdateFlagComponent>;
  component: UpdateFlagComponent;
  formGroup: FormGroup;
}> {
  const visibility = displayContextParameter === CaseFlagDisplayContextParameter.UPDATE_EXTERNAL ? 'External' : 'Internal';
  const selectedFlag: FlagDetailDisplayWithFormGroupPath = {
    flagDetailDisplay: {
      partyName: '',
      flagsCaseFieldId: 'flags',
      visibility,
      flagDetail: {
        id: 'flag-1',
        name: 'Support',
        flagCode: 'SUPPORT',
        status: CaseFlagStatus.ACTIVE,
        flagComment: 'Existing comment',
        flagComment_cy: null,
        flagUpdateComment: 'Existing status reason',
        flagUpdateComment_cy: null,
        dateTimeCreated: '2026-01-01',
        path: [],
        hearingRelevant: false
      }
    },
    pathToFlagsFormGroup: 'flags',
    caseField: new CaseField()
  };
  const formGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(selectedFlag) });
  const fixture = TestBed.createComponent(UpdateFlagComponent);
  fixture.componentRef.setInput('formGroup', formGroup);
  fixture.componentRef.setInput('displayContextParameter', displayContextParameter);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, formGroup };
}

describe('UpdateFlag rendered parity', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [UpdateFlagComponent, TranslateStub, UpdateFlagTitleDisplayStub],
      providers: [
        { provide: RpxTranslationService, useValue: { language: 'en', language$: new BehaviorSubject<'en' | 'cy'>('en').asObservable() } },
        { provide: MultipageComponentStateService, useValue: { addTojourneyCollection: vi.fn(), setJourneyState: vi.fn() } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('shows V2.1 controls and hides V1 controls for internal users', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1);
    try {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('#flag-status-container-v2_1')).not.toBeNull();
      expect(root.querySelector('#translation-checkbox-container')).not.toBeNull();
      expect(root.querySelector('#flag-status-container-v1')).toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.COMMENTS}`)).not.toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.STATUS_CHANGE_REASON}`)).not.toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('shows V1 controls and hides V2.1 controls for internal users', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE);
    try {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('#flag-status-container-v1')).not.toBeNull();
      expect(root.querySelector('#flag-status-container-v2_1')).toBeNull();
      expect(root.querySelector('#translation-checkbox-container')).toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.COMMENTS}`)).not.toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.STATUS_CHANGE_REASON}`)).toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('shows only the status reason field for external Manage Support', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    try {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector(`#${CaseFlagFormFields.STATUS_CHANGE_REASON}`)).not.toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.COMMENTS}`)).toBeNull();
      expect(root.querySelector(`#${CaseFlagFormFields.STATUS} .govuk-radios__input`)).toBeNull();
      expect(root.querySelector('#flag-status-container-v1')).toBeNull();
      expect(root.querySelector('#flag-status-container-v2_1')).toBeNull();
      expect(root.querySelector('#translation-checkbox-container')).toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('calls the child journey after valid update and blocks it when validation reports an error', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const valid = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    const validChildNext = vi.fn();
    Object.assign(valid.component, {
      childJourney: { next: validChildNext },
      journeyStartPageNumber: 0,
      journeyPageNumber: 0,
      journeyEndPageNumber: 1
    });
    valid.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('Support ended');

    const invalid = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    const invalidChildNext = vi.fn();
    Object.assign(invalid.component, {
      childJourney: { next: invalidChildNext },
      journeyStartPageNumber: 0,
      journeyPageNumber: 0,
      journeyEndPageNumber: 1
    });

    try {
      valid.component.next();
      expect(valid.component.errorMessages).toEqual([]);
      expect(validChildNext).toHaveBeenCalledOnce();

      invalid.component.next();
      expect(invalid.component.errorMessages.length).toBeGreaterThan(0);
      expect(invalidChildNext).not.toHaveBeenCalled();
    } finally {
      valid.fixture.destroy();
      invalid.fixture.destroy();
      scrollTo.mockRestore();
    }
  });
});
