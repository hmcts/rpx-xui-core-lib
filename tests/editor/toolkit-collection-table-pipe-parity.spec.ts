import { describe, expect, it } from 'vitest';
import type { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CcdCollectionTableCaseFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

const caseField = {
  id: 'Hearing',
  label: 'Hearing',
  field_type: {
    id: 'Hearing',
    type: 'Complex',
    complex_fields: [
      { id: 'AddressLine1', label: 'Line 1', value: null, field_type: { id: 'Text', type: 'Text' } },
      { id: 'AddressLine5', label: 'Line 2', value: null, field_type: { id: 'Text', type: 'Text' } },
      { id: 'AddressLine4', label: 'Line 3', value: null, field_type: { id: 'Text', type: 'Text' } },
      { id: 'AddressLine3', label: 'Line 2', value: null, field_type: { id: 'Text', type: 'Text' } },
      { id: 'AddressLine2', label: 'Line 3', value: null, field_type: { id: 'Text', type: 'Text' } }
    ]
  }
} as unknown as CaseField;

const tableRows = [{
  key: 'hearingShowDetails',
  value: {
    caseField: {
      id: 'hearingShowDetails',
      label: 'Show Hearing Details',
      field_type: { id: 'YesOrNo', type: 'YesOrNo' }
    },
    label: 'Show Hearing Details',
    type: { type: 'YesOrNo' }
  }
}];

describe('Toolkit collection-table case-fields pipe parity', () => {
  it('projects the single row field into a Complex case field', () => {
    const result = new CcdCollectionTableCaseFieldsFilterPipe().transform(tableRows, caseField, {});

    expect(result.field_type.complex_fields).toHaveLength(1);
    expect(result.field_type.complex_fields[0]).toMatchObject({ id: 'hearingShowDetails', type: 'YesOrNo' });
    expect(result.id).toBe('Hearing');
    expect(result.field_type.type).toBe('Complex');
  });

  it('projects no rows as an empty Complex case field', () => {
    const result = new CcdCollectionTableCaseFieldsFilterPipe().transform([], caseField, {});

    expect(result.field_type.complex_fields).toHaveLength(0);
    expect(result.id).toBe('Hearing');
    expect(result.field_type.type).toBe('Complex');
  });

  it('preserves supplied case-field values', () => {
    const value = {
      AddressLine1: 'AAFlat 10',
      AddressLine2: 111,
      AddressLine3: 444,
      AddressLine4: 666
    };
    const result = new CcdCollectionTableCaseFieldsFilterPipe().transform(tableRows, caseField, value);

    expect(result.field_type.complex_fields).toHaveLength(1);
    expect(result.id).toBe('Hearing');
    expect(result.value).toEqual(value);
  });

  it('creates an empty Complex field when no parent CaseField is supplied', () => {
    const result = new CcdCollectionTableCaseFieldsFilterPipe().transform([], null as unknown as CaseField, {});

    expect(result.field_type.complex_fields).toHaveLength(0);
    expect(result.field_type.type).toBe('Complex');
    expect(result.id).toBe('');
    expect(result.label).toBe('');
  });
});
