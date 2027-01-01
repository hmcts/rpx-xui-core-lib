import { FormControl, FormGroup } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  ManageCaseFlagsComponent, MultipageComponentStateService, UpdateFlagAddTranslationFormComponent, UpdateFlagComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { SelectFlagLocationComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-location/select-flag-location.component';
import { SelectFlagTypeComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component';
import type { FlagDetail, FlagsWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import {
  CaseFlagDisplayContextParameter, CaseFlagErrorMessage, CaseFlagFieldState, CaseFlagFormFields, CaseFlagStatus, CaseFlagWizardStepTitle,
  SelectFlagLocationErrorMessage, SelectFlagTypeErrorMessage, UpdateFlagErrorMessage
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import type { FlagType } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-flag';
import { RefdataCaseFlagType } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-flag/refdata-case-flag-type.enum';
import { MultipageComponentStateService as SourceMultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

export const registered = true;

function setupWriter(language: 'en' | 'cy' = 'en') {
  const editData = new CaseEditDataService();
  const flagState = new CaseFlagStateService();
  const writer = new WriteCaseFlagFieldComponent(
    null, editData, flagState, { language } as ConstructorParameters<typeof WriteCaseFlagFieldComponent>[3],
    null, null, new SourceMultipageComponentStateService()
  );
  writer.isDisplayContextParameterExternal = false;
  writer.isDisplayContextParameter2Point1Enabled = false;
  return { writer, editData };
}

function caseField(id: string, value: CaseField['value']): CaseField {
  return Object.assign(new CaseField(), { id, value });
}

function flagType(name: string, flagCode: string, Path: string[], childFlags: FlagType[] = []): FlagType {
  return {
    name, flagCode, Path, childFlags, isParent: childFlags.length > 0,
    name_cy: '', hearingRelevant: false, flagComment: true, defaultStatus: CaseFlagStatus.ACTIVE,
    externallyAvailable: true, listOfValuesLength: 0, listOfValues: []
  };
}

function selectType(root: FlagType, savedSelection: FlagType | null, external: boolean) {
  const getCaseFlagsRefdata = () => of([root]);
  const component = new SelectFlagTypeComponent(
    { getCaseFlagsRefdata } as unknown as ConstructorParameters<typeof SelectFlagTypeComponent>[0], new SourceMultipageComponentStateService()
  );
  component.hmctsServiceId = 'service-1';
  component.isDisplayContextParameterExternal = external;
  component.formGroup = new FormGroup({ [CaseFlagFormFields.FLAG_TYPE]: new FormControl(savedSelection) });
  vi.spyOn(component, 'addState').mockImplementation(() => undefined);
  component.ngOnInit();
  return component;
}

function selectLocation(flagsData: FlagsWithFormGroupPath[], selectedLocation: FlagsWithFormGroupPath | null = null) {
  const component = new SelectFlagLocationComponent(new SourceMultipageComponentStateService());
  component.formGroup = new FormGroup({ selectedLocation: new FormControl(selectedLocation) });
  component.flagsData = flagsData;
  return component;
}

function selectTypeWithRefdata(
  root: FlagType,
  options: {
    hmctsServiceId?: string;
    caseTypeId?: string;
    jurisdiction?: string;
    selectedFlagsLocation?: FlagsWithFormGroupPath;
    getCaseFlagsRefdata?: ReturnType<typeof vi.fn>;
    getHmctsServiceDetailsByCaseType?: ReturnType<typeof vi.fn>;
    getHmctsServiceDetailsByServiceName?: ReturnType<typeof vi.fn>;
  } = {},
  beforeInit?: (component: SelectFlagTypeComponent) => void
) {
  const refdata = {
    getCaseFlagsRefdata: options.getCaseFlagsRefdata ?? vi.fn(() => of([root])),
    getHmctsServiceDetailsByCaseType: options.getHmctsServiceDetailsByCaseType ?? vi.fn(() => of([{ service_code: 'service-from-case-type' }])),
    getHmctsServiceDetailsByServiceName: options.getHmctsServiceDetailsByServiceName ?? vi.fn(() => of([{ service_code: 'service-from-jurisdiction' }]))
  };
  const component = new SelectFlagTypeComponent(
    refdata as unknown as ConstructorParameters<typeof SelectFlagTypeComponent>[0], new SourceMultipageComponentStateService()
  );
  component.hmctsServiceId = options.hmctsServiceId ?? '';
  component.caseTypeId = options.caseTypeId ?? 'case-type-1';
  component.jurisdiction = options.jurisdiction ?? 'Example';
  component.selectedFlagsLocation = options.selectedFlagsLocation ?? {
    flags: { partyName: 'Applicant', flagsCaseFieldId: 'partyFlags' } as never,
    pathToFlagsFormGroup: 'partyFlags', caseField: caseField('partyFlags', null)
  };
  component.formGroup = new FormGroup({});
  vi.spyOn(component, 'addState').mockImplementation(() => undefined);
  beforeInit?.(component);
  component.ngOnInit();
  return { component, refdata };
}

function setupStatusReasonWriter(language: 'en' | 'cy') {
  const saved: FlagDetail = {
    id: 'target', name: 'Support flag', flagCode: 'FLAG01', status: CaseFlagStatus.ACTIVE,
    flagUpdateComment: 'Saved English reason', flagUpdateComment_cy: 'Rheswm gwreiddiol',
    hearingRelevant: false, dateTimeCreated: '2026-01-01T00:00:00.000Z', path: []
  };
  const savedSibling: FlagDetail = { ...saved, id: 'sibling', flagUpdateComment_cy: undefined };
  const target = { id: 'target', value: { ...saved } };
  const sibling = { id: 'sibling', value: { ...savedSibling, flagUpdateComment_cy: 'Prior Welsh draft' } };
  const field = caseField('caseFlags', { details: [target, sibling] });
  field.formatted_value = {
    details: [{ id: 'target', value: saved }, { id: 'sibling', value: savedSibling }]
  };
  const { writer } = setupWriter(language);
  writer.flagsData = [{ flags: {}, caseField: field, pathToFlagsFormGroup: 'caseFlags' }];
  writer.selectedFlag = {
    flagDetailDisplay: { partyName: 'Party', flagDetail: saved, flagsCaseFieldId: 'caseFlags', visibility: 'Internal' },
    pathToFlagsFormGroup: 'caseFlags', caseField: field
  };
  writer.caseFlagParentFormGroup = new FormGroup({
    selectedManageCaseLocation: new FormControl(writer.selectedFlag)
  });
  return { writer, target, sibling };
}

describe('Case flag writer collection contracts', () => {
  it('persists a Welsh-only status reason from the update form without replacing English', () => {
    const { writer, target, sibling } = setupStatusReasonWriter('cy');
    const component = new UpdateFlagComponent(
      { language: 'cy' } as ConstructorParameters<typeof UpdateFlagComponent>[0], new MultipageComponentStateService()
    );
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
    component.formGroup = writer.caseFlagParentFormGroup;
    try {
      component.ngOnInit();
      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)).toBeNull();
      const reason = component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH);
      expect(reason?.value).toBe('Rheswm gwreiddiol');
      component.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
      reason?.setValue('Rheswm Cymraeg');
      component.formGroup.get(CaseFlagFormFields.STATUS)?.setValue('INACTIVE');

      component.validateTranslationNeeded();
      writer.updateFlagInCollection();

      expect(target.value).toMatchObject({
        status: CaseFlagStatus.INACTIVE, flagUpdateComment: 'Saved English reason', flagUpdateComment_cy: 'Rheswm Cymraeg'
      });
      expect(sibling.value).not.toHaveProperty('flagUpdateComment_cy');
      expect(writer.selectedFlag.originalStatus).toBe(CaseFlagStatus.ACTIVE);
    } finally {
      component.ngOnDestroy();
    }
  });

  it('persists both status reasons from the translation form', () => {
    const { writer, target } = setupStatusReasonWriter('en');
    const multipage = new MultipageComponentStateService();
    multipage.addTojourneyCollection(writer);
    const component = new UpdateFlagAddTranslationFormComponent(multipage);
    component.formGroup = writer.caseFlagParentFormGroup;
    component.formGroup.addControl(CaseFlagFormFields.STATUS, new FormControl('INACTIVE'));
    try {
      component.ngOnInit();
      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Saved English reason');
      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value).toBe('Rheswm gwreiddiol');
      component.formGroup.patchValue({
        [CaseFlagFormFields.STATUS_CHANGE_REASON]: 'Support ended',
        [CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH]: 'Daeth cymorth i ben'
      });
      writer.updateFlagInCollection();

      expect(target.value).toMatchObject({
        status: CaseFlagStatus.INACTIVE, flagUpdateComment: 'Support ended', flagUpdateComment_cy: 'Daeth cymorth i ben'
      });
    } finally {
      component.ngOnDestroy();
    }
  });

  it('updates the selected Other flag and restores untouched details across both collections', () => {
    const targetOriginal: FlagDetail = {
      id: 'target', name: 'Other', flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE,
      otherDescription: null, otherDescription_cy: null,
      flagComment: null, flagComment_cy: null, flagUpdateComment: null, flagUpdateComment_cy: null,
      hearingRelevant: false, dateTimeCreated: '2026-01-01T00:00:00.000Z',
      dateTimeModified: '2022-02-13T00:00:00.000', path: []
    };
    const siblingOriginal: FlagDetail = {
      id: 'sibling', name: 'Sign language', flagCode: 'BSL', status: CaseFlagStatus.ACTIVE,
      otherDescription: 'Original description', otherDescription_cy: 'Welsh description',
      flagComment: 'Original new comment 1', flagComment_cy: 'Welsh new comment 1',
      flagUpdateComment: 'Status change 1', flagUpdateComment_cy: 'Status change 1 (Welsh)',
      hearingRelevant: false, dateTimeCreated: '2026-01-01T00:00:00.000Z',
      dateTimeModified: '2022-02-14T00:00:00.000', path: []
    };
    const otherCollectionFirst: FlagDetail = {
      ...targetOriginal, id: 'other-first', name: 'Wheelchair access', flagCode: 'WCA'
    };
    const otherCollectionSecond: FlagDetail = {
      ...siblingOriginal, id: 'other-second', name: 'Foreign national offender', flagCode: 'FNO',
      otherDescription: 'Another description', otherDescription_cy: 'Cymraeg',
      flagComment: 'Original new comment 2', flagComment_cy: 'Welsh new comment 2',
      flagUpdateComment: 'Status change 2', flagUpdateComment_cy: 'Status change 2 (Welsh)',
      dateTimeModified: '2022-02-15T00:00:00.000'
    };
    const selectedValue = {
      details: [
        { id: targetOriginal.id, value: { ...targetOriginal, otherDescription: 'Unsaved description', status: CaseFlagStatus.INACTIVE } },
        { id: siblingOriginal.id, value: { ...siblingOriginal, otherDescription: 'Unsaved sibling description', status: CaseFlagStatus.INACTIVE } }
      ]
    };
    const otherCollectionValue = {
      details: [
        { id: otherCollectionFirst.id, value: { ...otherCollectionFirst, otherDescription: 'Unsaved other description' } },
        { id: otherCollectionSecond.id, value: { ...otherCollectionSecond, flagComment: 'Unsaved other comment' } }
      ]
    };
    const selectedField = caseField('CaseFlag1', selectedValue as never);
    selectedField.formatted_value = { details: [targetOriginal, siblingOriginal].map(value => ({ id: value.id, value })) } as never;
    const otherField = caseField('CaseFlag2', otherCollectionValue as never);
    otherField.formatted_value = {
      details: [otherCollectionFirst, otherCollectionSecond].map(value => ({ id: value.id, value }))
    } as never;

    const { writer } = setupWriter('en');
    writer.flagsData = [
      { flags: {}, caseField: selectedField, pathToFlagsFormGroup: 'CaseFlag1' },
      { flags: {}, caseField: otherField, pathToFlagsFormGroup: 'CaseFlag2' }
    ];
    writer.selectedFlag = {
      flagDetailDisplay: { partyName: 'John Smith', flagDetail: targetOriginal, flagsCaseFieldId: 'CaseFlag1' },
      pathToFlagsFormGroup: 'CaseFlag1', caseField: selectedField
    } as never;
    writer.caseFlagParentFormGroup = new FormGroup({
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('A description'),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: new FormControl('A description (Welsh)'),
      [CaseFlagFormFields.COMMENTS]: new FormControl('An updated comment'),
      [CaseFlagFormFields.COMMENTS_WELSH]: new FormControl('An updated comment (Welsh)'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Status set to inactive'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH]: new FormControl('Status set to inactive (Welsh)'),
      [CaseFlagFormFields.STATUS]: new FormControl('INACTIVE')
    });

    writer.updateFlagInCollection();

    expect(selectedValue.details[0].value).toMatchObject({
      otherDescription: 'A description', otherDescription_cy: 'A description (Welsh)',
      flagComment: 'An updated comment', flagComment_cy: 'An updated comment (Welsh)',
      flagUpdateComment: 'Status set to inactive', flagUpdateComment_cy: 'Status set to inactive (Welsh)',
      status: CaseFlagStatus.INACTIVE
    });
    expect(Date.parse(String(selectedValue.details[0].value.dateTimeModified)))
      .toBeGreaterThan(Date.parse(targetOriginal.dateTimeModified as string));
    expect(writer.selectedFlag?.originalStatus).toBe(CaseFlagStatus.ACTIVE);
    expect(selectedValue.details[1].value).toEqual(siblingOriginal);
    expect(otherCollectionValue.details).toEqual([
      { id: otherCollectionFirst.id, value: otherCollectionFirst },
      { id: otherCollectionSecond.id, value: otherCollectionSecond }
    ]);
  });

  it('stores a blank Welsh status reason as null when the translation form explicitly clears it', () => {
    const { writer, target } = setupStatusReasonWriter('en');
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.STATUS, new FormControl('INACTIVE'));
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON, new FormControl('Support ended'));
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, new FormControl(''));

    writer.updateFlagInCollection();

    expect(target.value.flagUpdateComment).toBe('Support ended');
    expect(target.value.flagUpdateComment_cy).toBeNull();
  });

  it('never populates the external Welsh status reason with saved internal text', () => {
    const { writer, target } = setupStatusReasonWriter('cy');
    writer.isDisplayContextParameterExternal = true;
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON, new FormControl('Internal English draft'));
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, new FormControl('Internal Welsh draft'));
    writer.caseFlagParentFormGroup.addControl(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED, new FormControl(true));
    const component = new UpdateFlagComponent(
      { language: 'cy' } as ConstructorParameters<typeof UpdateFlagComponent>[0], new MultipageComponentStateService()
    );
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_EXTERNAL;
    component.formGroup = writer.caseFlagParentFormGroup;
    try {
      component.ngOnInit();

      const canonicalReason = component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON);
      expect(canonicalReason?.value).toBe('');
      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();
      expect(writer.manageFlagFinalState).toBe(CaseFlagFieldState.FLAG_UPDATE);
      expect(writer.canMoveToFinalReviewStage({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE, errorMessages: []
      })).toBe(true);

      canonicalReason?.setValue('Nid oes angen cymorth mwyach');
      component.formGroup.get(CaseFlagFormFields.STATUS)?.setValue('INACTIVE');
      writer.updateFlagInCollection();

      expect(component.formGroup.value.flagStatusReasonChange).toBe('Nid oes angen cymorth mwyach');
      expect(target.value).toMatchObject({
        status: CaseFlagStatus.INACTIVE,
        flagUpdateComment: 'Nid oes angen cymorth mwyach',
        flagUpdateComment_cy: 'Rheswm gwreiddiol'
      });
    } finally {
      component.ngOnDestroy();
    }
  });

  it('keeps the default status reason control for legacy internal updates in Welsh', () => {
    const { writer, target } = setupStatusReasonWriter('cy');
    delete writer.selectedFlag.flagDetailDisplay.flagDetail.flagUpdateComment_cy;
    delete target.value.flagUpdateComment_cy;
    const component = new UpdateFlagComponent(
      { language: 'cy' } as ConstructorParameters<typeof UpdateFlagComponent>[0], new MultipageComponentStateService()
    );
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    component.formGroup = writer.caseFlagParentFormGroup;
    try {
      component.ngOnInit();

      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Saved English reason');
      expect(component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();
      writer.updateFlagInCollection();

      expect(target.value.flagUpdateComment).toBe('Saved English reason');
      expect(target.value).not.toHaveProperty('flagUpdateComment_cy');
    } finally {
      component.ngOnDestroy();
    }
  });

  it('leaves an absent Welsh status reason absent when the empty input is untouched', () => {
    const { writer, target } = setupStatusReasonWriter('cy');
    delete writer.selectedFlag.flagDetailDisplay.flagDetail.flagUpdateComment_cy;
    delete target.value.flagUpdateComment_cy;
    const component = new UpdateFlagComponent(
      { language: 'cy' } as ConstructorParameters<typeof UpdateFlagComponent>[0], new MultipageComponentStateService()
    );
    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
    component.formGroup = writer.caseFlagParentFormGroup;
    try {
      component.ngOnInit();
      const reason = component.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH);
      expect(reason?.value).toBeNull();
      expect(reason?.pristine).toBe(true);

      writer.updateFlagInCollection();

      expect(target.value.flagUpdateComment).toBe('Saved English reason');
      expect(target.value).not.toHaveProperty('flagUpdateComment_cy');
    } finally {
      component.ngOnDestroy();
    }
  });

  it('clears the Welsh status reason on explicit deselection while preserving English', () => {
    const { writer, target } = setupStatusReasonWriter('cy');
    const multipage = new MultipageComponentStateService();
    multipage.addTojourneyCollection(writer);
    const createUpdate = () => {
      const update = new UpdateFlagComponent({ language: 'cy' } as ConstructorParameters<typeof UpdateFlagComponent>[0], multipage);
      update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
      update.formGroup = writer.caseFlagParentFormGroup;
      update.ngOnInit();
      return update;
    };
    const update = createUpdate();
    update.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
    update.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.setValue('Rheswm newydd');
    update.ngOnDestroy();

    const translate = new UpdateFlagAddTranslationFormComponent(multipage);
    translate.formGroup = writer.caseFlagParentFormGroup;
    translate.ngOnInit();
    expect(translate.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value).toBe('Rheswm newydd');
    translate.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('Discard this draft');
    translate.ngOnDestroy();

    const returned = createUpdate();
    try {
      const translationNeeded = returned.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED);
      translationNeeded?.setValue(true);
      translationNeeded?.markAsDirty();
      translationNeeded?.setValue(false);
      returned.validateTranslationNeeded();
      expect(returned.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)).toBeNull();
      expect(returned.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();

      writer.updateFlagInCollection();
      expect(target.value.flagUpdateComment).toBe('Saved English reason');
      expect(target.value.flagUpdateComment_cy).toBeNull();
    } finally {
      returned.ngOnDestroy();
    }
  });

  it('keeps the English reason accepted after correcting Welsh on Next and reopening the shared review form', () => {
    const { writer, target } = setupStatusReasonWriter('en');
    const multipage = new MultipageComponentStateService();
    multipage.addTojourneyCollection(writer);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const openUpdate = (language: 'en' | 'cy') => {
      const update = new UpdateFlagComponent(
        { language } as ConstructorParameters<typeof UpdateFlagComponent>[0], multipage
      );
      update.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
      update.formGroup = writer.caseFlagParentFormGroup;
      update.ngOnInit();
      return update;
    };
    try {
      const initial = openUpdate('en');
      initial.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('First ordinary draft');
      initial.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
      initial.ngOnDestroy();

      const translation = new UpdateFlagAddTranslationFormComponent(multipage);
      translation.formGroup = writer.caseFlagParentFormGroup;
      translation.ngOnInit();
      translation.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.setValue('English reason accepted at review');
      translation.ngOnDestroy();

      const welshUpdate = openUpdate('cy');
      const oversizedWelshReason = 'c'.repeat(201);
      welshUpdate.statusReasonControl()?.setValue(oversizedWelshReason);
      welshUpdate.ngOnDestroy();

      const beforeReview = openUpdate('en');
      beforeReview.next();
      expect(beforeReview.errorMessages).toEqual([{
        title: '',
        description: UpdateFlagErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      }]);
      expect(beforeReview.statusReasonLanguage).toBe('cy');
      expect(beforeReview.statusReasonControl()?.value).toBe(oversizedWelshReason);

      beforeReview.statusReasonControl()?.setValue('Rheswm wedi’i gywiro');
      beforeReview.next();
      expect(beforeReview.errorMessages).toEqual([]);
      expect(beforeReview.statusReasonLanguage).toBe('en');
      writer.updateFlagInCollection();
      expect(target.value.flagUpdateComment).toBe('English reason accepted at review');
      beforeReview.ngOnDestroy();

      const revisited = openUpdate('cy');
      revisited.next();
      expect(revisited.errorMessages).toEqual([]);
      writer.updateFlagInCollection();
      expect(target.value.flagUpdateComment).toBe('English reason accepted at review');
      expect(target.value.flagUpdateComment_cy).toBe('Rheswm wedi’i gywiro');
      revisited.ngOnDestroy();
    } finally {
      scroll.mockRestore();
    }
  });

  it('restores saved status reasons on selecting another collection and keeps drafts only for the same flag', () => {
    const { writer, target } = setupStatusReasonWriter('en');
    const formGroup = writer.caseFlagParentFormGroup;
    formGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON, new FormControl('English draft'));
    formGroup.addControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, new FormControl('Welsh draft'));
    target.value.flagUpdateComment = 'Unsaved English';
    target.value.flagUpdateComment_cy = 'Unsaved Welsh';
    writer.flagsData[0].flags.details = [target.value];
    writer.selectedFlag.originalStatus = CaseFlagStatus.ACTIVE;
    target.value.status = CaseFlagStatus.INACTIVE;
    const otherSaved: FlagDetail = {
      ...target.value, status: CaseFlagStatus.REQUESTED, flagUpdateComment: 'Other English reason', flagUpdateComment_cy: null
    };
    const otherRaw = { id: otherSaved.id, value: { ...otherSaved, status: CaseFlagStatus.NOT_APPROVED } };
    const otherField = caseField('otherFlags', { details: [otherRaw] });
    otherField.formatted_value = { details: [{ id: otherSaved.id, value: otherSaved }] };
    const otherDraft = { ...otherSaved, flagUpdateComment_cy: 'Other unsaved draft' };
    writer.flagsData.push({ flags: { details: [otherDraft] }, caseField: otherField, pathToFlagsFormGroup: 'otherFlags' });
    const component = new ManageCaseFlagsComponent(new MultipageComponentStateService(), null);
    component.formGroup = formGroup;
    component.flagsData = writer.flagsData;
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    try {
      component.ngOnInit();
      const [originalFlag, otherFlag] = component.flagsDisplayData;
      expect(originalFlag.originalStatus).toBe(CaseFlagStatus.ACTIVE);
      expect(otherFlag.originalStatus).toBe(CaseFlagStatus.REQUESTED);
      expect(originalFlag.flagDetailDisplay.flagDetail.flagUpdateComment_cy).toBe('Rheswm gwreiddiol');
      expect(otherFlag.flagDetailDisplay.flagDetail.flagUpdateComment_cy).toBeNull();
      expect(component.isSelected(originalFlag)).toBe(true);
      expect(component.isSelected(otherFlag)).toBe(false);

      component.onFlagSelectionChange(otherFlag);
      expect(component.isSelected(originalFlag)).toBe(false);
      expect(component.isSelected(otherFlag)).toBe(true);
      expect(target.value.status).toBe(CaseFlagStatus.ACTIVE);
      expect(otherRaw.value.status).toBe(CaseFlagStatus.REQUESTED);
      expect(originalFlag.caseField.formatted_value.details[0].value.status).toBe(CaseFlagStatus.ACTIVE);
      expect(otherSaved.status).toBe(CaseFlagStatus.REQUESTED);
      component.next();
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)).toBeNull();
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)).toBeNull();

      component.onFlagSelectionChange(originalFlag);
      component.next();
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('English draft');
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value).toBe('Welsh draft');
      formGroup.addControl(CaseFlagFormFields.STATUS, new FormControl('INACTIVE'));

      writer.updateFlagInCollection();
      expect(target.value.status).toBe(CaseFlagStatus.INACTIVE);
      expect(otherRaw.value.status).toBe(CaseFlagStatus.REQUESTED);
      expect(originalFlag.caseField.formatted_value.details[0].value.status).toBe(CaseFlagStatus.ACTIVE);
      expect(otherSaved.status).toBe(CaseFlagStatus.REQUESTED);
    } finally {
      scroll.mockRestore();
      component.ngOnDestroy();
    }
  });

  it('replaces a draft flag when changing nested locations and initializes empty details', () => {
    const existing = { id: 'persisted-1', value: { name: 'Existing flag', status: 'Active' } };
    const first = { flags: { details: [existing, { value: { name: 'Draft flag', status: 'Active' } }] } };
    const second: { flags: { details: unknown }; name: string } = { flags: { details: null }, name: 'Second party' };
    const firstLocation = { flags: {}, pathToFlagsFormGroup: 'firstParty.flags', caseField: caseField('firstParty', first) };
    const secondLocation = { flags: {}, pathToFlagsFormGroup: 'secondParty.flags', caseField: caseField('secondParty', second) };
    const { writer } = setupWriter();
    writer.flagsData = [firstLocation, secondLocation];
    writer.caseFlagParentFormGroup = new FormGroup({
      [CaseFlagFormFields.FLAG_TYPE]: new FormControl({ flagCode: 'OT0001', name: 'Other' }),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('Additional support'),
      selectedLocation: new FormControl(secondLocation)
    });

    writer.addFlagToCollection();

    expect(first.flags.details).toEqual([existing]);
    expect(second).toEqual({
      name: 'Second party',
      flags: { details: [{ value: expect.objectContaining({
        flagCode: 'OT0001', otherDescription: 'Additional support', status: CaseFlagStatus.ACTIVE
      }) }] }
    });
  });

  it('blocks review when an internal-only flag has no matching collection', () => {
    const external: FlagsWithFormGroupPath = {
      flags: { groupId: 'party-1', visibility: 'External' },
      pathToFlagsFormGroup: 'externalFlags',
      caseField: caseField('externalFlags', { details: [] })
    };
    const { writer, editData } = setupWriter();
    const submit = vi.spyOn(editData, 'setTriggerSubmitEvent');
    writer.fieldState = CaseFlagFieldState.FLAG_COMMENTS;
    writer.flagsData = [external];
    writer.caseFlagParentFormGroup = new FormGroup({
      [CaseFlagFormFields.FLAG_TYPE]: new FormControl({ flagCode: 'INT001', externallyAvailable: false }),
      selectedLocation: new FormControl(external)
    });
    writer.formGroup = new FormGroup({});

    writer.onCaseFlagStateEmitted({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS, errorMessages: []
    });

    expect(writer.caseFlagParentFormGroup.errors).toEqual({ noInternalCollection: true });
    expect(writer.errorMessages).toEqual([{ title: '', description: CaseFlagErrorMessage.NO_INTERNAL_FLAGS_COLLECTION }]);
    expect(writer.selectedFlagsLocation).toBe(external);
    expect(external.caseField.value).toEqual({ details: [] });
    expect(submit).not.toHaveBeenCalled();
  });

  it('updates Welsh comments in the chosen nested flag and restores a previous draft edit', () => {
    const savedOther: FlagDetail = {
      id: 'target', name: 'Other', flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE,
      flagComment: 'Saved English comment', flagComment_cy: 'Sylw gwreiddiol',
      otherDescription: 'Saved English description', otherDescription_cy: 'Disgrifiad gwreiddiol',
      hearingRelevant: false, dateTimeCreated: '2026-01-01T00:00:00.000Z', path: []
    };
    const savedSibling: FlagDetail = {
      ...savedOther, id: 'sibling', flagComment: 'Saved sibling comment', dateTimeModified: '2026-01-02T00:00:00.000Z'
    };
    const target = { id: 'target', value: { ...savedOther } };
    const sibling = { id: 'sibling', value: { ...savedSibling, flagComment: 'Prior draft comment' } };
    const field = caseField('party', { name: 'Party', flags: { details: [target, sibling] } });
    field.formatted_value = {
      flags: { details: [{ id: 'target', value: savedOther }, { id: 'sibling', value: savedSibling }] }
    };
    const { writer } = setupWriter('cy');
    writer.flagsData = [{ flags: {}, caseField: field, pathToFlagsFormGroup: 'party.flags' }];
    writer.selectedFlag = {
      flagDetailDisplay: { partyName: 'Party', flagDetail: savedOther, flagsCaseFieldId: 'party', visibility: 'Internal' },
      pathToFlagsFormGroup: 'party.flags', caseField: field
    };
    writer.caseFlagParentFormGroup = new FormGroup({
      [CaseFlagFormFields.COMMENTS]: new FormControl('Sylw newydd'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Support ended'),
      [CaseFlagFormFields.STATUS]: new FormControl('INACTIVE')
    });

    writer.updateFlagInCollection();

    expect(target.value).toMatchObject({
      status: CaseFlagStatus.INACTIVE, flagComment: 'Saved English comment', flagComment_cy: 'Sylw newydd',
      flagUpdateComment: 'Support ended', otherDescription: 'Saved English description', otherDescription_cy: 'Disgrifiad gwreiddiol'
    });
    expect(sibling.value).toMatchObject({
      id: 'sibling', status: CaseFlagStatus.ACTIVE, flagComment: 'Saved sibling comment',
      dateTimeModified: '2026-01-02T00:00:00.000Z'
    });
    expect(writer.selectedFlag.originalStatus).toBe(CaseFlagStatus.ACTIVE);
    expect(field.value.name).toBe('Party');
  });
});

