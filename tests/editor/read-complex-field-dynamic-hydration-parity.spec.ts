import { describe, expect, it } from 'vitest';

export const registered = true;
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadComplexFieldComponent } from '../../projects/core-lib/case/read-fields/lib/shared/components/palette/complex/read-complex-field.component';

describe('Toolkit ReadComplexField dynamic-list hydration parity', () => {
  it('copies parent list items and selected values into dynamic complex children', () => {
    type DynamicListValue = {
      list_items: Array<string | { code: string; label: string }>;
      value: string | { code: string; label: string };
    };
    type ComplexFieldValues = {
      DynamicListWithValue: DynamicListValue;
      DynamicListWithCode: DynamicListValue;
      DynamicListWithNoCaseFieldValue: null;
    };

    const values: ComplexFieldValues = {
      DynamicListWithValue: {
        list_items: ['One', 'Two'],
        value: 'One'
      },
      DynamicListWithCode: {
        list_items: [
          { code: '1', label: 'One' },
          { code: '2', label: 'Two' }
        ],
        value: { code: '1', label: 'One' }
      },
      DynamicListWithNoCaseFieldValue: null
    };
    const child = (id: string) => ({ id, isDynamic: () => true }) as unknown as CaseField;
    const withValue = child('DynamicListWithValue');
    const withCode = child('DynamicListWithCode');
    const withoutValue = child('DynamicListWithNoCaseFieldValue');
    const parent = {
      value: values,
      field_type: { complex_fields: [withValue, withCode, withoutValue] }
    } as unknown as CaseField;

    const component = new ReadComplexFieldComponent();
    component.caseField = parent;
    component.ngOnInit();

    expect(withValue.parent).toBe(parent);
    expect(withValue.list_items).toEqual(values.DynamicListWithValue.list_items);
    expect(withValue.value).toEqual({
      list_items: values.DynamicListWithValue.list_items,
      value: 'One'
    });

    expect(withCode.parent).toBe(parent);
    expect(withCode.list_items).toEqual(values.DynamicListWithCode.list_items);
    expect(withCode.value).toEqual({
      list_items: values.DynamicListWithCode.list_items,
      value: '1'
    });

    expect(withoutValue.parent).toBe(parent);
    expect(withoutValue.list_items).toBeUndefined();
    expect(withoutValue.value).toEqual({ list_items: undefined, value: undefined });
  });
});
