import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseFlagDisplayContextParameter, CaseFlagFormFields, CaseFlagStatus, UpdateFlagErrorMessage } from '../../enums';
import { UpdateFlagComponent } from './update-flag.component';

function createComponent(options: {
  context?: CaseFlagDisplayContextParameter;
  language?: string;
  status?: CaseFlagStatus;
  originalStatus?: CaseFlagStatus;
  flagComment?: string;
  flagComment_cy?: string;
  flagUpdateComment?: string;
  subTypeValue?: string;
  subTypeValue_cy?: string;
  otherDescription?: string;
  otherDescription_cy?: string;
} = {}) {
  const flagDetail = {
    name: 'Support', status: options.status ?? CaseFlagStatus.ACTIVE,
    flagComment: options.flagComment, flagComment_cy: options.flagComment_cy,
    flagUpdateComment: options.flagUpdateComment, subTypeValue: options.subTypeValue,
    subTypeValue_cy: options.subTypeValue_cy, otherDescription: options.otherDescription,
    otherDescription_cy: options.otherDescription_cy
  };
  const selectedFlag = {
    originalStatus: options.originalStatus,
    flagDetailDisplay: { visibility: 'Internal', flagDetail }
  };
  const formGroup = new UntypedFormGroup({ selectedManageCaseLocation: new UntypedFormControl(selectedFlag) });
  const component = new UpdateFlagComponent(
    { language: options.language ?? 'en' } as never,
    { addTojourneyCollection: vi.fn() } as never
  );
  component.formGroup = formGroup;
  component.displayContextParameter = options.context ?? CaseFlagDisplayContextParameter.UPDATE;
  component.ngOnInit();
  return { component, formGroup, selectedFlag, flagDetail };
}

