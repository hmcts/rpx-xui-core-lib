import { TestBed } from '@angular/core/testing';
import { FormControl, UntypedFormGroup } from '@angular/forms';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { FlagStatusReasonControl, UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import { FlagDetailDisplayWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import { CaseFlagDisplayContextParameter, CaseFlagFieldState, CaseFlagFormFields, CaseFlagStatus, UpdateFlagErrorMessage } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

const selectedFlag = (status: string, extras: Record<string, unknown> = {}) => ({
  flagDetailDisplay: {
    visibility: 'Internal',
    flagDetail: {
      id: 'flag-1',
      name: 'Reasonable adjustment',
      flagCode: 'RA001',
      status,
      flagComment: 'Existing comment',
      flagComment_cy: null,
      flagUpdateComment: null,
      ...extras
    }
  },
  pathToFlagsFormGroup: 'flags'
}) as unknown as FlagDetailDisplayWithFormGroupPath;

const createUpdate = (status = CaseFlagStatus.ACTIVE, context = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, extras: Record<string, unknown> = {}) => {
  const selected = selectedFlag(status, extras);
  const formGroup = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
  const component = TestBed.runInInjectionContext(() => new UpdateFlagComponent(
    { language: 'en' } as ConstructorParameters<typeof UpdateFlagComponent>[0],
    new MultipageComponentStateService()
  ));
  component.formGroup = formGroup;
  component.displayContextParameter = context;
  vi.spyOn(component.caseFlagStateEmitter, 'emit');
  onTestFinished(() => component.ngOnDestroy());
  component.ngOnInit();
  return { component, selected, formGroup };
};

describe('Case flag update contracts', () => {
  it('uses the original persisted status to determine allowed updates after an unsaved status change', () => {
    const { component } = createUpdate(CaseFlagStatus.ACTIVE, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1);
    component.selectedFlag.originalStatus = CaseFlagStatus.REQUESTED;
    component.ngOnDestroy();
    component.ngOnInit();
    expect(component.validStatusProgressions).toEqual(Object.keys(CaseFlagStatus));
  });

  it('allows an Active flag to remain Active or become Inactive only', () => {
    const { component } = createUpdate(CaseFlagStatus.ACTIVE);
    expect(component.validStatusProgressions).toEqual(['ACTIVE', 'INACTIVE']);
  });

  it('requires a replacement comment when an existing comment is cleared', () => {
    const { component, formGroup } = createUpdate();
    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('');
    component.onNext();
    expect(component.errorMessages).toEqual([{
      title: '',
      description: UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED,
      fieldId: CaseFlagFormFields.COMMENTS
    }]);
    expect(component.caseFlagStateEmitter.emit).toHaveBeenCalledWith(expect.objectContaining({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
      errorMessages: component.errorMessages
    }));
  });

  it('accepts a 200-character comment and reports one character over the supported limit', () => {
    const { component, formGroup } = createUpdate();
    formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('x'.repeat(200));
    component.onNext();
    expect(component.errorMessages).toEqual([]);
    const overLimit = createUpdate();
    overLimit.formGroup.get(CaseFlagFormFields.COMMENTS)?.setValue('x'.repeat(201));
    overLimit.component.onNext();
    expect(overLimit.component.errorMessages).toEqual([{
      title: '',
      description: UpdateFlagErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED,
      fieldId: CaseFlagFormFields.COMMENTS
    }]);
  });

  it('accepts a 200-character status reason and rejects one character over the supported limit', () => {
    const withinLimit = createUpdate();
    withinLimit.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('x'.repeat(200));
    withinLimit.component.onNext();
    expect(withinLimit.component.errorMessages).toEqual([]);
    const overLimit = createUpdate();
    overLimit.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('x'.repeat(201));
    overLimit.component.onNext();
    expect(overLimit.component.errorMessages).toEqual([{
      title: '',
      description: UpdateFlagErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED,
      fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
    }]);
  });

  it('requires an update reason when a Requested flag is changed to Not approved', () => {
    const { component, formGroup } = createUpdate(CaseFlagStatus.REQUESTED);
    formGroup.get(CaseFlagFormFields.STATUS)?.setValue('NOT_APPROVED');
    component.onNext();
    expect(component.errorMessages).toContainEqual({
      title: '',
      description: UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED,
      fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
    });
  });

  it('requires an external update reason and emits the forced Inactive status', () => {
    const { component, formGroup } = createUpdate(CaseFlagStatus.REQUESTED, CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    component.onNext();
    expect(formGroup.get(CaseFlagFormFields.STATUS)?.value).toBe('INACTIVE');
    expect(component.errorMessages).toContainEqual({
      title: '',
      description: UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL,
      fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
    });
    expect(component.caseFlagStateEmitter.emit).toHaveBeenCalledWith(expect.objectContaining({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
      selectedFlag: component.selectedFlag
    }));
  });

  it('removes stale Welsh translation fields when translation is no longer requested', () => {
    const { component, selected, formGroup } = createUpdate(CaseFlagStatus.ACTIVE, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, {
      flagComment_cy: 'Hen sylw', otherDescription: 'Old description', otherDescription_cy: 'Hen ddisgrifiad',
      flagUpdateComment: 'Original English reason', flagUpdateComment_cy: 'Hen reswm'
    });
    formGroup.addControl(CaseFlagFormFields.COMMENTS_WELSH, new FormControl('Hen sylw'));
    formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION, new FormControl('Old description'));
    formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH, new FormControl('Hen ddisgrifiad'));
    const translationToggle = formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)!;
    expect(translationToggle.value).toBe(false);
    expect(translationToggle.pristine).toBe(true);
    const translatedReason = new FormControl('Hen reswm') as FlagStatusReasonControl;
    formGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, translatedReason);
    // Method-level contract for the same translation-deselection cleanup used by onNext().
    component.validateTranslationNeeded();
    expect(selected.flagDetailDisplay.flagDetail).toMatchObject({
      flagComment_cy: null,
      otherDescription: 'Old description',
      otherDescription_cy: null,
      flagUpdateComment: 'Original English reason',
      flagUpdateComment_cy: null
    });
    expect(formGroup.get(CaseFlagFormFields.COMMENTS_WELSH)).toBeNull();
    expect(formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBeNull();
    expect(formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)).toBeNull();
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Original English reason');

    const ordinaryDraft = createUpdate(CaseFlagStatus.ACTIVE, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, {
      flagUpdateComment: 'Original English reason', flagUpdateComment_cy: 'Saved ordinary Welsh reason'
    });
    const ordinaryWelshReason = new FormControl('Saved ordinary Welsh reason') as FlagStatusReasonControl;
    ordinaryDraft.formGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, ordinaryWelshReason);
    const ordinaryTranslationToggle = ordinaryDraft.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)!;
    ordinaryTranslationToggle.setValue(true);
    ordinaryTranslationToggle.markAsDirty();
    ordinaryTranslationToggle.setValue(false);
    ordinaryDraft.component.validateTranslationNeeded();
    expect(ordinaryDraft.selected.flagDetailDisplay.flagDetail.flagUpdateComment_cy).toBeNull();
    expect(ordinaryDraft.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();

    const ordinaryReasonDraft = createUpdate(CaseFlagStatus.ACTIVE, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, {
      flagUpdateComment: 'Original English reason', flagUpdateComment_cy: 'Saved Welsh reason'
    });
    const ordinaryWelshControl = new FormControl('Edited Welsh draft') as FlagStatusReasonControl;
    ordinaryWelshControl.ordinaryReason = { value: 'Ordinary Welsh draft', dirty: true };
    ordinaryReasonDraft.formGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, ordinaryWelshControl);
    ordinaryReasonDraft.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('Edited English reason');
    ordinaryReasonDraft.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.markAsDirty();
    ordinaryReasonDraft.component.validateTranslationNeeded();
    expect(ordinaryReasonDraft.selected.flagDetailDisplay.flagDetail.flagUpdateComment_cy).toBeNull();
    expect(ordinaryReasonDraft.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();
    expect(ordinaryReasonDraft.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Edited English reason');

    const absentWelshReason = createUpdate(CaseFlagStatus.ACTIVE, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, {
      flagUpdateComment: 'Original English reason'
    });
    expect(Object.hasOwn(absentWelshReason.selected.flagDetailDisplay.flagDetail, 'flagUpdateComment_cy')).toBe(false);
    absentWelshReason.component.onNext();
    expect(Object.hasOwn(absentWelshReason.selected.flagDetailDisplay.flagDetail, 'flagUpdateComment_cy')).toBe(false);
    expect(absentWelshReason.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();
  });

  it('persists the edited status, comments and reason to the selected flag while retaining its sibling', () => {
    const target: { id: string; value: Record<string, unknown> } = { id: 'flag-1', value: { id: 'flag-1', flagCode: 'RA001', status: 'Requested', flagComment: 'Before', flagUpdateComment: null } };
    const sibling: { id: string; value: Record<string, unknown> } = { id: 'flag-2', value: { id: 'flag-2', flagCode: 'RA002', status: 'Active', flagComment: 'Keep me' } };
    const flagsValue = { details: [target, sibling] };
    const caseField = { value: { ...flagsValue }, formatted_value: structuredClone(flagsValue) };
    const selected = {
      flagDetailDisplay: { flagDetail: target.value },
      pathToFlagsFormGroup: 'flags',
      caseField
    } as unknown as FlagDetailDisplayWithFormGroupPath;
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.COMMENTS]: new FormControl('Edited comment'),
      [CaseFlagFormFields.STATUS]: new FormControl('NOT_APPROVED'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Decision recorded')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ caseField, pathToFlagsFormGroup: 'flags' }],
      selectedFlag: selected,
      caseFlagParentFormGroup: form,
      rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;

    writer.updateFlagInCollection();

    expect(target.value).toMatchObject({
      status: CaseFlagStatus.NOT_APPROVED,
      flagComment: 'Edited comment',
      flagUpdateComment: 'Decision recorded'
    });
    expect(target.value.dateTimeModified).toEqual(expect.any(String));
    expect(typeof target.value.dateTimeModified).toBe('string');
    expect(Number.isNaN(Date.parse(target.value.dateTimeModified as string))).toBe(false);
    expect(sibling.value).toMatchObject({ id: 'flag-2', flagCode: 'RA002', status: 'Active', flagComment: 'Keep me' });
    expect(selected.originalStatus).toBe('Requested');
  });
});
