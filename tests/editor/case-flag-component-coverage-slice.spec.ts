import { FormControl, FormGroup } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { SelectFlagTypeComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component';
import type { FlagDetail, FlagsWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import {
  CaseFlagErrorMessage, CaseFlagFieldState, CaseFlagFormFields, CaseFlagStatus, SelectFlagTypeErrorMessage
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import type { FlagType } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-flag';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

export const registered = true;

function setupWriter(language: 'en' | 'cy' = 'en') {
  const editData = new CaseEditDataService();
  const flagState = new CaseFlagStateService();
  const writer = new WriteCaseFlagFieldComponent(
    null, editData, flagState, { language } as ConstructorParameters<typeof WriteCaseFlagFieldComponent>[3],
    null, null, new MultipageComponentStateService()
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
    { getCaseFlagsRefdata } as unknown as ConstructorParameters<typeof SelectFlagTypeComponent>[0], new MultipageComponentStateService()
  );
  component.hmctsServiceId = 'service-1';
  component.isDisplayContextParameterExternal = external;
  component.formGroup = new FormGroup({ [CaseFlagFormFields.FLAG_TYPE]: new FormControl(savedSelection) });
  vi.spyOn(component, 'addState').mockImplementation(() => undefined);
  component.ngOnInit();
  return component;
}

describe('Case flag writer collection contracts', () => {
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
});