describe('Case flag type selection contracts', () => {
  it('distinguishes a missing external support type from a missing child option', () => {
    const leaf = flagType('Hearing support', 'LEAF001', ['Root', 'Adjustments']);
    const parent = flagType('Adjustments', 'PARENT001', ['Root'], [leaf]);
    const component = selectType(flagType('Root', 'ROOT', [], [parent]), null, true);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    try {
      component.next();
      expect(emit).toHaveBeenLastCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE,
        isParentFlagType: null,
        errorMessages: [{ title: '', description: SelectFlagTypeErrorMessage.FLAG_TYPE_NOT_SELECTED_EXTERNAL, fieldId: 'conditional-radios-list' }]
      });

      component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue(parent);
      component.next();
      expect(component.flagTypes).toEqual([leaf]);

      component.next();
      expect(emit).toHaveBeenLastCalledWith({
        currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE,
        isParentFlagType: null,
        errorMessages: [{ title: '', description: SelectFlagTypeErrorMessage.FLAG_TYPE_OPTION_NOT_SELECTED, fieldId: 'conditional-radios-list' }]
      });
    } finally {
      component.ngOnDestroy();
    }
  });

  it('restores a saved child after navigating back to the parent flag type', () => {
    const leaf = flagType('Hearing support', 'LEAF001', ['Root', 'Adjustments']);
    const parent = flagType('Adjustments', 'PARENT001', ['Root'], [leaf]);
    const component = selectType(flagType('Root', 'ROOT', [], [parent]), { ...leaf }, false);
    try {
      expect(component.selectedFlagType).toBe(parent);
      component.next();
      expect(component.flagTypes).toEqual([leaf]);
      expect(component.selectedFlagType).toBe(leaf);

      component.previous();
      expect(component.flagTypes).toEqual([parent]);
      expect(component.selectedFlagType).toBe(parent);

      component.next();
      expect(component.flagTypes).toEqual([leaf]);
      expect(component.selectedFlagType).toBe(leaf);
      expect(component.errorMessages).toEqual([]);
    } finally {
      component.ngOnDestroy();
    }
  });

  it('restores a nested selection and sibling choices on Previous', () => {
    const firstChild = flagType('Guidance on forms', 'LEAF001', ['Root', 'Adjustments', 'Forms']);
    const secondChild = flagType('Support filling in forms', 'LEAF002', ['Root', 'Adjustments', 'Forms']);
    const selectedNested = flagType('Forms', 'FORMS001', ['Root', 'Adjustments'], [firstChild, secondChild]);
    const alternateNested = flagType('Communication support', 'COMM001', ['Root', 'Adjustments']);
    const parent = flagType('Adjustments', 'PARENT001', ['Root'], [selectedNested, alternateNested]);
    const root = flagType('Root', 'ROOT', [], [parent]);
    const component = selectType(root, selectedNested, false);
    component.cachedFlagType = selectedNested;
    component.subJourneyIndex = 3;

    try {
      component.previous();

      expect(component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.value).toBe(selectedNested);
      expect(component.flagTypes).toEqual([selectedNested, alternateNested]);
      expect(component.subJourneyIndex).toBe(2);
    } finally {
      component.ngOnDestroy();
    }
  });

  it('delegates valid and invalid Next and returns to the parent page only at the root selection boundary', () => {
    const leaf = flagType('Hearing support', 'LEAF001', ['Root', 'Adjustments', 'Forms']);
    const grandparent = flagType('Forms', 'FORMS001', ['Root', 'Adjustments'], [leaf]);
    const parent = flagType('Adjustments', 'PARENT001', ['Root'], [grandparent]);
    const root = flagType('Root', 'ROOT', [], [parent]);
    const component = selectType(root, null, false);
    const continueJourney = vi.fn();
    component.journeyStartPageNumber = 0;
    component.journeyEndPageNumber = 1;
    component.journeyPageNumber = 0;
    component.childJourney = { next: continueJourney } as never;

    try {
      component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue(parent);
      component.next();
      expect(component.flagTypes).toEqual([grandparent]);
      expect(component.subJourneyIndex).toBe(1);
      expect(continueJourney).toHaveBeenCalledOnce();

      const invalid = selectType(root, null, false);
      const invalidContinue = vi.fn();
      invalid.journeyStartPageNumber = 0;
      invalid.journeyEndPageNumber = 1;
      invalid.journeyPageNumber = 0;
      invalid.childJourney = { next: invalidContinue } as never;
      try {
        invalid.next();
        expect(invalid.errorMessages).toHaveLength(1);
        expect(invalidContinue).not.toHaveBeenCalled();
      } finally {
        invalid.ngOnDestroy();
      }

      component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue(grandparent);
      component.next();
      expect(component.subJourneyIndex).toBe(2);
      component.journeyPageNumber = 2;
      component.previous();
      expect(component.subJourneyIndex).toBe(1);
      expect(component.journeyPageNumber).toBe(2);

      component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue(parent);
      component.previous();
      expect(component.subJourneyIndex).toBe(0);
      expect(component.journeyPageNumber).toBe(1);
    } finally {
      component.ngOnDestroy();
    }
  });
});

