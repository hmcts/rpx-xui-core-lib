import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';

const field = (id: string, type: Record<string, unknown>, value?: unknown, label?: string): CaseField =>
  ({ id, label, field_type: type, value } as unknown as CaseField);

describe('FieldsUtils public edge contracts', () => {
  it('keeps current form values when merging labels and maps unknown list codes to an empty label', () => {
    const priority = field('priority', {
      type: 'FixedList', fixed_list_items: [{ code: 'urgent', label: 'Urgent' }]
    }, 'urgent');
    const teams = field('teams', {
      type: 'MultiSelectList', fixed_list_items: [{ code: 'family', label: 'Family' }]
    }, ['family']);

    const result = new FieldsUtils().mergeLabelCaseFieldsAndFormFields([priority, teams], {
      priority: 'retired-code',
      teams: ['retired-code']
    }) as Record<string, unknown>;

    expect(result.priority).toBe('');
    expect(result.teams).toEqual(['retired-code']);
    expect(result['teams---LABEL']).toEqual(['']);
  });

  it('includes the initially empty case-level flags field and maps negative hearing relevance', () => {
    const caseFlags = field('caseFlags', { type: 'Complex', id: 'Flags', complex_fields: [] }, {});
    const partyFlags = field('partyFlags', { type: 'Complex', id: 'Flags', complex_fields: [] });
    const root = field('case', { type: 'Complex', complex_fields: [partyFlags] }, {
      partyFlags: {
        partyName: 'Morgan',
        details: [{ id: 'detail-1', value: {
          dateTimeCreated: '', dateTimeModified: '2026-02-03T04:05:06Z', hearingRelevant: 'NO', code: 'PF001'
        } }]
      }
    });

    const result = FieldsUtils.extractFlagsDataFromCaseField([], caseFlags, 'caseFlags', caseFlags);
    FieldsUtils.extractFlagsDataFromCaseField(result, root, 'case', root);

    expect(result).toHaveLength(2);
    expect(result[0].flags).toMatchObject({ flagsCaseFieldId: 'caseFlags', partyName: undefined, details: null });
    expect(result[1].flags.details?.[0]).toMatchObject({
      hearingRelevant: false,
      dateTimeCreated: null,
      code: 'PF001',
      id: 'detail-1'
    });
    expect(result[1].flags.details?.[0].dateTimeModified).toBeInstanceOf(Date);
  });

  it('leaves a dynamic list unchanged when its key is absent from the case value', () => {
    const dynamicList = field('decision', { type: 'DynamicList' }, { list_items: [{ code: 'keep' }], value: 'keep' });
    const root = field('details', { type: 'Complex', complex_fields: [dynamicList] }, { otherField: 'present' });
    const body = { case_fields: [root] };

    expect(FieldsUtils.handleNestedDynamicLists(body)).toBe(body);
    expect(dynamicList.value).toEqual({ list_items: [{ code: 'keep' }], value: 'keep' });
  });
});
