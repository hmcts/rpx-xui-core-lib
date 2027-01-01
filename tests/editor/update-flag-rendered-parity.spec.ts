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
import { CaseFlagDisplayContextParameter, CaseFlagFieldState, CaseFlagFormFields, CaseFlagStatus, UpdateFlagErrorMessage, UpdateFlagStep } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { FlagDetailDisplayWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';

export const registered = true;

let translationLanguage: 'en' | 'cy';
let translationLanguageChanges: BehaviorSubject<'en' | 'cy'>;
const maxLengthStatusReason = 'R'.repeat(200);

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

@Pipe({ name: 'updateFlagTitleDisplay', standalone: false })
class UpdateFlagTitleDisplayStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

async function renderUpdateFlag(
  displayContextParameter: string,
  flagOptions: {
    status?: CaseFlagStatus;
    originalStatus?: CaseFlagStatus;
    visibility?: string;
    flagComment?: string | null;
    flagComment_cy?: string | null;
    language?: 'en' | 'cy';
  } = {}
): Promise<{
  fixture: ComponentFixture<UpdateFlagComponent>;
  component: UpdateFlagComponent;
  formGroup: FormGroup;
}> {
  translationLanguage = flagOptions.language ?? 'en';
  translationLanguageChanges.next(translationLanguage);
  const visibility = flagOptions.visibility ?? (displayContextParameter === CaseFlagDisplayContextParameter.UPDATE_EXTERNAL ? 'External' : 'Internal');
  const selectedFlag: FlagDetailDisplayWithFormGroupPath = {
    flagDetailDisplay: {
      partyName: '',
      flagsCaseFieldId: 'flags',
      visibility,
      flagDetail: {
        id: 'flag-1',
        name: 'Support',
        flagCode: 'SUPPORT',
        status: flagOptions.status ?? CaseFlagStatus.ACTIVE,
        flagComment: flagOptions.flagComment === undefined ? 'Existing comment' : flagOptions.flagComment,
        flagComment_cy: flagOptions.flagComment_cy === undefined ? null : flagOptions.flagComment_cy,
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
  if (flagOptions.originalStatus) selectedFlag.originalStatus = flagOptions.originalStatus;
  const formGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(selectedFlag) });
  const fixture = TestBed.createComponent(UpdateFlagComponent);
  fixture.componentRef.setInput('formGroup', formGroup);
  fixture.componentRef.setInput('displayContextParameter', displayContextParameter);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, formGroup };
}

describe('UpdateFlag rendered parity', () => {
  beforeEach(async () => {
    translationLanguage = 'en';
    translationLanguageChanges = new BehaviorSubject<'en' | 'cy'>('en');
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [UpdateFlagComponent, TranslateStub, UpdateFlagTitleDisplayStub],
      providers: [
        {
          provide: RpxTranslationService,
          useValue: {
            get language(): 'en' | 'cy' { return translationLanguage; },
            language$: translationLanguageChanges.asObservable()
          }
        },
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

  it('updates the V1 flag comment and status through Make inactive', async () => {
    const { fixture, component, formGroup } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE);
    component.internalUserUpdate = true;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const onMakeInactive = vi.spyOn(component, 'onMakeInactive');
    const onNext = vi.spyOn(component, 'onNext');
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    const textarea = root.querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);
    const makeInactiveButton = [...root.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.trim() === 'Make inactive');

    try {
      expect(textarea).not.toBeNull();
      expect(makeInactiveButton).toBeDefined();
      textarea!.value = 'Edited comment';
      textarea!.dispatchEvent(new Event('input'));
      makeInactiveButton!.click();
      component.onNext();
      fixture.detectChanges();

      expect(onMakeInactive).toHaveBeenCalledOnce();
      expect(onNext).toHaveBeenCalledOnce();
      expect(emit).toHaveBeenCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
        errorMessages: component.errorMessages,
        selectedFlag: component.selectedFlag
      });
      expect(formGroup.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Edited comment');
      expect(component.selectedFlag.flagDetailDisplay.flagDetail.status).toBe(CaseFlagStatus.INACTIVE);
      expect(formGroup.get(CaseFlagFormFields.STATUS)?.value).toBe(Object.keys(CaseFlagStatus)[2]);
      expect([...root.querySelectorAll<HTMLButtonElement>('button')]
        .some(button => button.textContent?.trim() === 'Make inactive')).toBe(false);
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

  it('renders every supported status radio for a Requested flag', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, { status: CaseFlagStatus.REQUESTED });
    try {
      const root = fixture.nativeElement as HTMLElement;
      const values = [...root.querySelectorAll<HTMLLabelElement>(`#${CaseFlagFormFields.STATUS} label`)]
        .map(label => label.textContent?.trim() ?? '');
      expect(values).toEqual(Object.values(CaseFlagStatus));
    } finally {
      fixture.destroy();
    }
  });

  it('populates comments from English when English is the default language', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: 'English flag comment',
      flagComment_cy: 'Sylw Cymraeg'
    });
    try {
      const textarea = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);
      expect(textarea?.value).toBe('English flag comment');
    } finally {
      fixture.destroy();
    }
  });

  it('populates comments from Welsh when only Welsh comments are available', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: null,
      flagComment_cy: 'Sylw Cymraeg'
    });
    try {
      const textarea = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);
      expect(textarea?.value).toBe('Sylw Cymraeg');
    } finally {
      fixture.destroy();
    }
  });

  it('populates comments from Welsh when Welsh is selected', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: 'English flag comment',
      flagComment_cy: 'Sylw Cymraeg',
      language: 'cy'
    });
    try {
      const textarea = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);
      expect(textarea?.value).toBe('Sylw Cymraeg');
    } finally {
      fixture.destroy();
    }
  });

  it('falls back to English comments when Welsh is selected without Welsh comments', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: 'English fallback comment',
      flagComment_cy: null,
      language: 'cy'
    });
    try {
      const textarea = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);
      expect(textarea?.value).toBe('English fallback comment');
    } finally {
      fixture.destroy();
    }
  });

  it('shows the required comment error after a saved English comment is deleted', async () => {
    const { fixture, component } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: 'Saved English comment',
      flagComment_cy: null
    });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    const root = fixture.nativeElement as HTMLElement;
    const textarea = root.querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);

    try {
      expect(textarea).not.toBeNull();
      textarea!.value = '';
      textarea!.dispatchEvent(new Event('input'));
      component.onNext();
      fixture.detectChanges();

      expect(component.errorMessages).toEqual([{
        title: '',
        description: UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED,
        fieldId: CaseFlagFormFields.COMMENTS
      }]);
      expect(root.querySelector('#update-flag-comments-not-entered-error-message')?.textContent)
        .toContain(UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED);
      expect(emit).toHaveBeenCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
        errorMessages: component.errorMessages,
        selectedFlag: component.selectedFlag
      });
    } finally {
      fixture.destroy();
      scrollTo.mockRestore();
    }
  });

  it('shows the required comment error after the sole saved Welsh comment is deleted', async () => {
    const { fixture, component } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, {
      flagComment: null,
      flagComment_cy: 'Sylw Cymraeg'
    });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    const root = fixture.nativeElement as HTMLElement;
    const textarea = root.querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS}`);

    try {
      expect(textarea).not.toBeNull();
      textarea!.value = '';
      textarea!.dispatchEvent(new Event('input'));
      component.onNext();
      fixture.detectChanges();

      expect(component.errorMessages).toEqual([{
        title: '',
        description: UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED,
        fieldId: CaseFlagFormFields.COMMENTS
      }]);
      expect(root.querySelector('#update-flag-comments-not-entered-error-message')?.textContent)
        .toContain(UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED);
      expect(emit).toHaveBeenCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
        errorMessages: component.errorMessages,
        selectedFlag: component.selectedFlag
      });
    } finally {
      fixture.destroy();
      scrollTo.mockRestore();
    }
  });

  it('records external required-reason validation and emits the invalid flag update', async () => {
    const { fixture, component } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');

    try {
      component.onNext();
      fixture.detectChanges();

      expect(component.errorMessages).toEqual([{
        title: '',
        description: UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      }]);
      expect(component.statusReasonNotEnteredErrorMessage).toBe(UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL);
      expect(emit).toHaveBeenCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
        errorMessages: component.errorMessages,
        selectedFlag: component.selectedFlag
      });
    } finally {
      fixture.destroy();
      scrollTo.mockRestore();
    }
  });

  it('accepts a 200-character external reason and sets the flag Inactive with the full reason', async () => {
    const { fixture, component, formGroup } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    const root = fixture.nativeElement as HTMLElement;
    const textarea = root.querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.STATUS_CHANGE_REASON}`);

    try {
      expect(textarea).not.toBeNull();
      textarea!.value = maxLengthStatusReason;
      textarea!.dispatchEvent(new Event('input'));
      component.onNext();
      fixture.detectChanges();

      const statusKey = formGroup.get(CaseFlagFormFields.STATUS)?.value as keyof typeof CaseFlagStatus;
      expect(CaseFlagStatus[statusKey]).toBe(CaseFlagStatus.INACTIVE);
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe(maxLengthStatusReason);
      expect(component.errorMessages).toEqual([]);
      expect(root.querySelector('#update-flag-status-reason-not-entered-error-message')).toBeNull();
      expect(emit).toHaveBeenCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
        errorMessages: component.errorMessages,
        selectedFlag: component.selectedFlag
      });
    } finally {
      fixture.destroy();
      scrollTo.mockRestore();
    }
  });

  it('renders only Active and Inactive status radios for an Active flag', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, { status: CaseFlagStatus.ACTIVE });
    try {
      const root = fixture.nativeElement as HTMLElement;
      const values = [...root.querySelectorAll<HTMLLabelElement>(`#${CaseFlagFormFields.STATUS} label`)]
        .map(label => label.textContent?.trim() ?? '');
      expect(values).toEqual([CaseFlagStatus.ACTIVE, CaseFlagStatus.INACTIVE]);
    } finally {
      fixture.destroy();
    }
  });

  it.each([CaseFlagStatus.INACTIVE, CaseFlagStatus.NOT_APPROVED])('renders no status radios for terminal status %s', async status => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, { status });
    try {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelectorAll(`#${CaseFlagFormFields.STATUS} label`)).toHaveLength(0);
    } finally {
      fixture.destroy();
    }
  });

  it('uses the persisted original status when rendering available progressions', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, {
      status: CaseFlagStatus.INACTIVE,
      originalStatus: CaseFlagStatus.REQUESTED
    });
    try {
      const root = fixture.nativeElement as HTMLElement;
      const values = [...root.querySelectorAll<HTMLLabelElement>(`#${CaseFlagFormFields.STATUS} label`)]
        .map(label => label.textContent?.trim() ?? '');
      expect(values).toEqual(Object.values(CaseFlagStatus));
    } finally {
      fixture.destroy();
    }
  });

  it('shows the V2.1 warning for an externally visible flag and hides it for an internal flag', async () => {
    const externalFlag = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, { visibility: 'External' });
    const internalFlag = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, { visibility: 'Internal' });
    try {
      expect((externalFlag.fixture.nativeElement as HTMLElement).querySelector('.govuk-warning-text')?.textContent)
        .toContain(UpdateFlagStep.WARNING_TEXT);
      expect((internalFlag.fixture.nativeElement as HTMLElement).querySelector('.govuk-warning-text')).toBeNull();
    } finally {
      externalFlag.fixture.destroy();
      internalFlag.fixture.destroy();
    }
  });

  it('hides the V2.1 warning for the legacy Update context', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE, { visibility: 'External' });
    try {
      expect((fixture.nativeElement as HTMLElement).querySelector('.govuk-warning-text')).toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('hides the V2.1 warning for the external UpdateExternal context', async () => {
    const { fixture } = await renderUpdateFlag(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL, { visibility: 'External' });
    try {
      expect((fixture.nativeElement as HTMLElement).querySelector('.govuk-warning-text')).toBeNull();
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
