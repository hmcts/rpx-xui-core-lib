import { describe, expect, it, vi } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { CaseEditSubmitComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-submit/case-edit-submit.component';
import { SelectFlagTypeComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component';
import { CaseFlagDisplayContextParameter, CaseFlagStatus, CaseEventTrigger, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagFormFields, CaseFlagWizardStepTitle, SelectFlagErrorMessage, SelectFlagTypeErrorMessage } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { CaseFlagFieldState } from '../../projects/core-lib/case/flags-read/lib/case-flag/enums/write-case-flag-field.enum';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { FormValueService } from '../../projects/core-lib/case/editor-source/lib/shared/services/form/form-value.service';
import { FieldTypeSanitiser } from '../../projects/core-lib/case/editor-source/lib/shared/services/form/field-type-sanitiser';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';
import { ManageCaseFlagsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/manage-case-flags/manage-case-flags.component';
import { SearchLanguageInterpreterControlNames } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/search-language-interpreter/search-language-interpreter-control-names.enum';

export const registered = true;

describe('Case flag writer migration contract', () => {
  it('routes internal and external flag journeys to review only at their documented terminal steps', () => {
    const form = new FormGroup({
      [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(false)
    });
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseFlagParentFormGroup: form,
      isDisplayContextParameterExternal: true,
      isDisplayContextParameter2Point1Enabled: true
    }) as WriteCaseFlagFieldComponent;

    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS } as never)).toBe(false);

    component.isDisplayContextParameterExternal = false;
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS } as never)).toBe(true);
    component.isDisplayContextParameter2Point1Enabled = false;
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE } as never)).toBe(true);
    form.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE } as never)).toBe(false);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE_WELSH_TRANSLATION } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE } as never)).toBe(false);
  });

  it('keeps the selected collection unless an internal user must route by visibility', () => {
    const internal = { pathToFlagsFormGroup: 'internal', flags: { groupId: 'shared', visibility: 'internal' } };
    const external = { pathToFlagsFormGroup: 'external', flags: { groupId: 'shared', visibility: 'external' } };
    const form = new FormGroup({});
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [internal, external], errorMessages: [], caseFlagParentFormGroup: form,
      otherFlagTypeCode: 'OT0001'
    }) as WriteCaseFlagFieldComponent;

    expect(component.determineLocationForFlag(false, internal as never, {})).toBe(internal);
    expect(component.determineLocationForFlag(true, internal as never, {
      flagType: { flagCode: 'OT0001' }, flagIsVisibleInternallyOnly: false
    })).toBe(external);
    expect(component.determineLocationForFlag(true, external as never, {
      flagType: { flagCode: 'STANDARD', externallyAvailable: true }
    })).toBe(external);
    expect(component.determineLocationForFlag(true, external as never, {
      flagType: { flagCode: 'STANDARD', externallyAvailable: false }
    })).toBe(internal);
  });

  it('emits the flag-type validation contract when no flag type is selected', () => {
    const component = Object.create(SelectFlagTypeComponent.prototype) as SelectFlagTypeComponent;
    const formGroup = new FormGroup({ flagType: new FormControl(null), otherFlagDescription: new FormControl('') });
    const stateEmit = vi.fn();
    Object.assign(component, {
      formGroup, cachedPath: [], subJourneyIndex: 0,
      caseFlagStateEmitter: { emit: stateEmit }, flagCommentsOptionalEmitter: { emit: vi.fn() },
      flagTypeSubJourneyEmitter: { emit: vi.fn() }, addState: vi.fn(), isDisplayContextParameterExternal: false,
      otherFlagTypeCode: 'OT0001', maxCharactersForOtherFlagType: 80
    });

    component.onNext();

    expect(component.flagTypeNotSelectedErrorMessage).toBeTruthy();
    expect(component.errorMessages).toHaveLength(1);
    expect(stateEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE, isParentFlagType: null
    }));
  });

  it('requires a description for Other and rejects descriptions longer than the public limit', () => {
    const component = Object.create(SelectFlagTypeComponent.prototype) as SelectFlagTypeComponent;
    Object.assign(component, {
      formGroup: new FormGroup({
        flagType: new FormControl({ flagCode: 'OT0001', isParent: false }),
        [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('')
      }),
      cachedPath: [], subJourneyIndex: 0, caseFlagStateEmitter: { emit: vi.fn() },
      flagCommentsOptionalEmitter: { emit: vi.fn() }, flagTypeSubJourneyEmitter: { emit: vi.fn() }, addState: vi.fn(),
      isDisplayContextParameterExternal: false, otherFlagTypeCode: 'OT0001', maxCharactersForOtherFlagType: 80
    });

    component.onNext();
    expect(component.flagTypeErrorMessage).toBeTruthy();
    expect(component.errorMessages[0].fieldId).toBe('other-flag-type-description');

    component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.setValue('x'.repeat(81));
    component.onNext();
    expect(component.errorMessages.map((error) => error.description)).toContain(SelectFlagTypeErrorMessage.FLAG_TYPE_LIMIT_EXCEEDED);
  });

  it('loads children for a selected parent and emits its current subjourney state', () => {
    const child = { name: 'Child', flagCode: 'CHILD', isParent: false };
    const parent = { name: 'Parent', flagCode: 'PARENT', isParent: true, childFlags: [child] };
    const component = Object.create(SelectFlagTypeComponent.prototype) as SelectFlagTypeComponent;
    const stateEmit = vi.fn();
    const subjourneyEmit = vi.fn();
    Object.assign(component, {
      formGroup: new FormGroup({ flagType: new FormControl(parent), otherFlagDescription: new FormControl('') }),
      cachedPath: [], subJourneyIndex: 0, flagTypes: [parent], caseFlagStateEmitter: { emit: stateEmit },
      flagCommentsOptionalEmitter: { emit: vi.fn() }, flagTypeSubJourneyEmitter: { emit: subjourneyEmit }, addState: vi.fn(),
      otherFlagTypeCode: 'OT0001', maxCharactersForOtherFlagType: 80
    });

    component.onNext();

    expect(component.flagTypes).toEqual([child]);
    expect(component.subJourneyIndex).toBe(1);
    expect(component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.value).toBeNull();
    expect(stateEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ isParentFlagType: true }));
    expect(subjourneyEmit).toHaveBeenCalledWith(1);
  });

  it('filters Other from external flag types and restores the root path on Previous', () => {
    const regular = { name: 'Regular', name_cy: 'Arferol', flagCode: 'REGULAR', isParent: false };
    const other = { name: 'Other', name_cy: 'Arall', flagCode: 'OT0001', isParent: false };
    const root = { childFlags: [regular, other] };
    const component = Object.create(SelectFlagTypeComponent.prototype) as SelectFlagTypeComponent;
    const emit = vi.fn();
    Object.assign(component, {
      formGroup: new FormGroup({ flagType: new FormControl(null), otherFlagDescription: new FormControl('') }),
      multipageComponentStateService: { getJourneyCollection: () => [{ journeyPreviousPageNumber: 0, journeyPageNumber: 0 }] },
      isDisplayContextParameterExternal: true, subJourneyIndex: 0, addState: vi.fn(),
      otherFlagTypeCode: 'OT0001', maxCharactersForOtherFlagType: 80,
      flagTypeSubJourneyEmitter: { emit }
    });

    component.processFlagTypes([root] as never);
    expect(component.flagTypes).toEqual([regular]);

    component.cachedRDFlagTypes = [root] as never;
    component.cachedFlagType = { Path: ['Parent'] } as never;
    component.subJourneyIndex = 1;
    component.onPrevious();

    expect(component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.value).toBe(component.cachedFlagType);
    expect(component.flagTypes).toEqual([regular]);
    expect(component.subJourneyIndex).toBe(0);
    expect(emit).toHaveBeenCalledWith(0);
  });

  it('initializes flag lookup, clears dependent controls and releases lookup subscriptions', () => {
    const results = new Subject<never[]>();
    const getCaseFlagsRefdata = vi.fn(() => results);
    const emitSubjourney = vi.fn();
    const component = new SelectFlagTypeComponent(
      { getCaseFlagsRefdata } as never,
      {
        addTojourneyCollection: vi.fn(),
        getJourneyCollection: () => [{ journeyPreviousPageNumber: 0, journeyPageNumber: 0 }]
      } as never
    );
    component.formGroup = new FormGroup({
      [SearchLanguageInterpreterControlNames.LANGUAGE_SEARCH_TERM]: new FormControl('old search'),
      [SearchLanguageInterpreterControlNames.MANUAL_LANGUAGE_ENTRY]: new FormControl('old manual entry')
    });
    component.selectedFlagsLocation = { flags: { flagsCaseFieldId: 'caseFlags' } } as never;
    component.hmctsServiceId = 'service-1';
    component.isDisplayContextParameterExternal = true;
    component.flagTypeSubJourneyEmitter = { emit: emitSubjourney } as never;
    component.flagCommentsOptionalEmitter = { emit: vi.fn() } as never;
    component.caseFlagStateEmitter = { emit: vi.fn() } as never;
    component.ngOnInit();

    expect(getCaseFlagsRefdata).toHaveBeenCalledWith('service-1', expect.anything(), true, true);
    results.next([{ childFlags: [{ flagCode: 'VISIBLE', name: 'Visible' }, { flagCode: 'OT0001', name: 'Other' }] }] as never);
    expect(component.isCaseLevelFlag).toBe(true);
    expect(component.flagTypes.map(flag => flag.flagCode)).toEqual(['VISIBLE']);

    component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.setValue('old description');
    component.formGroup.get(SearchLanguageInterpreterControlNames.LANGUAGE_SEARCH_TERM)?.setValue('old search');
    component.formGroup.get(SearchLanguageInterpreterControlNames.MANUAL_LANGUAGE_ENTRY)?.setValue('old manual');
    component.cachedPath = [{ flagCode: 'STALE' } as never];
    expect(component.cachedPath).toHaveLength(1);
    component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue({ flagCode: 'VISIBLE' });
    expect(component.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.value).toBe('');
    expect(component.formGroup.get(SearchLanguageInterpreterControlNames.LANGUAGE_SEARCH_TERM)?.value).toBe('');
    expect(component.formGroup.get(SearchLanguageInterpreterControlNames.MANUAL_LANGUAGE_ENTRY)?.value).toBe('');
    expect(component.cachedPath).toEqual([]);
    expect(emitSubjourney).toHaveBeenCalled();

    component.ngOnDestroy();
    expect(results.observed).toBe(false);
  });

  it('falls back to service-name lookup and reports a failed flag reference-data request', () => {
    const emitState = vi.fn();
    const getHmctsServiceDetailsByCaseType = vi.fn(() => throwError(() => new Error('case type lookup failed')));
    const getHmctsServiceDetailsByServiceName = vi.fn(() => of([{ service_code: 'resolved-service' }]));
    const getCaseFlagsRefdata = vi.fn(() => throwError(() => new Error('reference data unavailable')));
    const component = new SelectFlagTypeComponent(
      { getHmctsServiceDetailsByCaseType, getHmctsServiceDetailsByServiceName, getCaseFlagsRefdata } as never,
      {
        addTojourneyCollection: vi.fn(),
        getJourneyCollection: () => [{ journeyPreviousPageNumber: 0, journeyPageNumber: 0 }]
      } as never
    );
    component.formGroup = new FormGroup({});
    component.caseTypeId = 'benefit';
    component.jurisdiction = 'SSCS';
    component.flagTypeSubJourneyEmitter = { emit: vi.fn() } as never;
    component.caseFlagStateEmitter = { emit: emitState } as never;

    component.ngOnInit();

    expect(getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('benefit');
    expect(getHmctsServiceDetailsByServiceName).toHaveBeenCalledWith('SSCS');
    expect(getCaseFlagsRefdata).toHaveBeenCalledWith('resolved-service', expect.anything(), true, false);
    expect(component.refdataError).toBe(true);
    expect(component.errorMessages[0].description).toBe('reference data unavailable');
    expect(emitState).toHaveBeenCalledWith(expect.objectContaining({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_TYPE }));
    component.ngOnDestroy();
  });

  it('restores a nested selected flag path when returning to the earlier wizard page', () => {
    const selected = { flagCode: 'CHILD', name: 'Child', Path: ['Root', 'Parent'] };
    const parent = { flagCode: 'PARENT', name: 'Parent', childFlags: [selected] };
    const root = { childFlags: [parent] };
    const component = Object.assign(Object.create(SelectFlagTypeComponent.prototype), {
      formGroup: new FormGroup({ [CaseFlagFormFields.FLAG_TYPE]: new FormControl(selected) }),
      multipageComponentStateService: { getJourneyCollection: () => [{ journeyPreviousPageNumber: 2, journeyPageNumber: 1 }] },
      isDisplayContextParameterExternal: false,
      flagTypeSubJourneyEmitter: { emit: vi.fn() },
      addState: vi.fn(),
      subJourneyIndex: 0
    }) as SelectFlagTypeComponent;

    component.processFlagTypes([root] as never);

    expect(component.flagTypes).toEqual([selected]);
    expect(component.cachedFlagType).toBe(parent);
    expect(component.subJourneyIndex).toBe(1);
    expect(component.formGroup.get(CaseFlagFormFields.FLAG_TYPE)?.value).toBe(selected);
  });

  it('restores matching flag statuses in root and nested details', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const root = { id: 'flag-1', status: 'changed' };
    const nested = { id: 'flag-1', value: { status: 'changed' } };
    const other = { id: 'flag-2', status: 'untouched' };
    const selected = { flagDetailDisplay: { flagDetail: { id: 'flag-1' } }, originalStatus: 'Active' } as unknown as Parameters<ManageCaseFlagsComponent['onFlagSelectionChange']>[0];
    Object.assign(component, {
      selectedControlName: 'selectedManageCaseLocation',
      formGroup: new FormGroup({ selectedManageCaseLocation: new FormControl(null) }),
      flagsDisplayData: [selected],
      flagsData: [{ flags: { details: [root, other] }, caseField: { _value: { flags: { details: [nested] } } } }]
    });
    component.onFlagSelectionChange(selected);
    expect(root.status).toBe('Active');
    expect(nested.value.status).toBe('Active');
    expect(other.status).toBe('untouched');
  });

  it('restores status across formatted, collection and direct case-field flag details', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const selected = { flagDetailDisplay: { flagDetail: { id: 'flag-1' } }, originalStatus: 'Active' } as never;
    const makeNested = () => ({ id: 'flag-1', value: { status: 'Changed' } });
    const valueFlags = makeNested();
    const formattedFlags = makeNested();
    const valueCollectionFlags = makeNested();
    const formattedCollectionFlags = makeNested();
    const formattedDetails = makeNested();
    const valueDetails = makeNested();
    const caseField = {
      _value: {
        flags: { details: [valueFlags] },
        details: [valueDetails]
      },
      formatted_value: {
        flags: { details: [formattedFlags] },
        details: [formattedDetails]
      }
    };
    const collectionField = {
      _value: [{ value: { flags: { details: [valueCollectionFlags] } } }, { value: {} }],
      formatted_value: [{ value: { flags: { details: [formattedCollectionFlags] } } }, { value: {} }]
    };
    Object.assign(component, {
      selectedControlName: 'selectedManageCaseLocation',
      formGroup: new FormGroup({ selectedManageCaseLocation: new FormControl(null) }),
      flagsDisplayData: [selected],
      flagsData: [
        { caseField, flags: {} },
        { caseField: collectionField, flags: { details: [{ id: 'flag-1', status: 'Changed' }] } }
      ]
    });

    component.onFlagSelectionChange(selected);

    expect([
      valueFlags.value.status, formattedFlags.value.status, valueCollectionFlags.value.status,
      formattedCollectionFlags.value.status, formattedDetails.value.status, valueDetails.value.status
    ]).toEqual(Array(6).fill('Active'));
    expect((component as unknown as { flagsData: Array<{ flags: { details: Array<{ status: string }> } }> })
      .flagsData[1].flags.details[0].status).toBe('Active');
  });

  it('filters persisted inactive flags and reports when no selectable flags remain', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const formGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(null), comments: new FormControl('cached') });
    const stateEmit = vi.fn();
    Object.assign(component, {
      formGroup, selectedControlName: 'selectedManageCaseLocation',
      excludedFlagStatuses: [CaseFlagStatus.INACTIVE, CaseFlagStatus.NOT_APPROVED],
      displayContextParameter: CaseFlagDisplayContextParameter.UPDATE,
      flagsData: [
        {
          pathToFlagsFormGroup: 'applicantFlags',
          flags: { partyName: 'Applicant', details: [
            { id: 'active', name: 'Applicant active', value: { status: 'Active', flagComment: 'edited' } },
            { id: 'inactive', value: { status: 'Inactive' } }
          ] },
          caseField: { id: 'applicantFlags', formatted_value: { details: [
            { id: 'active', value: { status: 'Active', flagComment: 'saved' } },
            { id: 'inactive', value: { status: 'Inactive' } }
          ] } }
        },
        {
          pathToFlagsFormGroup: 'respondentFlags',
          flags: { partyName: 'Respondent', details: [
            { id: 'respondent-active', name: 'Respondent active', value: { status: 'Requested' } },
            { id: 'not-approved', value: { status: 'Not approved' } }
          ] },
          caseField: { id: 'respondentFlags', formatted_value: { details: [
            { id: 'respondent-active', value: { status: 'Requested' } },
            { id: 'not-approved', value: { status: 'Not approved' } }
          ] } }
        }
      ],
      caseFlagStateEmitter: { emit: stateEmit }
    });

    component.ngOnInit();

    expect(component.flagsDisplayData.map((item) => item.flagDetailDisplay.flagDetail.id)).toEqual(['active', 'respondent-active']);
    expect(component.flagsDisplayData[0].flagDetailDisplay.flagDetail.flagComment).toBe('saved');
    expect(component.flagsDisplayData.map((item) => item.flagDetailDisplay.partyName)).toEqual(['Applicant', 'Respondent']);
    expect(component.flagsDisplayData.map((item) => item.pathToFlagsFormGroup)).toEqual(['applicantFlags', 'respondentFlags']);
    expect(component.flagsDisplayData.map((item) => item.originalStatus)).toEqual(['Active', 'Requested']);
    expect(formGroup.contains('comments')).toBe(false);
    expect(formGroup.contains('selectedManageCaseLocation')).toBe(true);

    Object.assign(component, { flagsData: [], formGroup: new FormGroup({}) });
    component.ngOnInit();
    expect(component.noFlagsError).toBe(true);
    expect(component.flagsDisplayData).toEqual([]);
    expect(component.errorMessages).toEqual([{
      title: '', description: SelectFlagErrorMessage.NO_FLAGS, fieldId: 'conditional-radios-list'
    }]);
    expect(stateEmit).toHaveBeenCalledOnce();
    expect(stateEmit).toHaveBeenCalledWith({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_MANAGE_CASE_FLAGS,
      errorMessages: component.errorMessages
    });
  });

  it('resolves nested persisted flag details and retains a changed selected status', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const detail = {
      id: 'flag-1', status: 'Active', flagComment: 'edited', flagComment_cy: 'edited cy',
      otherDescription: 'edited description', otherDescription_cy: 'edited description cy'
    };
    const original = { id: 'flag-1', value: {
      status: 'Active', flagComment: 'saved', flagComment_cy: 'saved cy',
      otherDescription: 'saved description', otherDescription_cy: 'saved description cy'
    } };
    const caseField = { id: 'Witness1', formatted_value: { partyFlags: { details: [original] } } };
    const flagsInstance = {
      pathToFlagsFormGroup: 'Witness1.partyFlags',
      flags: { partyName: 'Applicant', visibility: 'External', roleOnCase: 'Witness', flagsCaseFieldId: 'Witness1' },
      caseField
    } as unknown as Parameters<ManageCaseFlagsComponent['mapFlagDetailForDisplay']>[1];

    const result = component.mapFlagDetailForDisplay(detail as never, flagsInstance, 'Inactive', 'flag-1');

    expect(result.originalStatus).toBe('Inactive');
    expect(detail.flagComment).toBe('saved');
    expect(detail.flagComment_cy).toBe('saved cy');
    expect(detail.otherDescription).toBe('saved description');
    expect(detail.otherDescription_cy).toBe('saved description cy');
    expect(result.flagDetailDisplay.partyName).toBe('Applicant');
    expect(result.flagDetailDisplay.visibility).toBe('External');
    expect(result.flagDetailDisplay.flagsCaseFieldId).toBe('Witness1');
    expect(result.pathToFlagsFormGroup).toBe('Witness1.partyFlags');
    expect(result.roleOnCase).toBe('Witness');
    expect(result.caseField).toBe(caseField);
  });

  it('restores persisted bilingual comments and descriptions for root flags when starting over', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const detail = {
      id: 'root-flag', flagComment: 'changed', flagComment_cy: 'changed cy',
      otherDescription: 'changed description', otherDescription_cy: 'changed description cy'
    };
    const original = { id: 'root-flag', value: {
      flagComment: 'saved', flagComment_cy: 'saved cy',
      otherDescription: 'saved description', otherDescription_cy: 'saved description cy'
    } };
    const flagsInstance = {
      pathToFlagsFormGroup: 'flags',
      flags: {},
      caseField: { id: 'flags', formatted_value: { details: [original] } }
    } as never;

    component.mapFlagDetailForDisplay(detail as never, flagsInstance, '', '');

    expect(detail).toMatchObject({
      flagComment: 'saved', flagComment_cy: 'saved cy',
      otherDescription: 'saved description', otherDescription_cy: 'saved description cy'
    });
  });

  it('returns an exact flag identity or an empty value when a part is missing', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const complete = { flagDetailDisplay: { flagDetail: { id: 'flag-123' } } };
    const incompleteFlags = [
      undefined,
      {},
      { flagDetailDisplay: {} },
      { flagDetailDisplay: { flagDetail: {} } },
      { flagDetailDisplay: { flagDetail: { id: '' } } }
    ];

    expect(component.getFlagID(complete as never)).toBe('flag-123');
    expect(incompleteFlags.map((flag) => component.getFlagID(flag as never))).toEqual(Array(incompleteFlags.length).fill(''));
  });

  it('requires a selected flag and uses context-specific manage titles', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const selected = {
      flagDetailDisplay: {
        partyName: 'Applicant',
        flagDetail: { id: 'flag-1', name: 'Interpreter' },
        flagsCaseFieldId: 'ApplicantFlags',
        visibility: 'Internal'
      },
      pathToFlagsFormGroup: 'ApplicantFlags',
      caseField: { id: 'ApplicantFlags' },
      roleOnCase: 'Applicant',
      originalStatus: 'Active'
    } as never;
    const emitted = vi.fn();
    Object.assign(component, {
      selectedControlName: 'selectedManageCaseLocation',
      formGroup: new FormGroup({ selectedManageCaseLocation: new FormControl(null) }),
      displayContextParameter: CaseFlagDisplayContextParameter.UPDATE_EXTERNAL,
      caseFlagStateEmitter: { emit: emitted }, errorMessages: [], manageCaseFlagSelectedErrorMessage: null
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.onNext();
    expect(component.manageCaseFlagSelectedErrorMessage).toBe(SelectFlagErrorMessage.MANAGE_SUPPORT_FLAG_NOT_SELECTED);
    expect(emitted).toHaveBeenLastCalledWith(expect.objectContaining({ selectedFlag: null, errorMessages: component.errorMessages }));

    component.formGroup.get('selectedManageCaseLocation').setValue(selected);
    component.onNext();
    expect(component.errorMessages).toEqual([]);
    expect(emitted).toHaveBeenLastCalledWith({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_MANAGE_CASE_FLAGS,
      errorMessages: [],
      selectedFlag: selected
    });
    expect(component.setManageCaseFlagTitle(CaseFlagDisplayContextParameter.UPDATE)).toBe(CaseFlagWizardStepTitle.MANAGE_CASE_FLAGS);
    expect(component.setManageCaseFlagTitle(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1)).toBe(CaseFlagWizardStepTitle.MANAGE_CASE_FLAGS);
    expect(component.setManageCaseFlagTitle(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL)).toBe(CaseFlagWizardStepTitle.MANAGE_SUPPORT);
    expect(component.setManageCaseFlagTitle('unknown')).toBe(CaseFlagWizardStepTitle.NONE);

    component.displayContextParameter = CaseFlagDisplayContextParameter.UPDATE;
    component.formGroup.get('selectedManageCaseLocation').setValue(null);
    component.onNext();
    expect(component.manageCaseFlagSelectedErrorMessage).toBe(SelectFlagErrorMessage.MANAGE_CASE_FLAGS_FLAG_NOT_SELECTED);
  });

  it('restores cached form controls only for the same selection and advances a valid journey', () => {
    const createManager = (selectedId: string) => {
      const selected = { flagDetailDisplay: { flagDetail: { id: selectedId } } } as never;
      const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
      const formGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(selected) });
      const savedSelection = new FormControl({ flagDetailDisplay: { flagDetail: { id: 'flag-1' } } });
      Object.assign(component, {
        selectedControlName: 'selectedManageCaseLocation', formGroup,
        displayContextParameter: CaseFlagDisplayContextParameter.UPDATE,
        cachedControls: { selectedManageCaseLocation: savedSelection, comments: new FormControl('saved') },
        errorMessages: [], manageCaseFlagSelectedErrorMessage: null,
        caseFlagStateEmitter: { emit: vi.fn() }, journeyPageNumber: 0,
        journeyStartPageNumber: 0, journeyEndPageNumber: 1, childJourney: { next: vi.fn() }
      });
      return component;
    };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    const sameSelection = createManager('flag-1');
    sameSelection.next();
    expect(sameSelection.formGroup.get('comments')?.value).toBe('saved');
    expect(sameSelection.childJourney.next).toHaveBeenCalledOnce();

    const changedSelection = createManager('flag-2');
    changedSelection.next();
    expect(changedSelection.formGroup.contains('comments')).toBe(false);
    expect(changedSelection.childJourney.next).toHaveBeenCalledOnce();
  });

  it('keeps a new flag available when no persisted matching detail exists', () => {
    const component = Object.create(ManageCaseFlagsComponent.prototype) as ManageCaseFlagsComponent;
    const detail = { id: 'new-flag', name: 'Interpreter', flagCode: 'OT0001', status: 'Requested', flagComment: 'comment' } as unknown as Parameters<ManageCaseFlagsComponent['mapFlagDetailForDisplay']>[0];
    const flags = {
      flags: { partyName: 'Applicant', visibility: 'External', roleOnCase: 'Applicant' },
      pathToFlagsFormGroup: 'flags',
      caseField: { id: 'flags', formatted_value: { details: [] } }
    } as unknown as Parameters<ManageCaseFlagsComponent['mapFlagDetailForDisplay']>[1];
    const result = component.mapFlagDetailForDisplay(detail, flags, undefined, undefined);
    expect(result.flagDetailDisplay.flagDetail).toBe(detail);
    expect(result.originalStatus).toBeUndefined();
    expect(result.flagDetailDisplay).toMatchObject({ partyName: 'Applicant', flagsCaseFieldId: 'flags', visibility: 'External' });
    expect(result.pathToFlagsFormGroup).toBe('flags');
    expect(result.roleOnCase).toBe('Applicant');
  });
  it('copies formatted values while retaining other case-field values', () => {
    const component = Object.create(WriteCaseFlagFieldComponent.prototype);
    const fields = [{ value: { status: 'old', extra: 'kept' }, formatted_value: { status: 'new' } }, { value: { status: 'unchanged' } }];
    expect(component.validateCaseFields(fields)).toBe(fields);
    expect(fields[0].value).toEqual({ status: 'new', extra: 'kept' });
    expect(fields[1].value).toEqual({ status: 'unchanged' });
  });

  it('initializes a new flag journey with default location state when route data is absent', () => {
    const resetCache = vi.fn();
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      route: { snapshot: { params: { eid: 'createFlag', page: 'flags' }, data: {} } },
      caseEditDataService: { clearFormValidationErrors: vi.fn(), caseTitle$: of('') },
      caseFlagStateService: { fieldStateToNavigate: undefined, resetCache, formGroup: new FormGroup({}), lastPageFieldState: undefined },
      router: { url: '/cases/1/trigger/create' },
      linkedCasesService: { resetLinkedCaseData: vi.fn() },
      multipageComponentStateService: { getJourneyState: (): undefined => undefined, setJourneyState: vi.fn(), isAtStart: false },
      caseField: { id: 'flagLauncher' }, formGroup: new FormGroup({}),
      registerControl: vi.fn((control: FormGroup) => control), addState: vi.fn(), handleBackButton: vi.fn()
    }) as WriteCaseFlagFieldComponent;

    component.ngOnInit();

    expect(resetCache).toHaveBeenCalledExactlyOnceWith('../createFlag/flags');
    expect(component.journeyStartPageNumber).toBe(CaseFlagFieldState.FLAG_LOCATION);
    expect(component.journeyEndPageNumber).toBe(CaseFlagFieldState.FLAG_STATUS);
    expect(component.journeyPageNumber).toBe(CaseFlagFieldState.FLAG_LOCATION);
    expect(component.flagsData).toBeUndefined();
    component.ngOnDestroy();
  });

  it('restores the update journey, normalises route fields and handles empty or populated case titles', () => {
    const caseFields = new Subject<string>();
    const launcher = {
      id: 'flagLauncher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' },
      display_context_parameter: CaseFlagDisplayContextParameter.UPDATE,
      value: { title: 'stale', retained: 'same' }, formatted_value: { title: 'Case title', retained: 'same' }
    };
    const oldForm = new FormGroup({ flagLauncher: new FormControl('old value') });
    const savedJourney = { journeyPageNumber: 4, journeyStartPageNumber: 5, journeyEndPageNumber: 6 };
    const caseFlagStateService = {
      fieldStateToNavigate: CaseFlagFieldState.FLAG_STATUS, formGroup: new FormGroup({}), resetCache: vi.fn(),
      lastPageFieldState: undefined as number | undefined
    };
    const multipageComponentStateService = {
      getJourneyState: () => savedJourney, setJourneyState: vi.fn(), isAtStart: false
    };
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      route: { snapshot: {
        params: { eid: 'updateFlag', page: 'flags' },
        data: {
          case: { case_type: { id: 'CaseType', jurisdiction: { id: 'TEST' } } },
          eventTrigger: { supplementary_data: { HMCTSServiceId: 'SERVICE' }, case_fields: [launcher] }
        }
      } },
      caseEditDataService: { clearFormValidationErrors: vi.fn(), caseTitle$: caseFields.asObservable() },
      caseFlagStateService, rpxTranslationService: { language: 'en' },
      router: { url: '/cases/1/trigger/update' }, linkedCasesService: { resetLinkedCaseData: vi.fn() },
      multipageComponentStateService, caseField: { id: 'flagLauncher' }, formGroup: oldForm,
      caseNameMissing: 'Case name missing',
      registerControl: vi.fn((control: FormGroup) => control), addState: vi.fn(), handleBackButton: vi.fn()
    }) as WriteCaseFlagFieldComponent;

    component.ngOnInit();
    expect(component.caseTitleSubscription).toBeDefined();
    caseFields.next('');
    expect(component.caseTitle).toBe('Case name missing');
    caseFields.next('Application for review');

    expect(component.caseTitle).toBe('Application for review');
    expect(component.caseTypeId).toBe('CaseType');
    expect(component.jurisdiction).toBe('TEST');
    expect(component.hmctsServiceId).toBe('SERVICE');
    expect(launcher.value.title).toBe('Case title');
    expect(oldForm.contains('flagLauncher')).toBe(false);
    expect(component.isDisplayContextParameterUpdate).toBe(true);
    expect(component.journeyPageNumber).toBe(savedJourney.journeyPageNumber);
    expect(component.journeyStartPageNumber).toBe(savedJourney.journeyStartPageNumber);
    expect(component.journeyEndPageNumber).toBe(savedJourney.journeyEndPageNumber);
    expect(multipageComponentStateService.isAtStart).toBe(false);

    component.ngOnDestroy();
    expect(caseFlagStateService.fieldStateToNavigate).toBeUndefined();
    expect(multipageComponentStateService.setJourneyState).toHaveBeenCalledOnce();
  });

  it('leaves primitive case-field values unchanged when formatted values are present', () => {
    const writer = Object.create(WriteCaseFlagFieldComponent.prototype) as WriteCaseFlagFieldComponent;
    const fields = [
      { value: 'Yes', formatted_value: 'Yes' },
      { value: 5, formatted_value: { label: 'five' } },
      { value: { status: 'old' }, formatted_value: 'display value' }
    ];

    writer.validateCaseFields(fields);

    expect(fields).toEqual([
      { value: 'Yes', formatted_value: 'Yes' },
      { value: 5, formatted_value: { label: 'five' } },
      { value: { status: 'old' }, formatted_value: 'display value' }
    ]);
  });

  it('submits a selected new flag with persisted details and retains the snapshot for retry', () => {
    const persistedDetails = [
      { id: 'persisted-1', value: { name: 'Existing concern one', status: 'Active' } },
      { id: 'persisted-2', value: { name: 'Existing concern two', status: 'Active' } }
    ];
    const flagsField = new CaseField();
    flagsField.id = 'partyFlags';
    flagsField.field_type = { id: 'Flags', type: 'Complex', complex_fields: [] } as CaseField['field_type'];
    flagsField.value = { details: structuredClone(persistedDetails) };
    flagsField.formatted_value = { details: structuredClone(persistedDetails) };
    const snapshot = { data: { partyFlags: { details: structuredClone(persistedDetails) } } };
    const caseFlagStateService = new CaseFlagStateService();
    caseFlagStateService.initialCaseFlags = snapshot;

    const selectedType = { name: 'New concern', flagCode: 'NEW', isParent: false, flagComment: true };
    const flagsLocation = {
      pathToFlagsFormGroup: 'partyFlags',
      flags: { details: persistedDetails },
      caseField: flagsField
    };
    const selectionForm = new FormGroup({
      [CaseFlagFormFields.FLAG_TYPE]: new FormControl(selectedType),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl(''),
      flagComments: new FormControl('New concern details'),
      selectedLocation: new FormControl(flagsLocation)
    });
    const selectFlag = Object.assign(Object.create(SelectFlagTypeComponent.prototype), {
      formGroup: selectionForm,
      selectedFlagsLocation: flagsLocation,
      isDisplayContextParameterExternal: false,
      errorMessages: [],
      subJourneyIndex: 0,
      caseFlagStateEmitter: { emit: vi.fn() },
      flagCommentsOptionalEmitter: { emit: vi.fn() },
      flagTypeSubJourneyEmitter: { emit: vi.fn() },
      addState: vi.fn()
    }) as SelectFlagTypeComponent;
    selectFlag.onNext();
    expect(selectFlag.errorMessages).toEqual([]);
    expect(flagsField.value.details).toEqual(persistedDetails);
    expect(flagsField.formatted_value.details).toEqual(persistedDetails);

    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [flagsLocation],
      caseFlagParentFormGroup: selectionForm,
      isDisplayContextParameterExternal: false,
      isDisplayContextParameter2Point1Enabled: false,
      rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;
    writer.validateCaseFields([flagsField]);
    writer.addFlagToCollection();
    const addedFlag = flagsField.value.details.find((detail: { id?: string }) => !detail.id);
    expect(addedFlag?.value).toMatchObject({ name: 'New concern', flagCode: 'NEW' });
    expect(flagsField.value.details).toEqual([...persistedDetails, addedFlag]);

    const eventTrigger = Object.assign(new CaseEventTrigger(), {
      id: 'createFlag',
      name: 'Create case flag',
      event_token: 'event-token',
      case_fields: [flagsField, { id: 'caseFlags', field_type: { type: 'FlagLauncher' } } as CaseField],
      wizard_pages: []
    });
    const form = new FormGroup({
      data: new FormGroup({
        partyFlags: new FormControl(flagsField.value)
      }),
      event: new FormGroup({ id: new FormControl('createFlag') })
    });
    const firstSubmission = new Subject<object>();
    const retrySubmission = new Subject<object>();
    const submittedPayloads: object[] = [];
    const submit = vi.fn((payload: object) => {
      submittedPayloads.push(payload);
      return submittedPayloads.length === 1 ? firstSubmission : retrySubmission;
    });
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      isCaseFlagSubmission: true,
      submit,
      formValueService: new FormValueService(new FieldTypeSanitiser()),
      validPageListCaseFieldsService: {
        deleteNonValidatedFields: vi.fn(),
        validPageListCaseFields: (): never[] => []
      },
      sessionStorageService: { getItem: (): string | null => null, setItem: vi.fn(), removeItem: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      loadingService: { register: () => 'spinner', unregister: vi.fn() },
      callbackErrorsSubject: { next: vi.fn() },
      caseFlagStateService,
      postCompleteTaskIfRequired: () => of(true),
      finishEventCompletionLogic: vi.fn()
    }) as CaseEditComponent;
    const submitComponent = Object.assign(Object.create(CaseEditSubmitComponent.prototype), {
      caseEdit: editor,
      caseFlagStateService,
      linkedCasesService: { resetLinkedCaseData: vi.fn() },
      eventTrigger,
      editForm: form,
      summary: { valid: true },
      description: { valid: true }
    }) as CaseEditSubmitComponent;

    submitComponent.submit();

    expect(submittedPayloads).toHaveLength(1);
    const expectedDetails = [...persistedDetails, addedFlag];
    const firstData = (submittedPayloads[0] as { data: Record<string, { details: unknown[] }> }).data;
    expect(firstData.partyFlags.details).toEqual(expectedDetails);
    firstSubmission.error(new Error('Synthetic event callback failure'));
    expect(caseFlagStateService.initialCaseFlags).toBe(snapshot);

    submitComponent.submit();

    expect(submittedPayloads).toHaveLength(2);
    const retryData = (submittedPayloads[1] as { data: Record<string, { details: unknown[] }> }).data;
    expect(retryData.partyFlags.details).toEqual(expectedDetails);
    retrySubmission.next({ id: 'case-1' });
    retrySubmission.complete();
    expect(caseFlagStateService.initialCaseFlags).toBeUndefined();
  });

  it('replaces only a prior unsaved flag when the writer adds another flag', () => {
    const flagsField = new CaseField();
    flagsField.id = 'partyFlags';
    flagsField.field_type = { id: 'Flags', type: 'Complex' } as CaseField['field_type'];
    flagsField.value = {
      details: [
        { id: 'persisted-1', value: { name: 'Existing concern', status: 'Active' } },
        { value: { name: 'Old unsaved concern' } }
      ]
    };
    const flagLocation = { pathToFlagsFormGroup: 'partyFlags', caseField: flagsField };
    const writer = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [flagLocation],
      selectedFlagsLocation: flagLocation,
      caseFlagParentFormGroup: new FormGroup({}),
      isDisplayContextParameterExternal: false,
      determineLocationForFlag: () => flagLocation,
      populateNewFlagDetailInstance: () => ({ name: 'New unsaved concern' })
    }) as WriteCaseFlagFieldComponent;

    writer.addFlagToCollection();

    expect(flagsField.value.details).toEqual([
      { id: 'persisted-1', value: { name: 'Existing concern', status: 'Active' } },
      { value: { name: 'New unsaved concern' } }
    ]);
  });

  it('classifies case flag create, update, external and version 2.1 display contexts', () => {
    const component = Object.create(WriteCaseFlagFieldComponent.prototype) as WriteCaseFlagFieldComponent;

    expect(component.setDisplayContextParameterUpdate(CaseFlagDisplayContextParameter.UPDATE)).toBe(true);
    expect(component.setDisplayContextParameterUpdate(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL)).toBe(true);
    expect(component.setDisplayContextParameterUpdate(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1)).toBe(true);
    expect(component.setDisplayContextParameterUpdate(CaseFlagDisplayContextParameter.CREATE)).toBe(false);
    expect(component.setDisplayContextParameterExternal(CaseFlagDisplayContextParameter.CREATE_EXTERNAL)).toBe(true);
    expect(component.setDisplayContextParameterExternal(CaseFlagDisplayContextParameter.UPDATE_EXTERNAL)).toBe(true);
    expect(component.setDisplayContextParameterExternal(CaseFlagDisplayContextParameter.UPDATE)).toBe(false);
    expect(component.setDisplayContextParameter2Point1Enabled(CaseFlagDisplayContextParameter.CREATE_2_POINT_1)).toBe(true);
    expect(component.setDisplayContextParameter2Point1Enabled(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1)).toBe(true);
    expect(component.setDisplayContextParameter2Point1Enabled(CaseFlagDisplayContextParameter.CREATE)).toBe(false);
  });

  it('chooses the matching external collection for an externally visible internal-user flag', () => {
    const internal = { pathToFlagsFormGroup: 'partyFlags', flags: { groupId: 'party', visibility: 'internal' } };
    const external = { pathToFlagsFormGroup: 'externalFlags', flags: { groupId: 'party', visibility: 'external' } };
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [internal, external], errorMessages: [], caseFlagParentFormGroup: new FormGroup({})
    }) as WriteCaseFlagFieldComponent;

    expect(component.determineLocationForFlag(true, internal as never, {
      flagType: { flagCode: 'NEW', externallyAvailable: true }
    })).toBe(external);
    expect(component.determineLocationForFlag(false, internal as never, {
      flagType: { flagCode: 'NEW', externallyAvailable: true }
    })).toBe(internal);
    expect(component.determineLocationForFlag(true, internal as never, {
      flagType: { flagCode: 'OT0001' }, flagIsVisibleInternallyOnly: true
    })).toBe(internal);
  });

  it('marks the flag form invalid when an externally visible flag has no external collection', () => {
    const internal = { pathToFlagsFormGroup: 'partyFlags', flags: { groupId: 'party', visibility: 'internal' } };
    const form = new FormGroup({});
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [internal], errorMessages: [], caseFlagParentFormGroup: form
    }) as WriteCaseFlagFieldComponent;

    expect(component.determineLocationForFlag(true, internal as never, {
      flagType: { flagCode: 'NEW', externallyAvailable: true }
    })).toBeUndefined();
    expect(form.errors).toEqual({ noExternalCollection: true });
    expect(component.errorMessages).toHaveLength(1);
  });

  it('creates an English flag detail from a selected language and flag type', () => {
    const form = new FormGroup({
      flagType: new FormControl({ name: 'Language support', name_cy: 'Cymorth iaith', flagCode: 'LS01', Path: ['A', 'B'], hearingRelevant: true, externallyAvailable: true }),
      languageSearchTerm: new FormControl({ key: 'welsh', value: 'Welsh', value_cy: 'Cymraeg' }),
      manualLanguageEntry: new FormControl(''), flagComments: new FormControl('English comment'),
      statusReason: new FormControl('Initial request'), selectedStatus: new FormControl('INACTIVE')
    });
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseFlagParentFormGroup: form, rpxTranslationService: { language: 'en' },
      isDisplayContextParameterExternal: false, isDisplayContextParameter2Point1Enabled: true
    }) as WriteCaseFlagFieldComponent;

    expect(component.populateNewFlagDetailInstance()).toMatchObject({
      name: 'Language support', name_cy: 'Cymorth iaith', subTypeValue: 'Welsh', subTypeValue_cy: 'Cymraeg',
      subTypeKey: 'welsh', flagComment: 'English comment', flagComment_cy: null,
      flagUpdateComment: 'Initial request', status: CaseFlagStatus.INACTIVE,
      hearingRelevant: 'Yes', availableExternally: 'Yes', path: [{ id: null, value: 'A' }, { id: null, value: 'B' }]
    });
  });

  it('creates Welsh manual-language, description and comment values in Welsh mode', () => {
    const form = new FormGroup({
      flagType: new FormControl({ name: 'Other', flagCode: 'OT0001', defaultStatus: CaseFlagStatus.REQUESTED, externallyAvailable: false }),
      languageSearchTerm: new FormControl(null), manualLanguageEntry: new FormControl('Arwydd Iaith'),
      otherDescription: new FormControl('Disgrifiad Cymraeg'), flagComments: new FormControl('Welsh comment')
    });
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseFlagParentFormGroup: form, rpxTranslationService: { language: 'cy' }, otherFlagTypeCode: 'OT0001',
      isDisplayContextParameterExternal: true, isDisplayContextParameter2Point1Enabled: false
    }) as WriteCaseFlagFieldComponent;

    expect(component.populateNewFlagDetailInstance()).toMatchObject({
      subTypeValue: null, subTypeValue_cy: 'Arwydd Iaith', otherDescription: null,
      otherDescription_cy: 'Disgrifiad Cymraeg', flagComment: null, flagComment_cy: 'Welsh comment',
      status: CaseFlagStatus.REQUESTED, hearingRelevant: 'No', availableExternally: 'No'
    });
  });

  it('detects final stages for create and manage journeys and applies their completion side effects', () => {
    const setTriggerSubmitEvent = vi.fn();
    const updateValueAndValidity = vi.fn();
    const stateService = { lastPageFieldState: undefined as number | undefined };
    const groupValue: Record<string, unknown> = {};
    const caseFlagParentFormGroup = { errors: null, value: groupValue, get: vi.fn() } as unknown as FormGroup;
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      fieldState: CaseFlagFieldState.FLAG_COMMENTS,
      isDisplayContextParameterUpdate: false, isDisplayContextParameter2Point1Enabled: false,
      caseFlagParentFormGroup, caseFlagStateService: stateService,
      caseEditDataService: { setTriggerSubmitEvent }, formGroup: { updateValueAndValidity },
      setFlagsCaseFieldValue: vi.fn(), selectedFlagsLocation: { pathToFlagsFormGroup: 'internal' },
      determinedLocation: { pathToFlagsFormGroup: 'external' }
    }) as WriteCaseFlagFieldComponent;

    expect(component.isAtFinalState()).toBe(true);
    expect(component.canMoveToFinalReviewStage({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS } as never)).toBe(true);
    component.moveToFinalReviewStage();

    expect(stateService.lastPageFieldState).toBe(CaseFlagFieldState.FLAG_COMMENTS);
    expect(component.setFlagsCaseFieldValue).toHaveBeenCalledOnce();
    expect(setTriggerSubmitEvent).toHaveBeenCalledExactlyOnceWith(true);
    expect(updateValueAndValidity).toHaveBeenCalledOnce();
    expect(groupValue.selectedLocation).toEqual({ pathToFlagsFormGroup: 'external' });
    expect(caseFlagParentFormGroup.errors).toBeNull();
  });

  it('uses the matching state transition when adding or managing a flag', () => {
    const addFlagToCollection = vi.fn();
    const updateFlagInCollection = vi.fn();
    const form = new FormGroup({ [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(false) });
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      fieldState: CaseFlagFieldState.FLAG_STATUS, isDisplayContextParameterExternal: false,
      isDisplayContextParameter2Point1Enabled: true, caseFlagParentFormGroup: form,
      addFlagToCollection, updateFlagInCollection
    }) as WriteCaseFlagFieldComponent;

    component.setFlagsCaseFieldValue();
    component.fieldState = CaseFlagFieldState.FLAG_COMMENTS;
    component.setFlagsCaseFieldValue();
    component.isDisplayContextParameterExternal = true;
    component.setFlagsCaseFieldValue();
    component.fieldState = CaseFlagFieldState.FLAG_UPDATE;
    component.setFlagsCaseFieldValue();

    expect(addFlagToCollection).toHaveBeenCalledTimes(2);
    expect(updateFlagInCollection).toHaveBeenCalledOnce();
  });

  it('skips the language-interpreter page and stops when the journey is final', () => {
    const nextPage = vi.fn();
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      fieldState: CaseFlagFieldState.FLAG_TYPE,
      caseFlagParentFormGroup: new FormGroup({ flagType: new FormControl({ listOfValues: null }) }),
      journeyPreviousPageNumber: 0, nextPage, isAtFinalState: vi.fn(() => false)
    }) as unknown as WriteCaseFlagFieldComponent;

    component.proceedToNextState();
    expect(component.fieldState).toBe(CaseFlagFieldState.FLAG_COMMENTS);
    expect(component.journeyPreviousPageNumber).toBe(CaseFlagFieldState.FLAG_TYPE);
    expect(nextPage).toHaveBeenCalledOnce();

    component.isAtFinalState = vi.fn(() => true);
    component.proceedToNextState();
    expect(nextPage).toHaveBeenCalledOnce();
  });

  it('clears flag errors and continues only after valid state emissions', () => {
    const clearFormValidationErrors = vi.fn();
    const proceedToNextState = vi.fn();
    const moveToFinalReviewStage = vi.fn();
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseEditDataService: { clearFormValidationErrors }, errorMessages: [], selectedFlag: null,
      canMoveToFinalReviewStage: vi.fn(() => false), proceedToNextState, moveToFinalReviewStage
    }) as WriteCaseFlagFieldComponent;

    component.onCaseFlagStateEmitted({ errorMessages: [{ title: 'Required' }], selectedFlag: { id: 'flag' }, isParentFlagType: false } as never);
    expect(component.errorMessages).toEqual([{ title: 'Required' }]);
    expect(proceedToNextState).not.toHaveBeenCalled();

    component.onCaseFlagStateEmitted({ errorMessages: [], selectedFlag: { id: 'flag-2' }, isParentFlagType: true } as never);
    expect(component.selectedFlag).toEqual({ id: 'flag-2' });
    expect(proceedToNextState).not.toHaveBeenCalled();

    component.onCaseFlagStateEmitted({ errorMessages: [], selectedFlag: null, isParentFlagType: false } as never);
    expect(proceedToNextState).toHaveBeenCalledOnce();
    expect(clearFormValidationErrors).toHaveBeenCalledTimes(3);
  });

  it('blocks parent continuation when Manage Case Flags emits the no-flags error', () => {
    const proceedToNextState = vi.fn();
    const moveToFinalReviewStage = vi.fn();
    let emittedState: Parameters<WriteCaseFlagFieldComponent['onCaseFlagStateEmitted']>[0] | undefined;
    const parent = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseEditDataService: { clearFormValidationErrors: vi.fn() }, errorMessages: [], selectedFlag: null,
      canMoveToFinalReviewStage: vi.fn(() => false), proceedToNextState, moveToFinalReviewStage
    }) as WriteCaseFlagFieldComponent;
    const child = Object.assign(Object.create(ManageCaseFlagsComponent.prototype), {
      displayContextParameter: CaseFlagDisplayContextParameter.UPDATE,
      excludedFlagStatuses: [CaseFlagStatus.INACTIVE, CaseFlagStatus.NOT_APPROVED],
      selectedControlName: 'selectedManageCaseLocation', formGroup: new FormGroup({}), flagsData: [],
      caseFlagStateEmitter: {
        emit: (state: Parameters<WriteCaseFlagFieldComponent['onCaseFlagStateEmitted']>[0]) => {
          emittedState = state;
          parent.onCaseFlagStateEmitted(state);
        }
      }
    }) as ManageCaseFlagsComponent;

    child.ngOnInit();

    expect(child.noFlagsError).toBe(true);
    expect(parent.errorMessages).toEqual([{
      title: '', description: SelectFlagErrorMessage.NO_FLAGS, fieldId: 'conditional-radios-list'
    }]);
    expect(emittedState).toEqual({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_MANAGE_CASE_FLAGS,
      errorMessages: child.errorMessages
    });
    expect(proceedToNextState).not.toHaveBeenCalled();
    expect(moveToFinalReviewStage).not.toHaveBeenCalled();
  });

  it('handles the back button for the start page and the flag-type subjourney boundary', () => {
    const preventDefault = vi.fn();
    const navigate = vi.fn();
    const previousPage = vi.fn();
    const base = {
      router: { url: '/cases/J/T/trigger/create' },
      previousPage
    };
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      ...base, fieldState: 0, router: { ...base.router, navigate }
    }) as WriteCaseFlagFieldComponent;

    component.handleBackButton({ preventDefault } as never);
    component.fieldState = 1;
    component.flagTypeSubJourneyIndex = 0;
    component.handleBackButton({ preventDefault } as never);
    component.fieldState = CaseFlagFieldState.FLAG_COMMENTS;
    component.handleBackButton({ preventDefault } as never);

    expect(preventDefault).toHaveBeenCalledTimes(3);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/cases/J/T']);
    expect(previousPage).toHaveBeenCalledTimes(2);
  });

  it('restores persisted values before applying an update to the selected flag', () => {
    const detail = { id: 'flag-1', value: { flagCode: 'OT0001', status: 'Inactive', otherDescription: 'Changed', flagComment: 'Changed' } };
    const original = { id: 'flag-1', value: { flagCode: 'OT0001', status: 'Active', otherDescription: 'Original', flagComment: 'Saved' } };
    const field = { id: 'partyFlags', value: { details: [detail] }, formatted_value: { details: [original] } };
    const selected = {
      flagDetailDisplay: { flagDetail: { id: 'flag-1', flagCode: 'OT0001' } },
      caseField: field, pathToFlagsFormGroup: 'partyFlags'
    };
    const form = new FormGroup({
      selectedManageCaseLocation: new FormControl(selected),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: new FormControl('Updated description'),
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: new FormControl('Disgrifiad'),
      [CaseFlagFormFields.COMMENTS]: new FormControl('Updated comment'),
      [CaseFlagFormFields.COMMENTS_WELSH]: new FormControl('Sylw'),
      [CaseFlagFormFields.STATUS_CHANGE_REASON]: new FormControl('Reason'),
      [CaseFlagFormFields.STATUS]: new FormControl('INACTIVE')
    });
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      flagsData: [{ pathToFlagsFormGroup: 'partyFlags', caseField: field }],
      formGroup: form, caseFlagParentFormGroup: form, selectedFlag: undefined,
      selectedManageCaseLocation: 'selectedManageCaseLocation', otherFlagTypeCode: 'OT0001',
      rpxTranslationService: { language: 'en' }
    }) as WriteCaseFlagFieldComponent;

    component.updateFlagInCollection();

    expect(component.selectedFlag?.originalStatus).toBe('Active');
    expect(detail.value).toMatchObject({
      status: CaseFlagStatus.INACTIVE, otherDescription: 'Updated description',
      otherDescription_cy: 'Disgrifiad', flagComment: 'Updated comment',
      flagComment_cy: 'Sylw', flagUpdateComment: 'Reason'
    });
    expect((detail.value as Record<string, string>).dateTimeModified).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('moves back from comments to the flag type and records optional comments', () => {
    const onPageChange = vi.fn();
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      fieldState: CaseFlagFieldState.FLAG_COMMENTS, errorMessages: [{ title: 'old' }],
      caseFlagParentFormGroup: new FormGroup({ flagType: new FormControl({ listOfValues: null }) }),
      journeyPageNumber: CaseFlagFieldState.FLAG_COMMENTS, journeyStartPageNumber: CaseFlagFieldState.FLAG_LOCATION,
      journeyEndPageNumber: CaseFlagFieldState.FLAG_STATUS, journeyPreviousPageNumber: 0,
      onPageChange, flagCommentsOptional: false
    }) as WriteCaseFlagFieldComponent;

    component.previousPage();
    component.onFlagCommentsOptionalEmitted(undefined);

    expect(component.fieldState).toBe(CaseFlagFieldState.FLAG_TYPE);
    expect(component.journeyPageNumber).toBe(CaseFlagFieldState.FLAG_LANGUAGE_INTERPRETER);
    expect(component.journeyPreviousPageNumber).toBe(CaseFlagFieldState.FLAG_COMMENTS);
    expect(component.errorMessages).toEqual([]);
    expect(component.flagCommentsOptional).toBe(true);
    expect(onPageChange).toHaveBeenCalledOnce();
  });

  it('scrolls and focuses an existing error target and ignores absent targets', () => {
    const target = { scrollIntoView: vi.fn(), focus: vi.fn() };
    const getElementById = vi.spyOn(document, 'getElementById').mockReturnValue(target as unknown as HTMLElement);
    const component = Object.create(WriteCaseFlagFieldComponent.prototype) as WriteCaseFlagFieldComponent;

    component.navigateToErrorElement('flag-error');
    getElementById.mockReturnValue(null);
    component.navigateToErrorElement('missing-error');
    component.navigateToErrorElement('');

    expect(target.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ behavior: 'smooth', block: 'center' });
    expect(target.focus).toHaveBeenCalledOnce();
    expect(getElementById).toHaveBeenCalledTimes(2);
    getElementById.mockRestore();
  });

  it('selects the manage-flag final page from the Welsh translation requirement', () => {
    const component = Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
      caseFlagParentFormGroup: new FormGroup({ [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(true) })
    }) as WriteCaseFlagFieldComponent;

    expect(component.manageFlagFinalState).toBe(CaseFlagFieldState.FLAG_UPDATE_WELSH_TRANSLATION);
    component.caseFlagParentFormGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(false);
    expect(component.manageFlagFinalState).toBe(CaseFlagFieldState.FLAG_UPDATE);
  });
});
