import { FormControl, FormGroup } from '@angular/forms';
import { ReadCaseFlagFieldComponent } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { CaseField, CaseFlagDisplayContextParameter, CaseFlagStatus } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteContext } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it, vi } from 'vitest';
import { CaseFlagSummaryListComponent } from '../../projects/core-lib/case/flags-read/lib/case-flag/components/case-flag-summary-list/case-flag-summary-list.component';
import { CaseFlagSummaryListDisplayMode } from '../../projects/core-lib/case/flags-read/lib/case-flag/enums/case-flag-summary-list-display-mode.enum';

export const registered = true;

describe('Case flag summary migration contract', () => {
  const makeField = (id: string, fieldType: Record<string, unknown>, value?: unknown): CaseField =>
    ({ id, field_type: fieldType, value } as unknown as CaseField);

  const makeComponent = (context = PaletteContext.DEFAULT, displayContext = CaseFlagDisplayContextParameter.READ_EXTERNAL) => {
    const component = Object.create(ReadCaseFlagFieldComponent.prototype) as ReadCaseFlagFieldComponent;
    const launcherField = makeField('launcher', { type: 'FlagLauncher' });
    Object.assign(launcherField, { display_context_parameter: displayContext });
    const launcher = new FormControl(null) as FormControl & { caseField?: CaseField; component?: unknown };
    launcher.caseField = launcherField;
    launcher.component = { caseField: launcherField };
    const route = { snapshot: { data: { case: { tabs: [] as unknown[] } } } };
    const navigate = vi.fn();
    const stateService = {
      formGroup: new FormGroup({}), pageLocation: 'edit', fieldStateToNavigate: undefined as number | undefined
    };
    Object.assign(component, {
      context, caseField: launcherField, formGroup: new FormGroup({ launcher }), route,
      router: { navigate }, caseFlagStateService: stateService, caseLevelCaseFlagsFieldId: 'caseFlags'
    });
    return { component, launcher, launcherField, route, navigate, stateService };
  };

  it('groups internal flags by party and separates case-level flags from matching tab fields', () => {
    const { component, launcherField, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const details = (id: string) => [{ id, value: { flagCode: 'OTHER', status: 'Active' } }];
    const first = makeField('partyFlagsA', { type: 'Complex', id: 'Flags' }, {
      groupId: 'person-1', partyName: 'Alex', details: details('one')
    });
    const second = makeField('partyFlagsB', { type: 'Complex', id: 'Flags' }, {
      groupId: 'person-1', partyName: 'Alex', details: details('two')
    });
    const caseFlags = makeField('caseFlags', { type: 'Complex', id: 'Flags' }, { details: details('case') });
    const wrongTabFlags = makeField('unrelated', { type: 'Complex', id: 'Flags' }, { details: details('wrong') });
    route.snapshot.data.case.tabs = [
      { fields: [makeField('launcher', { type: 'FlagLauncher' }), first, second, caseFlags] },
      { fields: [wrongTabFlags] }
    ] as never;

    component.ngOnInit();

    expect(component.caseFlagsExternalUser).toBe(false);
    expect(component.partyLevelCaseFlagData.map(({ pathToFlagsFormGroup, flags }) => [pathToFlagsFormGroup, flags.groupId]))
      .toEqual([['partyFlagsA', 'person-1']]);
    expect(component.partyLevelCaseFlagData[0].flags.details.map((flag) => flag.id)).toEqual(['one', 'two']);
    expect(component.caseLevelCaseFlagData.flags.flagsCaseFieldId).toBe('caseFlags');
    expect(component.flagsData.some((flags) => flags.flags.flagsCaseFieldId === 'unrelated')).toBe(false);
    expect(component.caseField).toBe(launcherField);
  });

  it('prioritises an active PVP party over an inactive PVP-only party', () => {
    const { component, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const applicant = makeField('applicantFlags', { type: 'Complex', id: 'Flags' }, {
      partyName: 'Applicant', details: [
        { id: 'applicant-vulnerability', value: { flagCode: 'VU1', status: CaseFlagStatus.ACTIVE, dateTimeCreated: '2023-01-01T00:00:00.000Z' } },
        { id: 'applicant-pvp', value: { flagCode: 'PF0021', status: CaseFlagStatus.INACTIVE, dateTimeCreated: '2024-01-01T00:00:00.000Z' } }
      ]
    });
    const respondent = makeField('respondentFlags', { type: 'Complex', id: 'Flags' }, {
      partyName: 'Respondent', details: [
        { id: 'respondent-pvp', value: { flagCode: 'PF0021', status: CaseFlagStatus.ACTIVE, dateTimeCreated: '2022-01-01T00:00:00.000Z' } }
      ]
    });
    route.snapshot.data.case.tabs = [{ fields: [makeField('launcher', { type: 'FlagLauncher' }), applicant, respondent] }] as never;

    component.ngOnInit();

    expect(component.partyLevelCaseFlagData.map(({ flags }) => flags.flagsCaseFieldId))
      .toEqual(['respondentFlags', 'applicantFlags']);
    expect(component.partyLevelCaseFlagData[0].flags.details[0].flagCode).toBe('PF0021');
    expect(component.partyLevelCaseFlagData[0].flags.details[0].status).toBe(CaseFlagStatus.ACTIVE);
    expect(component.partyLevelCaseFlagData[1].flags.details.map(flag => flag.flagCode)).toEqual(['PF0021', 'VU1']);
  });

  it('selects the new party flag in both Create Case Flag summary versions', () => {
    for (const displayContext of [CaseFlagDisplayContextParameter.CREATE, CaseFlagDisplayContextParameter.CREATE_2_POINT_1]) {
      const { component, launcher } = makeComponent(PaletteContext.CHECK_YOUR_ANSWER, displayContext);
      const flagField = makeField('partyFlags', { type: 'Complex', id: 'Flags' }, {
        partyName: 'Respondent', details: [
          { id: 'saved', value: { name: 'Existing flag' } },
          { value: { name: 'New flag', flagCode: 'NEW' } }
        ]
      });
      flagField.formatted_value = flagField.value;
      (launcher.component as { selectedFlagsLocation?: unknown }).selectedFlagsLocation = {
        pathToFlagsFormGroup: 'partyFlags', caseField: flagField
      };
      component.formGroup.addControl('partyFlags', Object.assign(new FormControl(null), { caseField: flagField }));

      component.ngOnInit();

      expect(component.flagForSummaryDisplay).toEqual({
        partyName: 'Respondent', flagDetail: { name: 'New flag', flagCode: 'NEW' }
      });
      expect(component.displayContextParameter).toBe(displayContext);
    }
  });

  it('selects the saved flag in Manage Case Flags and legal-rep Manage Support contexts', () => {
    for (const displayContext of [CaseFlagDisplayContextParameter.UPDATE, CaseFlagDisplayContextParameter.UPDATE_EXTERNAL]) {
      const { component, launcher } = makeComponent(PaletteContext.CHECK_YOUR_ANSWER, displayContext);
      const selected = { partyName: 'Respondent', flagsCaseFieldId: 'respondentFlags', flagDetail: { id: 'flag-1', name: 'Existing flag' } };
      (launcher.component as { selectedFlag?: unknown }).selectedFlag = { flagDetailDisplay: selected };

      component.ngOnInit();

      expect(component.flagForSummaryDisplay).toEqual(selected);
      expect(component.displayContextParameter).toBe(displayContext);
    }
  });

  it('merges grouped flags when one member has null details', () => {
    const { component, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const noDetails = makeField('internalFlags', { type: 'Complex', id: 'Flags' }, {
      groupId: 'person-1', partyName: 'Alex', details: null
    });
    const populated = makeField('externalFlags', { type: 'Complex', id: 'Flags' }, {
      groupId: 'person-1', partyName: 'Alex', details: [{ id: 'surviving', value: { flagCode: 'OTHER' } }]
    });
    route.snapshot.data.case.tabs = [{ fields: [makeField('launcher', { type: 'FlagLauncher' }), noDetails, populated] }] as never;

    component.ngOnInit();

    expect(component.partyLevelCaseFlagData).toHaveLength(1);
    expect(component.partyLevelCaseFlagData[0].flags.details.map(({ id }) => id)).toEqual(['surviving']);
  });

  it('omits Flags fields with null or undefined values', () => {
    const { component, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const populated = makeField('populatedFlags', { type: 'Complex', id: 'Flags' }, {
      details: [{ id: 'surviving', value: { flagCode: 'OTHER' } }]
    });
    const nullValue = makeField('nullFlags', { type: 'Complex', id: 'Flags' }, null);
    const undefinedValue = makeField('undefinedFlags', { type: 'Complex', id: 'Flags' }, undefined);
    route.snapshot.data.case.tabs = [{
      fields: [makeField('launcher', { type: 'FlagLauncher' }), populated, nullValue, undefinedValue]
    }] as never;

    component.ngOnInit();

    expect(component.flagsData.map(({ flags }) => flags.flagsCaseFieldId)).toEqual(['populatedFlags']);
  });

  it('keeps external party groups separate and marks the external read context', () => {
    const { component, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.READ_EXTERNAL);
    const flags = (id: string) => makeField(id, { type: 'Complex', id: 'Flags' }, {
      groupId: 'external-party', partyName: 'Alex', details: [{ id, value: { flagCode: 'OTHER' } }]
    });
    route.snapshot.data.case.tabs = [{ fields: [
      makeField('launcher', { type: 'FlagLauncher' }), flags('first'), flags('second')
    ] }] as never;

    component.ngOnInit();

    expect(component.caseFlagsExternalUser).toBe(true);
    expect(component.partyLevelCaseFlagData.map((entry) => entry.flags.details[0].id)).toEqual(['first', 'second']);
  });

  it('cleans unsaved navigation additions and displays the newly added nested flag in create context', () => {
    const { component, launcher } = makeComponent(PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.CREATE);
    const savedFirst = { id: 'saved-first', value: { flagCode: 'FIRST' } };
    const savedLast = { id: 'saved-last', value: { flagCode: 'LAST' } };
    const rawOnlySaved = { id: 'raw-only', value: { flagCode: 'RAW' } };
    const formattedOnlySaved = { id: 'formatted-only', value: { flagCode: 'FORMATTED' } };
    const explicitEmptyId = { id: '', value: { flagCode: 'EMPTY-ID' } };
    const explicitNullId: { id: null; value: { flagCode: string } } = { id: null, value: { flagCode: 'NULL-ID' } };
    const formattedEmptyId = { id: '', value: { flagCode: 'FORMATTED-EMPTY-ID' } };
    const draft = { value: { flagCode: 'ABANDONED' } };
    const flagFieldType = { type: 'Complex', id: 'Flags' } as CaseField['field_type'];
    const addFieldControl = (id: string, rawDetails: unknown[] | null, formattedDetails: unknown[] | null,
      fieldType = flagFieldType) => {
      const caseField = Object.assign(new CaseField(), {
        id, field_type: fieldType, value: { details: rawDetails }, formatted_value: { details: formattedDetails }
      });
      component.formGroup.addControl(id, Object.assign(new FormControl(null), { caseField }));
      return caseField;
    };

    const sharedDetails = [savedFirst, draft];
    const sharedField = addFieldControl('sharedFlags', sharedDetails, sharedDetails);
    const rawDetails = [savedFirst, draft, rawOnlySaved, explicitEmptyId, explicitNullId, savedLast];
    const formattedDetails = [draft, savedFirst, formattedEmptyId, formattedOnlySaved, savedLast];
    const distinctField = addFieldControl('distinctFlags', rawDetails, formattedDetails);
    const unmatchedRawDetails = [draft, savedLast];
    const savedFormattedDetails = [savedLast, formattedEmptyId];
    addFieldControl('rawDraftOnly', unmatchedRawDetails, savedFormattedDetails);
    const ordinaryDetails = [draft, savedFirst];
    addFieldControl('ordinary', ordinaryDetails, ordinaryDetails, { type: 'Complex', id: 'Other' } as CaseField['field_type']);
    const activeDraft = { value: { flagCode: 'NEW' } };
    const activeFormattedDraft = { value: { flagCode: 'NEW' } };
    const selectedDetails = [savedFirst, activeDraft];
    const selectedFormattedDetails = [savedFirst, activeFormattedDraft];
    const flagField = makeField('root', { type: 'Complex' }, { parent: { flags: {
      partyName: 'Jordan', details: selectedDetails
    } } });
    flagField.formatted_value = { parent: { flags: { details: selectedFormattedDetails } } };
    const abandonedFormattedDetails = [draft, savedLast];
    const rawAlias = addFieldControl('rawAlias', selectedDetails, abandonedFormattedDetails);
    const otherRawDetails = [draft, savedLast];
    const formattedAlias = addFieldControl('formattedAlias', otherRawDetails, selectedFormattedDetails);
    (launcher.component as { selectedFlagsLocation?: unknown }).selectedFlagsLocation = {
      pathToFlagsFormGroup: 'root.parent.flags', caseField: flagField
    };

    component.ngOnInit();

    expect(sharedField.value.details).toBe(sharedDetails);
    expect(sharedField.formatted_value.details).toBe(sharedDetails);
    expect(sharedDetails).toHaveLength(1);
    expect(sharedDetails[0]).toBe(savedFirst);
    expect(distinctField.value.details).toBe(rawDetails);
    expect(distinctField.formatted_value.details).toBe(formattedDetails);
    expect(rawDetails.map(row => 'id' in row ? row.id : undefined))
      .toEqual(['saved-first', 'raw-only', '', null, 'saved-last']);
    expect(formattedDetails.map(row => 'id' in row ? row.id : undefined))
      .toEqual(['saved-first', '', 'formatted-only', 'saved-last']);
    expect(rawDetails[1]).toBe(rawOnlySaved);
    expect(rawDetails[2]).toBe(explicitEmptyId);
    expect(rawDetails[3]).toBe(explicitNullId);
    expect(formattedDetails[1]).toBe(formattedEmptyId);
    expect(formattedDetails[2]).toBe(formattedOnlySaved);
    expect(unmatchedRawDetails).toEqual([draft, savedLast]);
    expect(savedFormattedDetails).toEqual([savedLast, formattedEmptyId]);
    expect(ordinaryDetails).toEqual([draft, savedFirst]);
    expect(rawAlias.value.details).toBe(selectedDetails);
    expect(selectedDetails).toHaveLength(2);
    expect(selectedDetails[1]).toBe(activeDraft);
    expect(abandonedFormattedDetails).toEqual([savedLast]);
    expect(formattedAlias.formatted_value.details).toBe(selectedFormattedDetails);
    expect(selectedFormattedDetails).toHaveLength(2);
    expect(selectedFormattedDetails[1]).toBe(activeFormattedDraft);
    expect(otherRawDetails).toEqual([draft, savedLast]);
    expect(component.pathToFlagsFormGroup).toBe('root.parent.flags');
    expect(component.flagForSummaryDisplay).toEqual({ partyName: 'Jordan', flagDetail: { flagCode: 'NEW' } });
  });

  it('displays the selected new flag in legal-representative Request Support context', () => {
    const { component, launcher, launcherField } = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.CREATE_EXTERNAL
    );
    const selectedFlagsLocation = {
      pathToFlagsFormGroup: 'partyFlags',
      caseField: makeField('partyFlags', { type: 'Complex', id: 'Flags' }, {
        partyName: 'Ann Peterson',
        details: [
          { id: 'persisted-flag', value: { name: 'Existing flag' } },
          { value: { name: 'New flag', flagCode: 'NEW' } }
        ]
      })
    };
    (launcher.component as { selectedFlagsLocation?: unknown }).selectedFlagsLocation = selectedFlagsLocation;
    const selectedField = selectedFlagsLocation.caseField;
    const selectedDetails = selectedField.value.details;
    selectedField.formatted_value = { details: selectedDetails };
    component.formGroup.addControl('partyFlags', Object.assign(new FormControl(null), { caseField: selectedField }));
    const formattedOnlySaved = { id: 'saved', value: { name: 'Saved flag' } };
    const formattedOnlyDetails = [{ value: { name: 'Abandoned draft' } }, formattedOnlySaved];
    const formattedOnlyField = makeField('otherFlags', { type: 'Complex', id: 'Flags' }, { details: null });
    formattedOnlyField.formatted_value = { details: formattedOnlyDetails };
    component.formGroup.addControl('otherFlags', Object.assign(new FormControl(null), { caseField: formattedOnlyField }));
    component.formGroup.addControl('ordinaryControlWithoutField', new FormControl(null));

    component.ngOnInit();

    expect(formattedOnlyField.value.details).toBeNull();
    expect(formattedOnlyDetails).toEqual([formattedOnlySaved]);
    expect(selectedField.value.details).toBe(selectedDetails);
    expect(selectedField.formatted_value.details).toBe(selectedDetails);
    expect(selectedDetails).toEqual([
      { id: 'persisted-flag', value: { name: 'Existing flag' } },
      { value: { name: 'New flag', flagCode: 'NEW' } }
    ]);
    expect(component.flagForSummaryDisplay).toEqual({
      partyName: 'Ann Peterson', flagDetail: { name: 'New flag', flagCode: 'NEW' }
    });
    expect(component.pathToFlagsFormGroup).toBe('partyFlags');
    expect(component.displayContextParameter).toBe(CaseFlagDisplayContextParameter.CREATE_EXTERNAL);
    expect(launcherField.display_context_parameter).toBe(CaseFlagDisplayContextParameter.CREATE_EXTERNAL);
  });

  it('uses the selected update flag and overlays the current status and form values', () => {
    const { component, launcher, stateService } = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1
    );
    const selected = { flagDetailDisplay: { flagDetail: { id: 'flag-1', comment: 'original' } } };
    (launcher.component as { selectedFlag?: unknown }).selectedFlag = selected;
    stateService.formGroup = {
      get: vi.fn(() => new FormControl({ flagDetailDisplay: { flagDetail: { id: 'flag-1' } } })),
      value: { status: 'ACTIVE', comment: 'updated' }
    } as unknown as typeof stateService.formGroup;

    component.ngOnInit();

    expect(component.flagForSummaryDisplay.flagDetail).toEqual({
      id: 'flag-1', comment: 'updated', status: CaseFlagStatus.ACTIVE
    });
  });

  it('uses the state service selection when the v2.1 update component has no selected flag', () => {
    const { component, stateService } = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1
    );
    stateService.formGroup = {
      get: vi.fn(() => new FormControl({ flagDetailDisplay: { flagDetail: { id: 'from-state' } } })),
      value: {}
    } as unknown as typeof stateService.formGroup;

    component.ngOnInit();

    expect(component.flagForSummaryDisplay).toMatchObject({ flagDetail: { id: 'from-state' } });
  });

  it('navigates to the case flag form and stores the requested field state', () => {
    const { component, navigate, stateService, route } = makeComponent();

    component.navigateBackToForm(4);

    expect(stateService.fieldStateToNavigate).toBe(4);
    expect(navigate).toHaveBeenCalledWith(['../edit'], { relativeTo: route });
  });

  it('leaves summary display values unset when no flag has been selected', () => {
    const component = new CaseFlagSummaryListComponent({ language: 'en' } as never);
    component.ngOnInit();
    expect(component.flagDescription).toBeUndefined();
    expect(component.summaryListDisplayMode).toBeUndefined();
  });

  it('formats English and Welsh flag descriptions with language-specific fallbacks', () => {
    const flagDetail = {
      name: 'Domestic abuse', name_cy: 'Cam-drin domestig', subTypeValue: 'Threats',
      subTypeValue_cy: 'Bygythiadau', otherDescription: 'Keep this wording',
      otherDescription_cy: 'Cadw hyn', flagComment: 'English comment', flagComment_cy: 'Sylw Cymraeg',
      flagStatusReasonChange: 'Status changed', status: 'Active'
    };
    const english = new CaseFlagSummaryListComponent({ language: 'en' } as never);
    Object.assign(english, {
      displayContextParameter: CaseFlagDisplayContextParameter.CREATE,
      flagForSummaryDisplay: { flagDetail }
    });
    english.ngOnInit();
    expect(english.flagDescription).toBe('Domestic abuse - Keep this wording - Threats');
    expect(english.flagDescriptionWelsh).toBe('Cadw hyn');
    expect(english.flagComments).toBe('English comment');
    expect(english.flagCommentsWelsh).toBe('Sylw Cymraeg');
    expect(english.flagUpdateComments).toBe('Status changed');
    expect(english.flagStatus).toBe('Active');

    const welsh = new CaseFlagSummaryListComponent({ language: 'cy' } as never);
    Object.assign(welsh, {
      displayContextParameter: CaseFlagDisplayContextParameter.CREATE_2_POINT_1,
      flagForSummaryDisplay: { flagDetail: { ...flagDetail, name_cy: '', subTypeValue_cy: '' } }
    });
    welsh.ngOnInit();
    expect(welsh.flagDescription).toBe('Domestic abuse - Keep this wording - Threats');
    expect(welsh.is2Point1Enabled).toBe(true);
    expect(welsh.is2Point1Update).toBe(false);
    expect(welsh.summaryListDisplayMode).toBe(CaseFlagSummaryListDisplayMode.CREATE);
  });

  it('selects summary headers and display modes for every supported flag context', () => {
    const component = new CaseFlagSummaryListComponent({ language: 'en' } as never);
    component.flagForSummaryDisplay = { flagDetail: { name: 'Flag' } } as never;
    const cases = [
      [CaseFlagDisplayContextParameter.CREATE, true, false, false, false],
      [CaseFlagDisplayContextParameter.CREATE_2_POINT_1, true, false, true, false],
      [CaseFlagDisplayContextParameter.CREATE_EXTERNAL, true, true, false, false],
      [CaseFlagDisplayContextParameter.UPDATE, false, false, false, false],
      [CaseFlagDisplayContextParameter.UPDATE_2_POINT_1, false, false, true, true],
      [CaseFlagDisplayContextParameter.UPDATE_EXTERNAL, false, true, false, false],
      ['', false, false, false, false],
      ['unsupported-context', false, false, false, false]
    ] as const;

    for (const [context, creates, external, version2Point1, isVersion2Point1Update] of cases) {
      component.displayContextParameter = context;
      component.ngOnInit();
      expect(component.addUpdateFlagHeaderText).toBe(creates
        ? external ? component.caseFlagCheckYourAnswersPageStep.ADD_FLAG_HEADER_TEXT_EXTERNAL
          : component.caseFlagCheckYourAnswersPageStep.ADD_FLAG_HEADER_TEXT
        : context === CaseFlagDisplayContextParameter.UPDATE || isVersion2Point1Update
          ? component.caseFlagCheckYourAnswersPageStep.UPDATE_FLAG_HEADER_TEXT
          : context === CaseFlagDisplayContextParameter.UPDATE_EXTERNAL
            ? component.caseFlagCheckYourAnswersPageStep.UPDATE_FLAG_HEADER_TEXT_EXTERNAL
            : component.caseFlagCheckYourAnswersPageStep.NONE);
      expect(component.flagTypeHeaderText).toBe(external
        ? component.caseFlagCheckYourAnswersPageStep.FLAG_TYPE_HEADER_TEXT_EXTERNAL
        : creates || isVersion2Point1Update || context === CaseFlagDisplayContextParameter.UPDATE
          ? component.caseFlagCheckYourAnswersPageStep.FLAG_TYPE_HEADER_TEXT
          : component.caseFlagCheckYourAnswersPageStep.NONE);
      expect(component.summaryListDisplayMode).toBe(creates
        ? CaseFlagSummaryListDisplayMode.CREATE : CaseFlagSummaryListDisplayMode.MANAGE);
      expect(component.is2Point1Enabled).toBe(version2Point1);
      expect(component.is2Point1Update).toBe(isVersion2Point1Update);
      expect(component.externalUserUpdate).toBe(context === CaseFlagDisplayContextParameter.UPDATE_EXTERNAL);
    }
  });

  it('selects the newly added flag from a nested location', () => {
    const component = Object.create(ReadCaseFlagFieldComponent.prototype);
    const location = {
      pathToFlagsFormGroup: 'parent.flags',
      caseField: { value: { flags: { partyName: 'Person', details: [{ id: 'existing', value: { status: 'old' } }, { value: { status: 'new' } }] } } }
    };
    expect(component.extractNewFlagToFlagDetailDisplayObject(location)).toEqual({ partyName: 'Person', flagDetail: { status: 'new' } });
  });
});
