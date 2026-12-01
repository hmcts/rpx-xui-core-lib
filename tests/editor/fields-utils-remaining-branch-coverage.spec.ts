import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';

const caseField = (id: string, type: Record<string, unknown>, value?: unknown, label?: string): CaseField =>
  ({ id, label, field_type: type, value } as unknown as CaseField);

describe('FieldsUtils remaining behavior contracts', () => {
  it('reconstructs a dynamic-list value nested in a collection complex row', () => {
    const dynamicList = caseField('choice', { type: 'DynamicList' });
    const row = caseField('row', { type: 'Complex', complex_fields: [dynamicList] });
    const collection = caseField('items', { type: 'Collection', collection_field_type: row.field_type });
    const root = caseField('root', { type: 'Complex', complex_fields: [collection] }, {
      items: [{ value: { choice: { list_items: [{ code: 'urgent', label: 'Urgent' }], value: { code: 'urgent' } } } }]
    });

    FieldsUtils.handleNestedDynamicLists({ case_fields: [root] });

    expect(dynamicList.value).toEqual({ list_items: [{ code: 'urgent', label: 'Urgent' }], value: [{ code: 'urgent' }] });
    expect(dynamicList.formatted_value).toEqual({ list_items: [{ code: 'urgent', label: 'Urgent' }], value: [{ code: 'urgent' }] });
  });

  it('uses current collection form values for money formatting and keeps label text', () => {
    const label = caseField('heading', { type: 'Label' }, undefined, 'Account summary');
    const money = caseField('amounts', { type: 'Collection', collection_field_type: { type: 'MoneyGBP' } }, []);
    const result = new FieldsUtils().mergeLabelCaseFieldsAndFormFields([label, money], {
      amounts: [{ id: 'one', value: 1299 }, { id: 'zero', value: 0 }]
    }) as { heading: string; amounts: Array<{ id: string; value: unknown }> };

    expect(result.heading).toBe('Account summary');
    expect(result.amounts).toEqual([{ id: 'one', value: '£12.99' }, { id: 'zero', value: 0 }]);
  });

  it('counts flags in populated collection details and ignores rows without details', () => {
    const flags = caseField('flags', {
      type: 'Collection', collection_field_type: { type: 'Complex', id: 'Flags', complex_fields: [] }
    }, [
      { id: 'with-details', value: { details: [{ value: { status: 'Inactive' } }, { value: { status: 'Active' } }] } },
      { id: 'without-details', value: {} }
    ]);

    expect(FieldsUtils.countActiveFlagsInCaseField(3, flags)).toBe(4);
  });

  it('recognises supported field shapes and handles absent or empty inputs', () => {
    expect(FieldsUtils.isTranslatable({ type: 'Label' } as never)).toBe(true);
    expect(FieldsUtils.isTranslatable({ type: 'FixedList' } as never)).toBe(true);
    expect(FieldsUtils.isTranslatable({ type: 'Text' } as never)).toBeUndefined();
    expect(FieldsUtils.isObject(null)).toBe(false);
    expect(FieldsUtils.isObject([])).toBe(true);
    expect(FieldsUtils.isNonEmptyObject({})).toBe(false);
    expect(FieldsUtils.isNonEmptyObject({ value: 1 })).toBe(true);
    expect(FieldsUtils.isArray([])).toBe(true);
    expect(FieldsUtils.isNonEmptyArray([])).toBe(false);
    expect(FieldsUtils.isNonEmptyArray([undefined])).toBe(false);
    expect(FieldsUtils.isCollection([{ value: 'case' }])).toBe(true);
    expect(FieldsUtils.isCollection([{ code: 'one' }])).toBe(false);
    expect(FieldsUtils.isCollectionOfSimpleTypes([{ id: 'one', value: 'case' }])).toBe(true);
    expect(FieldsUtils.isCollectionOfSimpleTypes([{ id: 'one', value: { nested: true } }])).toBe(false);
    expect(FieldsUtils.isMultiSelectValue([{ code: 'one' }])).toBe(true);
    expect(FieldsUtils.isMultiSelectValue([{ value: 'case' }])).toBe(false);
    expect(FieldsUtils.areCollectionValuesSimpleFields([{ value: undefined }])).toBe(false);
    expect(FieldsUtils.isFlagsCaseField(null as never)).toBe(false);
    expect(FieldsUtils.isFlagLauncherCaseField(null as never)).toBe(false);
    expect(FieldsUtils.isComponentLauncherCaseField(null as never)).toBe(false);
    expect(FieldsUtils.isCaseFieldOfType(null as never, ['Text'])).toBe(false);
    expect(FieldsUtils.isCaseFieldOfType(caseField('text', { id: 'Text', type: 'Text' }), ['Text'])).toBe(true);
    expect(FieldsUtils.isLinkedCasesCaseField(caseField('LinkedCasesComponentLauncher', { type: 'ComponentLauncher' }))).toBe(true);
    expect(FieldsUtils.containsLinkedCasesCaseField([caseField('LinkedCasesComponentLauncher', { type: 'ComponentLauncher' })])).toBe(true);
    expect(FieldsUtils.containsLinkedCasesCaseField([])).toBe(false);
  });

  it('converts plain fields, retains model instances and builds nested value maps', () => {
    const instance = Object.assign(new CaseField(), { id: 'existing', field_type: { type: 'Text' }, value: 'kept' });
    const converted = FieldsUtils.convertToCaseField({ id: 'plain', field_type: { type: 'Text' }, value: 'converted' });
    const nestedChild = Object.assign(new CaseField(), { id: 'summary', field_type: { type: 'Text' }, value: 'Draft' });
    const nested = Object.assign(new CaseField(), { id: 'details', field_type: { type: 'Complex', complex_fields: [nestedChild] } });

    expect(FieldsUtils.convertToCaseField(instance)).toBe(instance);
    expect(converted).toBeInstanceOf(CaseField);
    expect(converted.value).toBe('converted');
    expect(FieldsUtils.toValuesMap([instance, nested])).toEqual({ existing: 'kept', details: { summary: 'Draft' } });
    expect(FieldsUtils.cloneObject({ one: 1 })).toEqual({ one: 1 });
  });

  it('keeps metadata fields first and attaches field and component references', () => {
    const metadata = caseField('caseId', { type: 'Text' }, 'CASE-1');
    const duplicate = caseField('caseId', { type: 'Text' }, 'tab value');
    const ordinary = caseField('state', { type: 'Text' }, 'Open');
    const fields = FieldsUtils.getCaseFields({ metadataFields: [metadata], tabs: [{ fields: [duplicate, ordinary] }] } as never);
    const control = new FormControl('value') as FormControl & { caseField?: CaseField; component?: object };
    const component = {};

    FieldsUtils.addCaseFieldAndComponentReferences(control, metadata, component as never);

    expect(fields).toEqual([metadata, ordinary]);
    expect(control.caseField).toBe(metadata);
    expect(control.component).toBe(component);
  });

  it('extracts party flags from root, nested complex and collection forms', () => {
    const details = [{ id: 'flag-1', value: {
      name: 'Protection', dateTimeCreated: '2026-01-02T03:04:05Z', dateTimeModified: null as string | null,
      hearingRelevant: 'YES', flagCode: 'PF001', status: 'Active'
    } }];
    const partyFlags = caseField('partyFlags', { id: 'Flags', type: 'Complex', complex_fields: [] }, {
      partyName: 'Alex', roleOnCase: 'Applicant', details, visibility: 'External', groupId: 'group-1'
    });
    const nestedFlags = caseField('flags', { id: 'Flags', type: 'Complex', complex_fields: [] });
    const person = caseField('person', { type: 'Complex', complex_fields: [nestedFlags] }, {
      flags: { partyName: 'Sam', details, visibility: 'Internal' }
    });
    const collectionFlags = caseField('parties', {
      type: 'Collection', collection_field_type: { id: 'Flags', type: 'Complex', complex_fields: [] }
    }, [{ id: 'row-1', value: { partyName: 'Jo', details, visibility: 'External' } }]);

    const flags = FieldsUtils.extractFlagsDataFromCaseField([], partyFlags, 'partyFlags', partyFlags);
    FieldsUtils.extractFlagsDataFromCaseField(flags, person, 'person', person);
    FieldsUtils.extractFlagsDataFromCaseField(flags, collectionFlags, 'parties', collectionFlags);

    expect(flags.map(flag => flag.pathToFlagsFormGroup)).toEqual(['partyFlags', 'person.flags', 'parties.0.value']);
    expect(flags.map(flag => flag.flags.partyName)).toEqual(['Alex', 'Sam', 'Jo']);
    expect(flags[0].flags.details?.[0]).toMatchObject({ name: 'Protection', hearingRelevant: true, flagCode: 'PF001', id: 'flag-1' });
    expect(flags[0].flags.details?.[0].dateTimeCreated).toBeInstanceOf(Date);
    expect(flags[0].flags.details?.[0].dateTimeModified).toBeNull();
  });

  it('counts active flags through nested complex values and collection complex rows', () => {
    const flags = caseField('flags', { id: 'Flags', type: 'Complex', complex_fields: [] });
    const nested = caseField('details', { type: 'Complex', complex_fields: [flags] }, {
      flags: { details: [{ value: { status: 'Active' } }, { value: { status: 'Inactive' } }] }
    });
    const collection = caseField('rows', {
      type: 'Collection', collection_field_type: {
        type: 'Complex', complex_fields: [caseField('nestedFlags', { id: 'Flags', type: 'Complex', complex_fields: [] })]
      }
    }, [{ id: 'row-1', value: { nestedFlags: { details: [{ value: { status: 'Active' } }] } } }]);

    expect(FieldsUtils.countActiveFlagsInCaseField(2, nested)).toBe(3);
    expect(FieldsUtils.countActiveFlagsInCaseField(0, collection)).toBe(1);
  });

  it('returns the existing validation message for each flag launcher action and an empty fallback', () => {
    const messages = [
      ['#ARGUMENT(CREATE)', 'Please select Next to complete the creation of the case flag'],
      ['#ARGUMENT(CREATE,VERSION2.1)', 'Please select Next to complete the creation of the case flag'],
      ['#ARGUMENT(CREATE,EXTERNAL)', 'Please select Next to complete the creation of the support request'],
      ['#ARGUMENT(UPDATE)', 'Please select Next to complete the update of the selected case flag'],
      ['#ARGUMENT(UPDATE,VERSION2.1)', 'Please select Next to complete the update of the selected case flag'],
      ['#ARGUMENT(UPDATE,EXTERNAL)', 'Please select Next to complete the update of the selected support request'],
      ['unknown', '']
    ];
    for (const [display_context_parameter, expected] of messages) {
      expect(FieldsUtils.getValidationErrorMessageForFlagLauncherCaseField({ display_context_parameter } as never)).toBe(expected);
    }
  });

  it('visits FormArray, FormGroup and FormControl nodes with their matching callback', () => {
    const utils = new FieldsUtils();
    const array = new FormArray([new FormControl('one')]);
    const group = new FormGroup({ value: new FormControl('two') });
    const control = new FormControl('three');
    const visited: string[] = [];
    utils.controlIterator(array,
      value => visited.push(value === array ? 'array' : 'wrong-array'),
      value => visited.push(value === group ? 'group' : 'wrong-group'),
      value => visited.push(value === control ? 'control' : 'wrong-control'));
    utils.controlIterator(group,
      value => visited.push(value === array ? 'array' : 'wrong-array'),
      value => visited.push(value === group ? 'group' : 'wrong-group'),
      value => visited.push(value === control ? 'control' : 'wrong-control'));
    utils.controlIterator(control,
      value => visited.push(value === array ? 'array' : 'wrong-array'),
      value => visited.push(value === group ? 'group' : 'wrong-group'),
      value => visited.push(value === control ? 'control' : 'wrong-control'));

    expect(visited).toEqual(['array', 'group', 'control']);
  });

  it('merges list labels, multiselect labels, dates and complex collection values', () => {
    const list = caseField('priority', { type: 'FixedList', fixed_list_items: [{ code: 'high', label: 'High' }] }, 'high');
    const multi = caseField('teams', { type: 'MultiSelectList', fixed_list_items: [
      { code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }
    ] }, ['a', 'missing']);
    const date = caseField('hearingDate', { type: 'Date' }, '2026-02-03');
    const amount = caseField('amount', { type: 'MoneyGBP' }, 1250);
    const nested = caseField('details', { type: 'Complex', complex_fields: [amount] }, { amount: 2500 });
    const rowTags = caseField('rowTags', { type: 'MultiSelectList', fixed_list_items: [
      { code: 'xui', label: 'XUI' }
    ] });
    const rows = caseField('rows', { type: 'Collection', collection_field_type: {
      type: 'Complex', complex_fields: [rowTags]
    } }, [{ id: 'one', value: { rowTags: ['xui'] } }]);
    const dateRows = caseField('dateRows', { type: 'Collection', collection_field_type: { type: 'Date' } }, [
      { id: 'date', value: '2026-02-03' }
    ]);
    const result = new FieldsUtils().mergeLabelCaseFieldsAndFormFields([list, multi, date, nested, rows, dateRows], {}) as Record<string, unknown>;

    expect(result.priority).toBe('High');
    expect(result['teams---LABEL']).toEqual(['Alpha', '']);
    expect(result.hearingDate).toContain('Feb 2026');
    expect((result.details as Record<string, unknown>).amount).toContain('25.00');
    expect((result.rows as Array<{ value: Record<string, string[]> }>)[0].value['rowTags---LABEL']).toEqual(['XUI']);
    expect((result.dateRows as Array<{ value: string }>)[0].value).toContain('Feb 2026');
  });

  it('finds user task context and returns null for absent or malformed data', () => {
    const task = { task_data: { id: 'task-1' } };
    expect(FieldsUtils.getUserTaskFromClientContext(JSON.stringify({ client_context: { user_task: task } }))).toEqual(task);
    expect(FieldsUtils.getUserTaskFromClientContext(JSON.stringify({ client_context: {} }))).toBeNull();
    expect(FieldsUtils.getUserTaskFromClientContext('{')).toBeNull();
  });
});
