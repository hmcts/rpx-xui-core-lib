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

  it('hydrates a direct complex-field DynamicMultiSelectList from its parent case value', () => {
    const options = [
      { code: '123', label: 'John Doe' },
      { code: '456', label: 'Jane Doe' },
      { code: '789', label: 'Peter Piper' },
      { code: '192', label: 'Peter Pan' }
    ];
    const recipient = caseField('externalMessageWhoToSendTo', 'DynamicMultiSelectList');
    const root = caseField('sendMessageObject', 'Complex', [recipient]);
    root._value = {
      externalMessageWhoToSendTo: { value: null, list_items: options }
    };

    const result = new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);
    const updatedField = result.find(field => field.id === 'sendMessageObject');
    const updatedRecipient = updatedField.field_type.complex_fields.find(
      field => field.id === 'externalMessageWhoToSendTo'
    );

    expect(updatedRecipient.list_items).toEqual(options);
  });

  it('hydrates a deeply nested DynamicMultiSelectList from its parent case value', () => {
    const { root } = nestedField('DynamicMultiSelectList');
    const options = ['nestedItem1', 'nestedItem2'];
    root._value = { middle: { choice: { list_items: options } } };

    const result = new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);
    const updatedLeaf = result[0].field_type.complex_fields[0].field_type.complex_fields[0];

    expect(updatedLeaf.list_items).toEqual(options);
  });

  it('does not hydrate list items for a deeply nested FixedList', () => {
    const { root, leaf } = nestedField('FixedList');

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(leaf.list_items).toBeUndefined();
  });

  it('preserves empty nested DynamicMultiSelectList options from the parent case value', () => {
    const choice = caseField('choice', 'DynamicMultiSelectList');
    expect(choice.list_items).toEqual([]);
    choice._list_items = undefined;
    expect(choice.list_items).toBeUndefined();
    const root = caseField('root', 'Complex', [choice]);
    root._value = { choice: { list_items: [] } };

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(choice.list_items).toEqual([]);
  });

  it('leaves a complex field unchanged when it contains no DynamicMultiSelectList', () => {
    const fixed = caseField('status', 'FixedRadioList');
    const root = caseField('root', 'Complex', [fixed]);
    root._value = { status: { list_items: [{ code: 'OPEN', label: 'Open' }] } };

    const result = new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(result[0]).not.toBeNull();
    expect(result[0].field_type.complex_fields.map(field => field.id)).toEqual(['status']);
    expect(fixed.list_items).toBeUndefined();
  });

  it('does not hydrate hidden nested DynamicMultiSelectList options', () => {
    const choice = caseField('choice', 'DynamicMultiSelectList');
    choice.display_context = 'HIDDEN';
    choice._list_items = undefined;
    const root = caseField('root', 'Complex', [choice]);
    root._value = { choice: { list_items: [{ code: 'A', label: 'Alpha' }] } };

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(choice.list_items).toBeUndefined();
  });

  it('does not hydrate options for nested MultiSelectList fields', () => {
    const choice = caseField('choice', 'MultiSelectList');
    const root = caseField('root', 'Complex', [choice]);
    root._value = { choice: { list_items: [{ code: 'A', label: 'Alpha' }] } };

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(choice.list_items).toBeUndefined();
  });

  it('replaces null nested DynamicMultiSelectList options from the parent case value', () => {
    const choice = caseField('choice', 'DynamicMultiSelectList');
    choice._list_items = null;
    expect(choice.list_items).toBeNull();
    const root = caseField('root', 'Complex', [choice]);
    const options = [{ code: 'A', label: 'Alpha' }];
    root._value = { choice: { list_items: options } };

    new FieldTypeSanitiser().ensureDynamicMultiSelectListPopulated([root]);

    expect(choice.list_items).toEqual(options);
  });
});
