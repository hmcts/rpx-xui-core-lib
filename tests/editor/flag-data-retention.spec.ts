import { FormControl, UntypedFormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import { UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import { UpdateFlagAddTranslationFormComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag-add-translation-form/update-flag-add-translation-form.component';
import { CaseFlagFormFields, CaseFlagStatus } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

export const registered = true;

describe('Case flag data preservation', () => {
  it('discards translation drafts for an untranslated flag when translation is unchecked', () => {
    const detail: { id: string; value: Record<string, unknown> } = {
      id: 'untranslated', value: {
        flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: 'Saved English comment',
        flagComment_cy: null, otherDescription: null, otherDescription_cy: null
      }
    };
    const field = { id: 'flags', value: { details: [detail] }, formatted_value: { details: [structuredClone(detail)] } };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      caseField: field, pathToFlagsFormGroup: 'flags'
    };
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(false),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl(null),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: new FormControl(null),
      [CaseFlagFormFields.COMMENTS]: new FormControl('Saved English comment'),
      [CaseFlagFormFields.COMMENTS_WELSH]: new FormControl('Abandoned Welsh draft'),
      [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;
    const update = Object.assign(Object.create(UpdateFlagComponent.prototype), {
      formGroup: form, selectedFlag: selected
    }) as UpdateFlagComponent;

    writer.validateCaseFields([field]);
    update.validateTranslationNeeded();
    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment_cy).toBeNull();
    expect(field.value.details[0].value.flagComment).toBe('Saved English comment');
    expect(form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBeNull();
    expect(form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)).toBeNull();
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)).toBeNull();
  });

  it('restores an abandoned nested flag edit after hydration and selection of another flag', () => {
    const savedA = {
      flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'Saved A', flagComment_cy: 'Saved Welsh A',
      otherDescription: 'Original A', otherDescription_cy: 'Original Welsh A',
      flagUpdateComment: 'Saved reason A', dateTimeModified: '2026-01-01T00:00:00.000Z'
    };
    const savedB = { ...savedA, flagComment: 'Saved B', otherDescription: 'Original B' };
    const formatted = { partyFlags: { details: [
      { id: 'flag-a', value: savedA }, { id: 'flag-b', value: savedB }
    ] } };
    const baseline = structuredClone(formatted);
    const field = { id: 'party', value: { ...structuredClone(formatted), extraCaseData: 'Keep raw data' }, formatted_value: formatted };
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(null),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('Updated B'),
      [CaseFlagFormFields.COMMENTS]: new FormControl('Updated B comment'),
      [CaseFlagFormFields.COMMENTS_WELSH]: new FormControl('Updated Welsh B'),
      [CaseFlagFormFields.STATUS]: new FormControl('INACTIVE'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Reason B')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'party.partyFlags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: undefined,
      selectedManageCaseLocation: 'selectedManageCaseLocation', otherFlagTypeCode: 'OT0001',
      rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;

    writer.validateCaseFields([field]);
    const [abandoned, chosen] = field.value.partyFlags.details;
    Object.assign(abandoned.value, {
      status: CaseFlagStatus.INACTIVE, flagComment: 'Abandoned comment', flagComment_cy: 'Abandoned Welsh comment',
      otherDescription: 'Abandoned description', otherDescription_cy: 'Abandoned Welsh description',
      flagUpdateComment: 'Abandoned reason', dateTimeModified: '2099-01-01T00:00:00.000Z'
    });
    form.get('selectedManageCaseLocation')!.setValue({
      flagDetailDisplay: { flagDetail: { ...chosen.value, id: chosen.id } },
      caseField: field, pathToFlagsFormGroup: 'party.partyFlags'
    });
    writer.updateFlagInCollection();

    expect(abandoned.value).toEqual(baseline.partyFlags.details[0].value);
    expect(chosen.value).toMatchObject({
      status: CaseFlagStatus.INACTIVE, flagComment: 'Updated B comment',
      flagComment_cy: 'Updated Welsh B', otherDescription: 'Updated B', flagUpdateComment: 'Reason B'
    });
    expect(field.formatted_value).toEqual(baseline);
    expect(field.value.extraCaseData).toBe('Keep raw data');
    expect(field.value.partyFlags.details).not.toBe(field.formatted_value.partyFlags.details);
  });

  it.each(['nested', 'root'] as const)('detaches %s aliased baselines before subsequent edits', alias => {
    const formatted = { details: [{ id: 'flag-a', value: { status: CaseFlagStatus.ACTIVE, flagComment: 'Saved comment' } }] };
    const field = { value: alias === 'root' ? formatted : { details: formatted.details }, formatted_value: formatted };
    const writer = Object.create(WriteCaseFlagFieldComponent.prototype) as WriteCaseFlagFieldComponent;

    writer.validateCaseFields([field]);
    field.value.details[0].value.flagComment = 'New edit';

    expect(formatted.details[0].value.flagComment).toBe('Saved comment');
    expect(field.value).not.toBe(formatted);
    expect(field.value.details).not.toBe(formatted.details);
  });

  it('preserves the English Other description through unchecked translation and re-entry', () => {
    const detail = {
      id: 'flag-a', value: {
        flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE,
        otherDescription: 'Uses wheelchair', otherDescription_cy: 'Original Welsh description',
        flagComment: 'English comment', flagComment_cy: 'Original Welsh comment'
      }
    };
    const formatted = { details: [structuredClone(detail)] };
    const baseline = structuredClone(formatted);
    const field = { id: 'flags', value: { details: [detail] }, formatted_value: formatted };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      caseField: field, pathToFlagsFormGroup: 'flags'
    };
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(false),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('Abandoned English draft'),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: new FormControl('Abandoned Welsh draft'),
      [CaseFlagFormFields.COMMENTS]: new FormControl('English comment'),
      [CaseFlagFormFields.COMMENTS_WELSH]: new FormControl('Abandoned Welsh comment'),
      [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      selectedManageCaseLocation: 'selectedManageCaseLocation', otherFlagTypeCode: 'OT0001',
      rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;
    const update = Object.assign(Object.create(UpdateFlagComponent.prototype), {
      formGroup: form, selectedFlag: selected
    }) as UpdateFlagComponent;

    writer.validateCaseFields([field]);
    update.validateTranslationNeeded();
    expect(form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBeNull();
    form.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)!.setValue(true);
    const journey = { journeyEndPageNumber: 4 };
    const translation = new UpdateFlagAddTranslationFormComponent({
      addTojourneyCollection: vi.fn(), getJourneyCollectionMainObject: () => journey
    } as never);
    translation.formGroup = form;
    translation.ngOnInit();
    const restoredEnglish = form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)!.value;
    form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)!.setValue('Updated Welsh description');
    form.get(CaseFlagFormFields.COMMENTS_WELSH)!.setValue('Updated Welsh comment');
    writer.updateFlagInCollection();
    translation.ngOnDestroy();

    expect(field.value.details[0].value.otherDescription).toBe('Uses wheelchair');
    expect(restoredEnglish).toBe('Uses wheelchair');
    expect(field.value.details[0].value.otherDescription_cy).toBe('Updated Welsh description');
    expect(field.value.details[0].value.flagComment_cy).toBe('Updated Welsh comment');
    expect(field.formatted_value).toEqual(baseline);
    expect(journey.journeyEndPageNumber).toBe(4);
  });
});
