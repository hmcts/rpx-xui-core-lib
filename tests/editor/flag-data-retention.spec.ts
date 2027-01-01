import { FormControl, UntypedFormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import { UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import { UpdateFlagAddTranslationFormComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag-add-translation-form/update-flag-add-translation-form.component';
import { CaseFlagDisplayContextParameter, CaseFlagFormFields, CaseFlagStatus } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

export const registered = true;

describe('Case flag data preservation', () => {
  it('does not save an untouched English fallback as a Welsh flag comment', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: 'English source', flagComment_cy: null as string | null
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.COMMENTS]: new FormControl('English source'),
      [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language: 'cy' }
    }) as WriteCaseFlagFieldComponent;

    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment).toBe('English source');
    expect(field.value.details[0].value.flagComment_cy).toBeNull();
  });

  it('preserves a saved Welsh flag comment when its fallback control is untouched', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: 'English source', flagComment_cy: 'Sylw Cymraeg'
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.COMMENTS]: new FormControl('Sylw Cymraeg'),
      [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language: 'cy' }
    }) as WriteCaseFlagFieldComponent;

    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment_cy).toBe('Sylw Cymraeg');
  });

  it('does not save an untouched Welsh fallback as an English flag comment', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: null as string | null,
      flagComment_cy: 'Saved Welsh'
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const update = new UpdateFlagComponent({ language: 'en' } as never, {
      addTojourneyCollection: vi.fn(), setJourneyState: vi.fn()
    } as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Saved Welsh');

    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment).toBeNull();
    expect(field.value.details[0].value.flagComment_cy).toBe('Saved Welsh');
    update.ngOnDestroy();
  });

  it('saves a changed comment as Welsh when edited in the Welsh interface', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: 'English source', flagComment_cy: null as string | null
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const comments = new FormControl('Sylw newydd');
    comments.markAsDirty();
    const form = new UntypedFormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.COMMENTS]: comments,
      [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
    });
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language: 'cy' }
    }) as WriteCaseFlagFieldComponent;

    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment_cy).toBe('Sylw newydd');
  });

  it('saves an English comment edit as English if the interface switches to Welsh before submission', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, name: 'Concern',
      flagComment: 'English source', flagComment_cy: 'Sylw gwreiddiol'
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id }, visibility: 'Internal' },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    let language: 'en' | 'cy' = 'en';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = { addTojourneyCollection: vi.fn(), getJourneyState: vi.fn(), setJourneyState: vi.fn() };
    const update = new UpdateFlagComponent({ get language() { return language; } } as never, journey as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    const comments = form.get(CaseFlagFormFields.COMMENTS)!;
    comments.setValue('New English comment');
    comments.markAsDirty();
    language = 'cy';

    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { get language() { return language; } }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment).toBe('New English comment');
    expect(field.value.details[0].value.flagComment_cy).toBe('Sylw gwreiddiol');
    update.ngOnDestroy();
  });

  it('saves a Welsh comment edit as Welsh if the interface switches to English before submission', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, name: 'Concern',
      flagComment: 'English source', flagComment_cy: 'Sylw gwreiddiol'
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id }, visibility: 'Internal' },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    let language: 'en' | 'cy' = 'cy';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = { addTojourneyCollection: vi.fn(), getJourneyState: vi.fn(), setJourneyState: vi.fn() };
    const update = new UpdateFlagComponent({ get language() { return language; } } as never, journey as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    const comments = form.get(CaseFlagFormFields.COMMENTS)!;
    comments.setValue('Sylw newydd');
    comments.markAsDirty();
    language = 'en';

    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { get language() { return language; } }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();

    expect(field.value.details[0].value.flagComment).toBe('English source');
    expect(field.value.details[0].value.flagComment_cy).toBe('Sylw newydd');
    update.ngOnDestroy();
  });

  it('uses source and Welsh flag comments when entering translation from the Welsh update screen', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'English source', flagComment_cy: 'Saved Welsh'
    } };
    const field = { id: 'flags', value: { details: [detail] }, formatted_value: structuredClone({ details: [detail] }) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const language = 'cy';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = { addTojourneyCollection: vi.fn(), getJourneyCollectionMainObject: () => ({ journeyEndPageNumber: 4 }), getJourneyState: vi.fn(), setJourneyState: vi.fn() };
    const update = new UpdateFlagComponent({ language } as never, journey as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Saved Welsh');

    const translation = new UpdateFlagAddTranslationFormComponent(journey as never);
    translation.formGroup = form;
    translation.ngOnInit();

    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English source');
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('Saved Welsh');
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();
    expect(field.value.details[0].value.flagComment).toBe('English source');
    expect(field.value.details[0].value.flagComment_cy).toBe('Saved Welsh');
    translation.ngOnDestroy();
    update.ngOnDestroy();
  });

  it('carries a dirty Welsh single-control edit into the Welsh translation field on handoff', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'English source', flagComment_cy: 'Saved Welsh'
    } };
    const field = { id: 'flags', value: { details: [detail] }, formatted_value: structuredClone({ details: [detail] }) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const language = 'cy';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = { addTojourneyCollection: vi.fn(), getJourneyCollectionMainObject: () => ({ journeyEndPageNumber: 4 }), getJourneyState: vi.fn(), setJourneyState: vi.fn() };
    const update = new UpdateFlagComponent({ language } as never, journey as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    const comments = form.get(CaseFlagFormFields.COMMENTS)!;
    comments.setValue('New Welsh edit');
    comments.markAsDirty();

    const translation = new UpdateFlagAddTranslationFormComponent(journey as never);
    translation.formGroup = form;
    translation.ngOnInit();

    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English source');
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('New Welsh edit');
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();
    expect(field.value.details[0].value.flagComment).toBe('English source');
    expect(field.value.details[0].value.flagComment_cy).toBe('New Welsh edit');
    translation.ngOnDestroy();
    update.ngOnDestroy();
  });

  it('preserves a Welsh comment when the translation step is re-entered', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'English source', flagComment_cy: 'Saved Welsh'
    } };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: { id: 'flags', value: { details: [detail] } }
    };
    const language = 'cy';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = {
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => ({ journeyEndPageNumber: 4 }),
      getJourneyState: vi.fn(), setJourneyState: vi.fn()
    };
    const update = new UpdateFlagComponent({ language } as never, journey as never);
    update.formGroup = form;
    update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    update.ngOnInit();
    form.get(CaseFlagFormFields.COMMENTS)!.setValue('New Welsh edit');
    form.get(CaseFlagFormFields.COMMENTS)!.markAsDirty();

    const firstTranslation = new UpdateFlagAddTranslationFormComponent(journey as never);
    firstTranslation.formGroup = form;
    firstTranslation.ngOnInit();
    firstTranslation.ngOnDestroy();

    const reenteredTranslation = new UpdateFlagAddTranslationFormComponent(journey as never);
    reenteredTranslation.formGroup = form;
    reenteredTranslation.ngOnInit();

    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English source');
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('New Welsh edit');

    reenteredTranslation.ngOnDestroy();
    update.ngOnDestroy();
  });

  it('keeps Welsh comment ownership through update, translation, back and re-entry', () => {
    const detail = { id: 'flag-a', value: {
      flagCode: 'RA001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'English source', flagComment_cy: 'Saved Welsh'
    } };
    const flags = { details: [detail] };
    const field = { id: 'flags', value: structuredClone(flags), formatted_value: structuredClone(flags) };
    const selected = {
      flagDetailDisplay: { flagDetail: { ...detail.value, id: detail.id } },
      pathToFlagsFormGroup: 'flags', caseField: field
    };
    const language = 'cy';
    const form = new UntypedFormGroup({ selectedManageCaseLocation: new FormControl(selected) });
    const journey = {
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => ({ journeyEndPageNumber: 4 }),
      getJourneyState: vi.fn(), setJourneyState: vi.fn()
    };
    const createUpdate = () => {
      const update = new UpdateFlagComponent({ language } as never, journey as never);
      update.formGroup = form;
      update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
      update.ngOnInit();
      return update;
    };
    const firstUpdate = createUpdate();
    form.get(CaseFlagFormFields.COMMENTS)!.setValue('Welsh edit before translation');
    form.get(CaseFlagFormFields.COMMENTS)!.markAsDirty();

    const firstTranslation = new UpdateFlagAddTranslationFormComponent(journey as never);
    firstTranslation.formGroup = form;
    firstTranslation.ngOnInit();
    form.get(CaseFlagFormFields.COMMENTS)!.setValue('English translation draft');
    form.get(CaseFlagFormFields.COMMENTS_WELSH)!.setValue('Welsh translation draft');
    firstUpdate.ngOnDestroy();
    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English translation draft');
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('Welsh translation draft');
    firstTranslation.ngOnDestroy();

    const backUpdate = createUpdate();
    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Welsh translation draft');
    form.get(CaseFlagFormFields.COMMENTS)!.setValue('Welsh edit after Back');
    form.get(CaseFlagFormFields.COMMENTS)!.markAsDirty();
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
      otherFlagTypeCode: 'OT0001', rpxTranslationService: { language }
    }) as WriteCaseFlagFieldComponent;
    writer.updateFlagInCollection();
    backUpdate.ngOnDestroy();

    expect(field.value.details[0].value.flagComment).toBe('English translation draft');
    expect(field.value.details[0].value.flagComment_cy).toBe('Welsh edit after Back');
    const reenteredTranslation = new UpdateFlagAddTranslationFormComponent(journey as never);
    reenteredTranslation.formGroup = form;
    reenteredTranslation.ngOnInit();
    expect(form.get(CaseFlagFormFields.COMMENTS)?.value).toBe('English translation draft');
    expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('Welsh edit after Back');
    reenteredTranslation.ngOnDestroy();
  });

  it('clears a saved Welsh reason only after explicit translation deselection', () => {
    for (const language of ['en', 'cy'] as const) {
      for (const translationToggleDirty of [true, false]) {
        const detail: { id: string; value: Record<string, unknown> } = {
          id: 'untranslated', value: {
            flagCode: 'RA001', status: CaseFlagStatus.ACTIVE, flagComment: 'Saved English comment',
            flagComment_cy: null, otherDescription: null, otherDescription_cy: null,
            flagUpdateComment: 'Saved English reason', flagUpdateComment_cy: 'Saved Welsh reason'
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
          [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Saved English reason'),
          [CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH]: new FormControl('Saved Welsh reason'),
          [CaseFlagFormFields.STATUS]: new FormControl('ACTIVE')
        });
        if (translationToggleDirty) {
          const translationToggle = form.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)!;
          translationToggle.setValue(true);
          translationToggle.markAsDirty();
          translationToggle.setValue(false);
        }
        const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
          flagsData: [{ pathToFlagsFormGroup: 'flags', caseField: field }],
          formGroup: form, caseFlagParentFormGroup: form, selectedFlag: selected,
          otherFlagTypeCode: 'OT0001', rpxTranslationService: { language }
        }) as WriteCaseFlagFieldComponent;
        const update = Object.assign(Object.create(UpdateFlagComponent.prototype), {
          formGroup: form, selectedFlag: selected, internalUser2Point1EnabledUpdate: true,
          rpxTranslationService: { language }, flagDetail: selected.flagDetailDisplay.flagDetail
        }) as UpdateFlagComponent;

        writer.validateCaseFields([field]);
        update.validateTranslationNeeded();
        writer.updateFlagInCollection();

        expect(field.value.details[0].value.flagComment_cy).toBeNull();
        expect(field.value.details[0].value.flagUpdateComment_cy).toBe(
          translationToggleDirty ? null : 'Saved Welsh reason'
        );
        expect(field.value.details[0].value.flagUpdateComment).toBe('Saved English reason');
        expect(field.value.details[0].value.flagComment).toBe('Saved English comment');
        expect(form.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH) === null).toBe(translationToggleDirty);
        expect(form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBeNull();
        expect(form.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)).toBeNull();
        expect(form.get(CaseFlagFormFields.COMMENTS_WELSH)).toBeNull();
      }
    }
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
