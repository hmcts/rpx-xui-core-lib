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

  it('maps the full Toolkit grouped CaseView matrix across nine flag fields and five party groups', () => {
    const { component, launcherField, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const details = (...items: Array<{ id: string; value: Record<string, unknown> }>) => items;
    const modified = '2022-02-13T00:00:00.000';
    const created = '2022-02-11T00:00:00.000';
    const partyDetail = (id: string, value: Record<string, unknown>) => ({ id, value });
    const wheelchair = partyDetail('6e8784ca-d679-4f36-a986-edc6ad255dfa', {
      name: 'Wheelchair access', dateTimeModified: modified, dateTimeCreated: created,
      path: [{ id: null, value: 'Party' }, { id: null, value: 'Reasonable adjustment' }, { id: null, value: 'Mobility support' }],
      hearingRelevant: 'No', flagCode: 'WCA', status: CaseFlagStatus.ACTIVE
    });
    const signLanguage = partyDetail('9a179b7c-50a8-479f-a99b-b191ec8ec192', {
      name: 'Sign language', dateTimeModified: modified, dateTimeCreated: created,
      path: [{ id: null, value: 'Party' }, { id: null, value: 'Reasonable adjustment' }, { id: null, value: 'Language support' }],
      hearingRelevant: 'No', flagCode: 'BSL', status: CaseFlagStatus.INACTIVE
    });
    const directParty = (id: string, groupId: string | undefined, partyName: string, roleOnCase: string,
      ...flagDetails: Array<{ id: string; value: Record<string, unknown> }>): CaseField =>
      makeField(id, { type: 'Complex', id: 'Flags' }, {
        ...(groupId ? { groupId } : {}), partyName, roleOnCase, details: details(...flagDetails)
      });
    const nestedFlag = (id: string) => ({ id, field_type: { type: 'Complex', id: 'Flags' } });
    const groupedWitness = makeField('witness1', {
      type: 'Complex', id: 'Witness', complex_fields: [nestedFlag('PartyFlagsInternal'), nestedFlag('PartyFlagsExternal')]
    }, {
      FirstName: 'Sawit', LastName: 'All',
      PartyFlagsInternal: { groupId: '10f8dc79-363e-4c43-8391-80157b4c6bcb', partyName: 'Sawit All',
        roleOnCase: 'Witness', details: details(partyDetail('1e10472c-1a68-4665-b90a-3bcc6217403f', wheelchair.value)) },
      PartyFlagsExternal: { groupId: '10f8dc79-363e-4c43-8391-80157b4c6bcb', partyName: 'Sawit All',
        roleOnCase: 'Witness', details: details(partyDetail('1c747e0f-9ea3-4c0a-bacf-24b542cefb02', signLanguage.value)) }
    });
    const caseFlag2Details = [
      partyDetail('61160453-647b-4065-a786-9443556055f1', { name: 'Foreign national offender', dateTimeModified: modified, dateTimeCreated: created,
        path: [{ id: null, value: 'Party' }, { id: null, value: 'Security adjustment' }],
        hearingRelevant: 'Yes', flagCode: 'FNO', status: CaseFlagStatus.ACTIVE }),
      partyDetail('0629f5cd-52bc-41ac-a2e0-5da9bbee2068', { name: 'Language interpreter', dateTimeModified: modified, dateTimeCreated: created,
        path: [{ id: null, value: 'Party' }, { id: null, value: 'Reasonable adjustment' }, { id: null, value: 'Language support' }],
        hearingRelevant: 'Yes', flagCode: 'WCA', status: CaseFlagStatus.INACTIVE })
    ];
    const caseLevel = makeField('caseFlags', { type: 'Complex', id: 'Flags' }, {
      details: details(partyDetail('ab4cab59-dec2-4869-8a9c-afa27a6e9be8', { name: 'Other', dateTimeModified: '2022-06-14T01:00:00.000',
        dateTimeCreated: '2022-06-14T00:00:00.000', path: [{ id: null, value: 'Party' }],
        hearingRelevant: 'Yes', flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE }))
    });
    const groupedDetails = (id: string, name: string) => partyDetail(id, {
      name, dateTimeModified: '2023-09-19T01:00:00.000', dateTimeCreated: '2023-09-19T00:00:00.000',
      path: [{ id: null, value: 'Party' }],
      hearingRelevant: 'No', flagCode: 'OT0001', status: CaseFlagStatus.ACTIVE
    });
    const fields = [
      launcherField,
      directParty('CaseFlag1', undefined, 'John Smith', 'Claimant', wheelchair,
        partyDetail('9a179b7c-50a8-479f-a99b-b191ec8ec192', signLanguage.value)),
      directParty('CaseFlag2', undefined, 'Ann Peterson', 'Defendant', ...caseFlag2Details),
      caseLevel,
      groupedWitness,
      directParty('GroupedCaseFlag1a', '00001111', 'Maggie Strait', 'Appellant',
        groupedDetails('5caf3ee8-7895-4e33-a3f2-b97e67fb35eb', 'Other - Group 1 Flag 1')),
      directParty('GroupedCaseFlag1b', '00001111', 'Maggie Strait', 'Appellant',
        groupedDetails('6516b3e2-12f7-40d6-af7b-1c1b1f1e730a', 'Other - Group 1 Flag 2')),
      directParty('GroupedCaseFlag2a', '00002222', 'Barry Ster', 'Plaintiff',
        groupedDetails('407f09e4-84e5-47b2-8269-3fd26a54ca19', 'Other - Group 2 Flag 1')),
      directParty('GroupedCaseFlag2b', '00002222', 'Barry Ster', 'Plaintiff',
        groupedDetails('7a5e67bf-25c3-4b60-a293-541237fb2a39', 'Other - Group 2 Flag 2'))
    ];
    route.snapshot.data.case.tabs = [{ fields }] as never;

    component.ngOnInit();

    expect(component.flagsData.map(({ flags }) => flags.flagsCaseFieldId)).toEqual([
      'CaseFlag1', 'CaseFlag2', 'caseFlags', 'PartyFlagsInternal', 'PartyFlagsExternal',
      'GroupedCaseFlag1a', 'GroupedCaseFlag1b', 'GroupedCaseFlag2a', 'GroupedCaseFlag2b'
    ]);
    expect(Object.fromEntries(component.flagsData.map(({ flags }) => [flags.flagsCaseFieldId, flags.roleOnCase])))
      .toEqual({
        CaseFlag1: 'Claimant',
        CaseFlag2: 'Defendant',
        caseFlags: undefined,
        PartyFlagsInternal: 'Witness',
        PartyFlagsExternal: 'Witness',
        GroupedCaseFlag1a: 'Appellant',
        GroupedCaseFlag1b: 'Appellant',
        GroupedCaseFlag2a: 'Plaintiff',
        GroupedCaseFlag2b: 'Plaintiff'
      });
    expect(component.partyLevelCaseFlagData).toHaveLength(5);
    expect(component.partyLevelCaseFlagData.map(({ flags }) => flags.flagsCaseFieldId)).toEqual([
      'PartyFlagsInternal', 'GroupedCaseFlag1a', 'GroupedCaseFlag2a', 'CaseFlag1', 'CaseFlag2'
    ]);
    expect(component.partyLevelCaseFlagData.some(({ flags }) => flags.flagsCaseFieldId === 'caseFlags')).toBe(false);
    expect(component.caseLevelCaseFlagData.flags.flagsCaseFieldId).toBe('caseFlags');
    const claimantDetails = component.flagsData.find(({ flags }) => flags.flagsCaseFieldId === 'CaseFlag1')?.flags.details;
    expect(claimantDetails?.map(({ name, flagCode, status, hearingRelevant }) => [name, flagCode, status, hearingRelevant]))
      .toEqual([
        ['Wheelchair access', 'WCA', CaseFlagStatus.ACTIVE, false],
        ['Sign language', 'BSL', CaseFlagStatus.INACTIVE, false]
      ]);
    expect(claimantDetails?.map(({ dateTimeCreated, dateTimeModified }) => [dateTimeCreated, dateTimeModified]))
      .toEqual([[new Date(created), new Date(modified)], [new Date(created), new Date(modified)]]);
    const defendantDetails = component.flagsData.find(({ flags }) => flags.flagsCaseFieldId === 'CaseFlag2')?.flags.details;
    expect(defendantDetails?.map(({ name, flagCode, hearingRelevant }) => [name, flagCode, hearingRelevant]))
      .toEqual([
        ['Foreign national offender', 'FNO', true],
        ['Language interpreter', 'WCA', true]
      ]);
    expect([defendantDetails?.[1].dateTimeCreated, defendantDetails?.[1].dateTimeModified])
      .toEqual([new Date(created), new Date(modified)]);
    expect(component.caseLevelCaseFlagData.flags.details.map(({ name, flagCode, hearingRelevant }) =>
      [name, flagCode, hearingRelevant])).toEqual([['Other', 'OT0001', true]]);
    expect(component.caseLevelCaseFlagData.flags.details.map(({ dateTimeCreated, dateTimeModified }) =>
      [dateTimeCreated, dateTimeModified])).toEqual([
        [new Date('2022-06-14T00:00:00.000'), new Date('2022-06-14T01:00:00.000')]
      ]);

    const groupedById = new Map(component.partyLevelCaseFlagData
      .filter(({ flags }) => flags.groupId)
      .map(({ flags }) => [flags.groupId, flags]));
    expect([...groupedById.keys()].sort()).toEqual(['00001111', '00002222', '10f8dc79-363e-4c43-8391-80157b4c6bcb']);
    expect(groupedById.get('10f8dc79-363e-4c43-8391-80157b4c6bcb')?.flagsCaseFieldId).toBe('PartyFlagsInternal');
    expect(groupedById.get('10f8dc79-363e-4c43-8391-80157b4c6bcb')?.partyName).toBe('Sawit All');
    expect(groupedById.get('10f8dc79-363e-4c43-8391-80157b4c6bcb')?.details.map(({ name }) => name))
      .toEqual(['Wheelchair access', 'Sign language']);
    expect(groupedById.get('10f8dc79-363e-4c43-8391-80157b4c6bcb')?.roleOnCase).toBe('Witness');
    expect(groupedById.get('00001111')?.details.map(({ name }) => name))
      .toEqual(['Other - Group 1 Flag 1', 'Other - Group 1 Flag 2']);
    expect(groupedById.get('00001111')?.flagsCaseFieldId).toBe('GroupedCaseFlag1a');
    expect(groupedById.get('00001111')?.partyName).toBe('Maggie Strait');
    expect(groupedById.get('00001111')?.roleOnCase).toBe('Appellant');
    expect(groupedById.get('00002222')?.details.map(({ name }) => name))
      .toEqual(['Other - Group 2 Flag 1', 'Other - Group 2 Flag 2']);
    expect(groupedById.get('00002222')?.flagsCaseFieldId).toBe('GroupedCaseFlag2a');
    expect(groupedById.get('00002222')?.partyName).toBe('Barry Ster');
    expect(groupedById.get('00002222')?.roleOnCase).toBe('Plaintiff');
    expect(component.partyLevelCaseFlagData
      .filter(({ flags }) => !flags.groupId)
      .map(({ flags }) => [flags.flagsCaseFieldId, flags.partyName, flags.roleOnCase])
      .sort()).toEqual([['CaseFlag1', 'John Smith', 'Claimant'], ['CaseFlag2', 'Ann Peterson', 'Defendant']]);
  });

  it('selects the exact Flags fields for the active launcher on one shared CaseView', () => {
    const { component, launcher, route } = makeComponent(PaletteContext.DEFAULT, CaseFlagDisplayContextParameter.UPDATE);
    const launcherOne = makeField('FlagLauncher1', { type: 'FlagLauncher' });
    const launcherTwo = makeField('FlagLauncher2', { type: 'FlagLauncher' });
    for (const field of [launcherOne, launcherTwo]) {
      Object.assign(field, { display_context_parameter: CaseFlagDisplayContextParameter.UPDATE });
    }
    const flagsField = (id: string, partyName: string, roleOnCase: string, detailName: string) =>
      makeField(id, { type: 'Complex', id: 'Flags' }, {
        partyName,
        roleOnCase,
        details: [{ id: `${id}-detail`, value: { name: detailName, flagCode: 'WCA', status: CaseFlagStatus.ACTIVE } }]
      });
    const firstLauncherFlags = [
      flagsField('CaseFlag1', 'John Smith', 'Claimant', 'Wheelchair access'),
      flagsField('CaseFlag2', 'Ann Peterson', 'Defendant', 'Foreign national offender'),
      flagsField('caseFlags', '', '', 'Case level'),
      flagsField('PartyFlagsInternal', 'Sawit All', 'Witness', 'Internal support'),
      flagsField('PartyFlagsExternal', 'Sawit All', 'Witness', 'External support'),
      flagsField('GroupedCaseFlag1a', 'Maggie Strait', 'Appellant', 'Group one A'),
      flagsField('GroupedCaseFlag1b', 'Maggie Strait', 'Appellant', 'Group one B'),
      flagsField('GroupedCaseFlag2a', 'Barry Ster', 'Plaintiff', 'Group two A'),
      flagsField('GroupedCaseFlag2b', 'Barry Ster', 'Plaintiff', 'Group two B')
    ];
    const selectedFlag = flagsField('CaseFlag3', 'Jack Daniels', 'Applicant', 'Wheelchair access');
    route.snapshot.data.case.tabs = [
      { fields: [launcherOne, ...firstLauncherFlags] },
      { fields: [launcherTwo, selectedFlag] }
    ] as never;
    const caseView = route.snapshot.data.case;

    component.caseField = launcherOne;
    launcher.caseField = launcherOne;
    launcher.component = { caseField: launcherOne };
    component.ngOnInit();

    expect(component.flagsData.map(({ flags }) => flags.flagsCaseFieldId)).toEqual([
      'CaseFlag1', 'CaseFlag2', 'caseFlags', 'PartyFlagsInternal', 'PartyFlagsExternal',
      'GroupedCaseFlag1a', 'GroupedCaseFlag1b', 'GroupedCaseFlag2a', 'GroupedCaseFlag2b'
    ]);

    component.caseField = launcherTwo;
    launcher.caseField = launcherTwo;
    launcher.component = { caseField: launcherTwo };
    component.ngOnInit();

    expect(route.snapshot.data.case).toBe(caseView);
    expect(component.flagsData).toHaveLength(1);
    expect(component.flagsData[0].flags.flagsCaseFieldId).toBe('CaseFlag3');
    expect(component.flagsData[0].flags.partyName).toBe('Jack Daniels');
    expect(component.flagsData[0].flags.roleOnCase).toBe('Applicant');
    expect(component.flagsData[0].flags.details.map(({ name }) => name)).toEqual(['Wheelchair access']);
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
    expect(component.partyLevelCaseFlagData[1].flags.details.map(flag => flag.dateTimeCreated)).toEqual([
      new Date('2024-01-01T00:00:00.000Z'),
      new Date('2023-01-01T00:00:00.000Z')
    ]);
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
    const source = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1
    );
    const sourceDetail = {
      name: 'Foreign national offender',
      dateTimeModified: '2022-02-13T00:00:00.000',
      dateTimeCreated: '2022-02-11T00:00:00.000',
      path: [{ id: null as string | null, value: 'Party' }, { id: null as string | null, value: 'Security adjustment' }],
      hearingRelevant: 'Yes', flagCode: 'FNO', status: CaseFlagStatus.ACTIVE
    };
    const sourceSelection = { flagDetailDisplay: {
      partyName: 'Ann Peterson', flagsCaseFieldId: 'CaseFlag2',
      flagDetail: sourceDetail
    } };
    (source.launcher.component as { selectedFlag?: unknown }).selectedFlag = sourceSelection;
    source.component.ngOnInit();
    expect(source.component.flagForSummaryDisplay).toEqual(sourceSelection.flagDetailDisplay);
    expect(source.component.flagForSummaryDisplay.flagDetail).toEqual(sourceDetail);
    expect(source.component.displayContextParameter).toBe(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1);

    const { component, launcher, stateService } = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.UPDATE_2_POINT_1
    );
    const selected = { flagDetailDisplay: {
      partyName: 'Ann Peterson', flagsCaseFieldId: 'CaseFlag2',
      flagDetail: { id: 'flag-1', name: 'Foreign national offender', comment: 'original' }
    } };
    (launcher.component as { selectedFlag?: unknown }).selectedFlag = selected;
    stateService.formGroup = {
      get: vi.fn(() => new FormControl({ flagDetailDisplay: { flagDetail: { id: 'fallback-flag' } } })),
      value: { status: 'ACTIVE', comment: 'updated' }
    } as unknown as typeof stateService.formGroup;

    component.ngOnInit();

    expect(component.flagForSummaryDisplay.flagDetail).toEqual({
      id: 'flag-1', name: 'Foreign national offender', comment: 'updated', status: CaseFlagStatus.ACTIVE
    });
    expect(component.flagForSummaryDisplay.partyName).toBe('Ann Peterson');
    expect(component.flagForSummaryDisplay.flagsCaseFieldId).toBe('CaseFlag2');
    expect(component.displayContextParameter).toBe(CaseFlagDisplayContextParameter.UPDATE_2_POINT_1);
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

  it('leaves a null selected CaseField blank in create context', () => {
    const { component, launcher } = makeComponent(
      PaletteContext.CHECK_YOUR_ANSWER, CaseFlagDisplayContextParameter.CREATE
    );
    (launcher.component as { selectedFlagsLocation?: unknown }).selectedFlagsLocation = {
      pathToFlagsFormGroup: 'partyFlags',
      caseField: makeField('partyFlags', { type: 'Complex', id: 'Flags' }, null)
    };

    component.ngOnInit();

    expect(component.flagForSummaryDisplay).toBeNull();
    expect(component.displayContextParameter).toBe(CaseFlagDisplayContextParameter.CREATE);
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
