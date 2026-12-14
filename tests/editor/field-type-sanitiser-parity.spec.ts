import { describe, expect, it } from 'vitest';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldTypeSanitiser } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

function caseField(id: string, type: FieldType['type'], complexFields: CaseField[] = []): CaseField {
  return Object.assign(new CaseField(), {
    id,
    display_context: 'OPTIONAL',
    field_type: Object.assign(new FieldType(), { type, complex_fields: complexFields })
  });
}

function nestedField(type: FieldType['type']): { root: CaseField; leaf: CaseField } {
  const leaf = caseField('choice', type);
  const middle = caseField('middle', 'Complex', [leaf]);
  const root = caseField('root', 'Complex', [middle]);
  root._value = { middle: { choice: { list_items: [{ code: 'A', label: 'Alpha' }] } } };
  return { root, leaf };
}

describe('FieldTypeSanitiser pinned Toolkit parity', () => {
  it('converts a matching scalar DynamicList code to its selected option and complete options', () => {
    const field = caseField('dynamicList', 'DynamicList');
    const options = [{ code: 'F', label: 'Female' }, { code: 'M', label: 'Male' }];
    field.value = { value: { code: 'F', label: 'Female' }, list_items: options };
    const data: Record<string, unknown> = { dynamicList: 'M' };

    new FieldTypeSanitiser().sanitiseLists([field], data);

    expect(data.dynamicList).toEqual({ value: options[1], list_items: options });
  });

  it('hydrates list items for a deeply nested DynamicList from the parent case value', () => {
    const { root, leaf } = nestedField('DynamicList');

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(leaf.list_items).toEqual([{ code: 'A', label: 'Alpha' }]);
  });

  it('hydrates list items for a deeply nested DynamicRadioList from the parent case value', () => {
    const { root, leaf } = nestedField('DynamicRadioList');

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(leaf.list_items).toEqual([{ code: 'A', label: 'Alpha' }]);
  });

  it('does not hydrate list items for a deeply nested FixedList', () => {
    const { root, leaf } = nestedField('FixedList');

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(leaf.list_items).toBeUndefined();
  });
});