describe('Case flag location and reference-data contracts', () => {
  function location(path: string, partyName: string | null, groupId?: string, roleOnCase?: string): FlagsWithFormGroupPath {
    return {
      flags: { partyName, groupId, roleOnCase, flagsCaseFieldId: path === 'caseFlags' ? 'caseFlags' : undefined } as never,
      pathToFlagsFormGroup: path,
      caseField: caseField(path, null)
    };
  }

  it('excludes unnamed non-case collections and keeps one option per party group', () => {
    const firstParty = location('first.flags', 'Applicant', 'party-1');
    const duplicateParty = location('duplicate.flags', 'Applicant alias', 'party-1');
    const secondParty = location('second.flags', 'Respondent', 'party-2', 'Defendant');
    const unnamed = location('unnamed.flags', null);
    const caseLevel = location('caseFlags', null);
    const component = selectLocation([firstParty, duplicateParty, secondParty, unnamed, caseLevel]);

    component.ngOnInit();

    expect(component.filteredFlagsData).toEqual([firstParty, secondParty, caseLevel]);
    expect(component.formGroup.get('selectedLocation')).not.toBeNull();
  });

  it('reports a configuration error and emits the blocked parent state when no flag locations are available', () => {
    const component = selectLocation([]);
    const emitted: unknown[] = [];
    component.caseFlagStateEmitter.subscribe(state => emitted.push(state));

    component.ngOnInit();

    expect(component.caseFlagsConfigError).toBe(true);
    expect(component.errorMessages).toEqual([{
      title: '', description: SelectFlagLocationErrorMessage.FLAGS_NOT_CONFIGURED, fieldId: 'conditional-radios-list'
    }]);
    expect(emitted).toEqual([{
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE, errorMessages: component.errorMessages
    }]);
  });

  it('emits the selected location and clears dependent draft controls when the location changes', () => {
    const saved = location('saved.flags', 'Applicant');
    const selected = location('selected.flags', 'Respondent');
    const component = selectLocation([saved, selected], { ...saved });
    component.formGroup.addControl(CaseFlagFormFields.FLAG_TYPE, new FormControl('old-type'));
    component.formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION, new FormControl('old draft'));
    const emitted: unknown[] = [];

    component.ngOnInit();
    component.caseFlagStateEmitter.subscribe(state => emitted.push(state));
    component.formGroup.get('selectedLocation')?.setValue(selected);
    component.onNext();

    expect(component.formGroup.get('selectedLocation')?.value).toBe(selected);
    expect(component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)).toBeNull();
    expect(component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)).toBeNull();
    expect(component.errorMessages).toEqual([]);
    expect(emitted).toEqual([{
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_LOCATION, errorMessages: []
    }]);
  });

  it('emits a selection error when Next is pressed without a location', () => {
    const component = selectLocation([location('party.flags', 'Applicant')]);
    component.ngOnInit();
    const emitted: unknown[] = [];
    component.caseFlagStateEmitter.subscribe(state => emitted.push(state));

    component.onNext();

    expect(component.flagLocationNotSelectedErrorMessage).toBe(SelectFlagLocationErrorMessage.FLAG_LOCATION_NOT_SELECTED);
    expect(component.errorMessages).toEqual([{
      title: '', description: SelectFlagLocationErrorMessage.FLAG_LOCATION_NOT_SELECTED, fieldId: 'conditional-radios-list'
    }]);
    expect(emitted).toEqual([{
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_LOCATION, errorMessages: component.errorMessages
    }]);
  });

  it('uses internal and external-user titles and advances only after a location is selected', () => {
    const selected = location('party.flags', 'Applicant');
    const internalComponent = selectLocation([selected]);
    internalComponent.ngOnInit();
    expect(internalComponent.flagLocationTitle).toBe(CaseFlagWizardStepTitle.SELECT_FLAG_LOCATION);

    const component = selectLocation([selected]);
    const continueJourney = vi.fn();
    component.isDisplayContextParameterExternal = true;
    component.journeyPageNumber = 0;
    component.journeyEndPageNumber = 1;
    component.childJourney = { next: continueJourney } as never;
    component.ngOnInit();

    expect(component.flagLocationTitle).toBe(CaseFlagWizardStepTitle.SELECT_FLAG_LOCATION_EXTERNAL);
    component.next();
    expect(continueJourney).not.toHaveBeenCalled();

    component.formGroup.get('selectedLocation')?.setValue(selected);
    component.next();
    expect(continueJourney).toHaveBeenCalledOnce();
  });

  it('uses an explicit HMCTS service ID for party flags and skips the service lookup', () => {
    const root = flagType('Root', 'ROOT', [], [flagType('Party flag', 'PARTY001', ['Root'])]);
    const getCaseFlagsRefdata = vi.fn(() => of([root]));
    const getHmctsServiceDetailsByCaseType = vi.fn(() => of([{ service_code: 'case-service' }]));
    const { component, refdata } = selectTypeWithRefdata(root, {
      hmctsServiceId: 'explicit-service', getCaseFlagsRefdata, getHmctsServiceDetailsByCaseType
    });

    expect(refdata.getCaseFlagsRefdata).toHaveBeenCalledWith('explicit-service', RefdataCaseFlagType.PARTY, true, false);
    expect(refdata.getHmctsServiceDetailsByCaseType).not.toHaveBeenCalled();
    expect(component.flagTypes).toEqual(root.childFlags);
    component.ngOnDestroy();
  });

  it('falls back from case-type lookup failure to the jurisdiction service code', () => {
    const root = flagType('Root', 'ROOT', [], [flagType('Party flag', 'PARTY001', ['Root'])]);
    const getCaseFlagsRefdata = vi.fn(() => of([root]));
    const getHmctsServiceDetailsByCaseType = vi.fn(() => throwError(() => new Error('unknown case type')));
    const getHmctsServiceDetailsByServiceName = vi.fn(() => of([{ service_code: 'jurisdiction-service' }]));
    const { component, refdata } = selectTypeWithRefdata(root, {
      caseTypeId: 'example-case', jurisdiction: 'Example jurisdiction', getCaseFlagsRefdata,
      getHmctsServiceDetailsByCaseType, getHmctsServiceDetailsByServiceName
    });

    expect(refdata.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('example-case');
    expect(refdata.getHmctsServiceDetailsByServiceName).toHaveBeenCalledWith('Example jurisdiction');
    expect(refdata.getCaseFlagsRefdata).toHaveBeenCalledWith('jurisdiction-service', RefdataCaseFlagType.PARTY, true, false);
    expect(component.flagTypes).toEqual(root.childFlags);
    component.ngOnDestroy();
  });

  it('requests case-level flag types for the selected case collection', () => {
    const root = flagType('Root', 'ROOT', [], [flagType('Case flag', 'CASE001', ['Root'])]);
    const getCaseFlagsRefdata = vi.fn(() => of([root]));
    const selectedFlagsLocation = location('caseFlags', null);
    const { component, refdata } = selectTypeWithRefdata(root, { getCaseFlagsRefdata, selectedFlagsLocation });

    expect(refdata.getCaseFlagsRefdata).toHaveBeenCalledWith('service-from-case-type', RefdataCaseFlagType.CASE, true, false);
    expect(component.isCaseLevelFlag).toBe(true);
    expect(component.flagTypes).toEqual(root.childFlags);
    component.ngOnDestroy();
  });

  it('emits the reference-data error and blocks type selection when flag types cannot be loaded', () => {
    const getCaseFlagsRefdata = vi.fn(() => throwError(() => new Error('Reference data unavailable')));
    const emitted: unknown[] = [];
    const { component } = selectTypeWithRefdata(flagType('Root', 'ROOT', []), {
      hmctsServiceId: 'service-1', getCaseFlagsRefdata
    }, instance => instance.caseFlagStateEmitter.subscribe(state => emitted.push(state)));

    expect(component.refdataError).toBe(true);
    expect(component.flagTypes).toEqual([]);
    expect(component.errorMessages).toEqual([{
      title: '', description: 'Reference data unavailable', fieldId: 'conditional-radios-list'
    }]);
    expect(emitted).toEqual([{
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE, errorMessages: component.errorMessages
    }]);
    component.ngOnDestroy();
  });

  it('releases lookup and form-change subscriptions when the type component is destroyed', () => {
    const root = flagType('Root', 'ROOT', [], [flagType('Other', 'OT0001', ['Root'])]);
    let lookupDisposed = false;
    const getCaseFlagsRefdata = vi.fn(() => new Observable<FlagType[]>(subscriber => {
      subscriber.next([root]);
      return () => { lookupDisposed = true; };
    }));
    const { component } = selectTypeWithRefdata(root, { hmctsServiceId: 'service-1', getCaseFlagsRefdata });
    component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.setValue('draft description');
    component.formGroup.addControl('languageSearchTerm', new FormControl('french'));
    component.formGroup.addControl('manualLanguageEntry', new FormControl('manual French'));

    component.ngOnDestroy();
    component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue(root.childFlags[0]);

    expect(lookupDisposed).toBe(true);
    expect(component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.value).toBe('draft description');
    expect(component.formGroup.get('languageSearchTerm')?.value).toBe('french');
    expect(component.formGroup.get('manualLanguageEntry')?.value).toBe('manual French');
  });
});