describe('Update flag component legacy contracts', () => {
  it('initializes English comments, status reason and the persisted original status', () => {
    const { component, formGroup } = createComponent({
      status: CaseFlagStatus.INACTIVE, originalStatus: CaseFlagStatus.ACTIVE,
      flagComment: 'Existing comment', flagComment_cy: 'Sylw', flagUpdateComment: 'Prior reason'
    });

    expect(formGroup.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Existing comment');
    expect(formGroup.get(CaseFlagFormFields.STATUS)?.value).toBe('ACTIVE');
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Prior reason');
    expect(formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.value).toBe(false);
    expect(component.validStatusProgressions).toEqual(['ACTIVE', 'INACTIVE']);
    expect(component.externalUserUpdate).toBe(false);
    expect(component.internalUserUpdate).toBe(true);
  });

  it('uses Welsh comments with English fallback and supports requested and terminal statuses', () => {
    const welsh = createComponent({ language: 'cy', flagComment: 'English', flagComment_cy: 'Cymraeg', status: CaseFlagStatus.REQUESTED });
    expect(welsh.formGroup.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Cymraeg');
    expect(welsh.component.validStatusProgressions).toEqual(['REQUESTED', 'ACTIVE', 'INACTIVE', 'NOT_APPROVED']);
    const fallback = createComponent({ language: 'cy', flagComment: 'English only' });
    expect(fallback.formGroup.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English only');
    const terminal = createComponent({ status: CaseFlagStatus.INACTIVE });
    expect(terminal.component.validStatusProgressions).toEqual([]);
  });

  it('does not create update controls when there is no selected flag detail', () => {
    const component = new UpdateFlagComponent({ language: 'en' } as never, { addTojourneyCollection: vi.fn() } as never);
    component.formGroup = new UntypedFormGroup({ selectedManageCaseLocation: new UntypedFormControl(null) });
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;

    expect(() => component.ngOnInit()).not.toThrow();
    expect(component.validStatusProgressions).toBeUndefined();
    expect(component.formGroup.contains(CaseFlagFormFields.COMMENTS)).toBe(false);
  });

  it('builds update titles from subtype or description and handles each context', () => {
    const { component, flagDetail } = createComponent({ subTypeValue: 'Urgent', otherDescription: 'Other' });
    expect(component.setUpdateCaseFlagTitle(flagDetail as never)).toBe('Update flag');
    expect(component.updateFlagDescription).toBe('"Support, Urgent"');
    flagDetail.subTypeValue = undefined;
    expect(component.setUpdateCaseFlagTitle(flagDetail as never)).toBe('Update flag');
    expect(component.updateFlagDescription).toBe('"Support, Other"');
    flagDetail.otherDescription = undefined;
    flagDetail.subTypeValue_cy = 'Brys';
    expect(component.setUpdateCaseFlagTitle(flagDetail as never)).toBe('Update flag');
    expect(component.updateFlagDescription).toBe('"Support, Brys"');
    expect(component.setUpdateCaseFlagTitle({} as never)).toBe('Update flag');
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_EXTERNAL;
    expect(component.setUpdateCaseFlagTitle(flagDetail as never)).toBe('Tell us why the support is no longer needed');
    component.displayContextParameter = CaseFlagDisplayContextParameter.CREATE;
    expect(component.setUpdateCaseFlagTitle(flagDetail as never)).toBe('');
  });

  it('uses external context, hides internal status reason and reports visibility case-insensitively', () => {
    const { component, formGroup, selectedFlag } = createComponent({
      context: CaseFlagDisplayContextParameter.UPDATE_EXTERNAL, flagComment: 'Existing'
    });
    selectedFlag.flagDetailDisplay.visibility = 'EXTERNAL';
    expect(component.externalUserUpdate).toBe(true);
    expect(component.internalUserUpdate).toBe(false);
    expect(component.externallyVisibleFlag).toBe(true);
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('');
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
    component.ngOnInit();
    expect(component.internalUser2Point1EnabledUpdate).toBe(true);
  });

  it('emits the external update state, forces inactive status and enforces required comments and reason', () => {
    const { component, formGroup } = createComponent({
      context: CaseFlagDisplayContextParameter.UPDATE_EXTERNAL, flagComment: 'Existing'
    });
    const emitted = vi.fn();
    component.caseFlagStateEmitter.subscribe(emitted);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('');

    component.onNext();

    expect(formGroup.get(CaseFlagFormFields.STATUS)?.value).toBe('INACTIVE');
    expect(component.errorMessages.map(error => error.description)).toEqual([
      UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED,
      UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL
    ]);
    expect(emitted).toHaveBeenCalledWith(expect.objectContaining({ selectedFlag: component.selectedFlag }));
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('checks status-reason required and 200-character boundaries without rejecting initial empty comments', () => {
    const { component, formGroup } = createComponent({ status: CaseFlagStatus.NOT_APPROVED });
    formGroup.get(CaseFlagFormFields.STATUS)?.setValue('NOT_APPROVED');
    component.onNext();
    expect(component.statusReasonNotEnteredErrorMessage).toBe(UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED);
    expect(component.commentsNotEnteredErrorMessage).toBeNull();

    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('c'.repeat(201));
    formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('r'.repeat(201));
    component.onNext();
    expect(component.commentsCharLimitErrorMessage).toBe(UpdateFlagErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED);
    expect(component.statusReasonCharLimitErrorMessage).toBe(UpdateFlagErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED);
    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('c'.repeat(200));
    formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('r'.repeat(200));
    component.onNext();
    expect(component.errorMessages).toEqual([]);
  });

  it('clears stale Welsh translation fields when translation is no longer requested', () => {
    const { component, formGroup, flagDetail } = createComponent({ flagComment_cy: 'Welsh', otherDescription: 'Other' });
    formGroup.addControl(CaseFlagFormFields.COMMENTS_WELSH, new UntypedFormControl('Welsh'));
    formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION, new UntypedFormControl('Other'));
    formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH, new UntypedFormControl('Arall'));

    component.validateTranslationNeeded();

    expect(flagDetail.flagComment_cy).toBeNull();
    expect(flagDetail.otherDescription).toBe('Other');
    expect(flagDetail.otherDescription_cy).toBeNull();
    expect(formGroup.contains(CaseFlagFormFields.COMMENTS_WELSH)).toBe(false);
    expect(formGroup.contains(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBe(false);
    expect(formGroup.contains(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)).toBe(false);
  });

  it('keeps translations when requested and advances only when validation succeeds', () => {
    const { component, formGroup, flagDetail } = createComponent({ flagComment_cy: 'Welsh' });
    formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
    component.journeyPageNumber = 1;
    component.journeyEndPageNumber = 2;
    const childNext = vi.fn();
    component.childJourney = { next: childNext } as never;
    component.next();
    expect(flagDetail.flagComment_cy).toBe('Welsh');
    expect(childNext).toHaveBeenCalledOnce();

    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('x'.repeat(201));
    childNext.mockClear();
    component.next();
    expect(childNext).not.toHaveBeenCalled();
  });

  it('marks a flag inactive in the selected detail and its form status control', () => {
    const { component, formGroup, flagDetail } = createComponent();
    component.onMakeInactive();
    expect(flagDetail.status).toBe(CaseFlagStatus.INACTIVE);
    expect(formGroup.get(CaseFlagFormFields.STATUS)?.value).toBe('INACTIVE');
  });
});
