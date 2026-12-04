import { plainToClassFromExist } from 'class-transformer';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

function caseField(type: FieldType['type'], displayContext: string | null = 'MANDATORY'): CaseField {
  return Object.assign(new CaseField(), {
    id: 'field',
    display_context: displayContext as string,
    field_type: Object.assign(new FieldType(), { id: type, type })
  });
}

describe('CaseField model Toolkit compatibility', () => {
  afterEach(() => vi.restoreAllMocks());

  it('builds the hierarchical ID for a root field', () => {
    const field = caseField('Text');
    field.id = 'root';

    expect(field.getHierachicalId()).toBe('root');
  });

  it('builds a child-to-grandparent hierarchical ID', () => {
    const grandparent = caseField('Complex');
    grandparent.id = 'grandparent';
    const parent = caseField('Complex');
    parent.id = 'parent';
    parent.parent = grandparent;
    const field = caseField('Text');
    field.id = 'child';
    field.parent = parent;

    expect(field.getHierachicalId()).toBe('child_parent_grandparent');
  });

  it('returns the current field ID instead of recursing indefinitely through a circular parent chain', () => {
    const first = caseField('Complex');
    first.id = 'first';
    const second = caseField('Complex');
    second.id = 'second';
    first.parent = second;
    second.parent = first;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(first.getHierachicalId()).toBe('first');
    expect(error).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({
      level: 'error',
      message: 'Path too long, possible circular reference in case field hierarchy.'
    }));
  });

  it('retains CCD display context parameters when hydrating a CaseField definition', () => {
    const hydrated = plainToClassFromExist(new CaseField(), {
      id: 'assignedStaff',
      field_type: { id: 'Text', type: 'Text' },
      display_context_parameter: '#ARGUMENT(CATEGORY-ADMIN,CATEGORY-CTSC)'
    });

    expect(hydrated.field_type).toBeInstanceOf(FieldType);
    expect(hydrated.display_context_parameter).toBe('#ARGUMENT(CATEGORY-ADMIN,CATEGORY-CTSC)');
  });

  it('normalizes a raw DynamicList value without an option wrapper to null', () => {
    const field = caseField('DynamicList');

    expect(field.value).toBeUndefined();
    expect(field.list_items).toEqual([]);
    field.value = 'not-an-option';
    expect(field.value).toBeNull();
    expect(field.list_items).toEqual([]);
  });

  it('normalizes a raw DynamicMultiSelectList value without an option wrapper to null', () => {
    const field = caseField('DynamicMultiSelectList');

    expect(field.value).toBeUndefined();
    expect(field.list_items).toEqual([]);
    field.value = 'not-an-option';
    expect(field.value).toBeNull();
    expect(field.list_items).toEqual([]);
  });

  it('preserves ordinary Text values and does not expose fixed-list options', () => {
    const field = caseField('Text');
    const objectValue = { value: 'Ali', source: 'definition' };

    expect(field.value).toBeUndefined();
    field.value = 'Ali';
    expect(field.value).toBe('Ali');
    field.value = objectValue;
    expect(field.value).toBe(objectValue);
    expect(field.list_items).toBeUndefined();
  });

  it('classifies display contexts case-insensitively and rejects unset or unrelated values', () => {
    const cases: Array<[string | null, boolean, boolean, boolean]> = [
      ['Readonly', true, false, false],
      ['OPTIONAL', false, true, false],
      ['Mandatory', false, false, true],
      ['UNKNOWN', false, false, false],
      [null, false, false, false],
      ['', false, false, false]
    ];

    for (const [context, readonly, optional, mandatory] of cases) {
      const field = caseField('Text', context);
      expect([field.isReadonly(), field.isOptional(), field.isMandatory()], String(context))
        .toEqual([readonly, optional, mandatory]);
    }
  });

  it('distinguishes Complex and Collection types from ordinary fields', () => {
    const cases: Array<[FieldType['type'], boolean, boolean]> = [
      ['Complex', true, false],
      ['Collection', false, true],
      ['Text', false, false]
    ];

    for (const [type, complex, collection] of cases) {
      const field = caseField(type);
      expect([field.isComplex(), field.isCollection()], type).toEqual([complex, collection]);
    }
  });

  it('enables complex display only for readonly Complex and Collection fields', () => {
    const cases: Array<[FieldType['type'], string | null, boolean]> = [
      ['Complex', 'READONLY', true],
      ['Collection', 'readonly', true],
      ['Complex', 'MANDATORY', false],
      ['Collection', 'OPTIONAL', false],
      ['Text', 'READONLY', false]
    ];

    for (const [type, context, expected] of cases) {
      expect(caseField(type, context).isComplexDisplay(), `${type}/${context}`).toBe(expected);
    }
  });

  it('enables complex entry only for editable Complex and Collection fields', () => {
    const cases: Array<[FieldType['type'], string | null, boolean]> = [
      ['Complex', 'MANDATORY', true],
      ['Collection', 'OPTIONAL', true],
      ['Complex', 'READONLY', false],
      ['Collection', null, false],
      ['Text', 'OPTIONAL', false]
    ];

    for (const [type, context, expected] of cases) {
      expect(caseField(type, context).isComplexEntry(), `${type}/${context}`).toBe(expected);
    }
  });

  it('extracts the first date display format from a mixed CCD parameter list', () => {
    const field = caseField('Date', 'READONLY');
    field.display_context_parameter = 'foo, #ARGUMENT(CATEGORY-ADMIN), #DATETIMEDISPLAY(DDMMYY), #DATETIMEDISPLAY(YYYY)';

    expect(field.dateTimeDisplayFormat).toBe('DDMMYY');
  });

  it('extracts the first date entry format from a mixed CCD parameter list', () => {
    const field = caseField('Date', 'MANDATORY');
    field.display_context_parameter = 'foo, #DATETIMEDISPLAY(DDMMYY), #DATETIMEENTRY(DD/MM/YYYY), #DATETIMEENTRY(YYYY)';

    expect(field.dateTimeEntryFormat).toBe('DD/MM/YYYY');
  });

  it('returns null for absent, empty or empty-bracket date format parameters', () => {
    const field = caseField('Date');
    for (const parameters of [null, undefined, '']) {
      field.display_context_parameter = parameters as string;
      expect(field.dateTimeDisplayFormat).toBeNull();
    }
    field.display_context_parameter = '#DATETIMEDISPLAY()';
    expect(field.dateTimeDisplayFormat).toBeNull();
    field.display_context_parameter = '#DATETIMEENTRY()';
    expect(field.dateTimeEntryFormat).toBeNull();
  });

  it('initializes dynamic options and replaces them when a longer list arrives', () => {
    const field = caseField('DynamicMultiSelectList');
    const first = [{ code: 'A', label: 'Alpha' }];
    const longer = [...first, { code: 'B', label: 'Beta' }];

    expect(field.list_items).toEqual([]);
    field.list_items = first;
    expect(field.list_items).toEqual(first);
    field.list_items = longer;
    expect(field.list_items).toEqual(longer);
  });

  it('does not replace a longer dynamic option list with shorter, null or undefined data', () => {
    const field = caseField('DynamicMultiSelectList');
    const options = [{ code: 'A', label: 'Alpha' }, { code: 'B', label: 'Beta' }];
    field.list_items = options;

    field.list_items = [{ code: 'A', label: 'Updated alpha' }];
    expect(field.list_items).toEqual(options);
    field.list_items = null;
    expect(field.list_items).toEqual(options);
    field.list_items = undefined;
    expect(field.list_items).toEqual(options);
  });
});
