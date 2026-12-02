import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';

const field = (id: string, fieldType: Record<string, unknown>, value?: unknown): CaseField =>
  ({ id, field_type: fieldType, value } as unknown as CaseField);

describe('FieldsUtils nested flag collection contracts', () => {
  it('maps flag values held by a parent complex field to indexed form paths', () => {
    const partyFlags = field('partyFlags', {
      type: 'Collection',
      collection_field_type: { id: 'Flags', type: 'Complex', complex_fields: [] }
    });
    const parent = field('caseDetails', { type: 'Complex', complex_fields: [partyFlags] }, {
      partyFlags: [
        {
          id: 'party-one',
          value: {
            partyName: 'Alex Applicant',
            roleOnCase: 'Applicant',
            visibility: 'External',
            details: [
              { id: 'flag-yes', value: { flagCode: 'SUPPORT', hearingRelevant: 'YES' } },
              { id: 'flag-no', value: { flagCode: 'LANGUAGE', hearingRelevant: 'No' } }
            ]
          }
        },
        { id: 'party-two', value: { partyName: 'Sam Respondent', roleOnCase: 'Respondent', details: [] } }
      ]
    });

    const result = FieldsUtils.extractFlagsDataFromCaseField([], parent, 'caseDetails', parent);

    expect(result.map(({ pathToFlagsFormGroup }) => pathToFlagsFormGroup)).toEqual([
      'caseDetails.0.value',
      'caseDetails.1.value'
    ]);
    expect(result.map(({ caseField }) => caseField)).toEqual([parent, parent]);
    expect(result.map(({ flags }) => flags.partyName)).toEqual(['Alex Applicant', 'Sam Respondent']);
    expect(result[0].flags.details).toMatchObject([
      { flagCode: 'SUPPORT', hearingRelevant: true, id: 'flag-yes' },
      { flagCode: 'LANGUAGE', hearingRelevant: false, id: 'flag-no' }
    ]);
  });

  it('extracts nested flag values from each complex collection row', () => {
    const nestedFlags = field('flags', {
      id: 'Flags',
      type: 'Complex',
      complex_fields: []
    });
    const rows = field('parties', {
      type: 'Collection',
      collection_field_type: { type: 'Complex', complex_fields: [nestedFlags] }
    }, [
      { id: 'row-one', value: { flags: { partyName: 'Taylor', details: [], visibility: 'External' } } },
      { id: 'row-two', value: { flags: { partyName: 'Morgan', details: [], visibility: 'Internal' } } }
    ]);

    const result = FieldsUtils.extractFlagsDataFromCaseField([], rows, 'parties', rows);

    expect(result.map(({ pathToFlagsFormGroup }) => pathToFlagsFormGroup)).toEqual([
      'parties.0.value.flags',
      'parties.1.value.flags'
    ]);
    expect(result.map(({ caseField }) => caseField)).toEqual([rows, rows]);
    expect(result.map(({ flags }) => flags.partyName)).toEqual(['Taylor', 'Morgan']);
  });

  it('counts active flags from a collection value stored on its parent complex field', () => {
    const partyFlags = field('partyFlags', {
      type: 'Collection',
      collection_field_type: { id: 'Flags', type: 'Complex', complex_fields: [] }
    });
    const parent = field('caseDetails', { type: 'Complex', complex_fields: [partyFlags] }, {
      partyFlags: [
        { id: 'party-one', value: { details: [{ value: { status: 'Active' } }, { value: { status: 'Inactive' } }] } },
        { id: 'party-two', value: { details: [{ value: { status: 'Active' } }] } }
      ]
    });

    expect(FieldsUtils.countActiveFlagsInCaseField(2, parent)).toBe(4);
  });
});
