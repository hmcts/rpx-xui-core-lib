import { describe, expect, it } from 'vitest';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadFieldsFilterPipe as CoreReadFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { FieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/fields-filter.pipe';
import { ReadFieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-read-fields-filter.pipe';

export const registered = true;

describe('Read field filtering migration contract', () => {
  it('keeps populated fields and labels while filtering empty values', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), { id, label, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', { populated: 'value', empty: '' });
    parent.field_type.complex_fields = [field('populated', 'Text', null), field('empty', 'Text', null), field('label', 'Label', null, 'Heading')];
    expect(new ReadFieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['populated', 'label']);
  });
  it('reads the selected collection entry without using a neighbouring entry', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), { id, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', [{ value: { name: 'First' } }, { value: { name: 'Second' } }]);
    parent.field_type.complex_fields = [field('name', 'Text', null)];
    const result = new FieldsFilterPipe().transform(parent, false, 1);
    expect(result.length).toBe(1);
    expect(result[0].value).toBe('Second');
  });

  it('Core read field pipe rejects missing complex input and can retain empty child fields', () => {
    const pipe = new CoreReadFieldsFilterPipe();
    const empty = Object.assign(new CaseField(), {
      id: 'empty', field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }), value: null
    });

    expect(pipe.transform(null as unknown as CaseField)).toEqual([]);
    expect(pipe.transform({} as CaseField)).toEqual([]);
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [empty] })
    });
    expect(pipe.transform(parent)).toEqual([]);
    expect(pipe.transform(parent, true).map(item => item.id)).toEqual(['empty']);
  });

  it('Core read field pipe hydrates parent values and retains labels and always-null fields', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), {
      id, label, value, field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const populated = field('name', 'Text', null);
    const empty = field('empty', 'Text', null);
    const heading = field('heading', 'Label', null, 'Details');
    const nullViewer = field('payments', 'CasePaymentHistoryViewer', null);
    const parent = field('parent', 'Complex', { name: 'Ada', empty: '' });
    parent.field_type.complex_fields = [populated, empty, heading, nullViewer];
    const inputField = parent.field_type.complex_fields[0];

    const result = new CoreReadFieldsFilterPipe().transform(parent);

    expect(result.map(item => item.id)).toEqual(['name', 'heading', 'payments']);
    expect(result[0].value).toBe('Ada');
    expect(inputField.value).toBeNull();
  });

  it('Core read field pipe selects values from the requested collection row', () => {
    const child = Object.assign(new CaseField(), {
      id: 'name', value: null, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'rows', value: [{ value: { name: 'First' } }, { value: { name: 'Second' } }],
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [child] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent, false, 1).map(item => item.value)).toEqual(['Second']);
  });

  it('Core read field pipe evaluates show conditions and marks hidden display fields', () => {
    const field = (id: string, showCondition?: string, displayContext = 'OPTIONAL') => Object.assign(new CaseField(), {
      id, value: null, show_condition: showCondition, display_context: displayContext,
      field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const visible = field('visible', 'visible="shown"');
    const conditional = field('conditional', 'conditional="other"');
    const displayHidden = field('display-hidden', undefined, 'HIDDEN');
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { visible: 'shown', conditional: 'hidden', 'display-hidden': 'secret' },
      field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [visible, conditional, displayHidden]
      })
    });

    const result = new CoreReadFieldsFilterPipe().transform(parent, false, undefined, true);

    expect(result.map(item => [item.id, item.hidden])).toEqual([
      ['visible', false], ['conditional', true], ['display-hidden', true]
    ]);
  });

  it('keeps a complex collection only when a row has a populated child field', () => {
    const name = Object.assign(new CaseField(), {
      id: 'name', value: null, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const people = Object.assign(new CaseField(), {
      id: 'people', value: null,
      field_type: Object.assign(new FieldType(), {
        id: 'Collection', type: 'Collection',
        collection_field_type: Object.assign(new FieldType(), { id: 'Person', type: 'Complex', complex_fields: [name] })
      })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { people: [{ value: { name: 'Ada' } }, { value: { name: '' } }] },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [people] })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent).map(item => item.id)).toEqual(['people']);
    parent.value = { people: [{ value: { name: '' } }] };
    expect(pipe.transform(parent)).toEqual([]);
  });

  it('filters empty simple collections and retains populated ones', () => {
    const collection = Object.assign(new CaseField(), {
      id: 'values', value: null,
      field_type: Object.assign(new FieldType(), {
        id: 'Collection', type: 'Collection', collection_field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
      })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { values: [] },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [collection] })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent)).toEqual([]);
    parent.value = { values: [{ value: 'one' }] };
    expect(pipe.transform(parent).map(item => item.id)).toEqual(['values']);
  });

  it('recognises selected dynamic-list values while filtering an empty dynamic list', () => {
    const selected = Object.assign(new CaseField(), {
      id: 'selected', value: { list_items: [{ code: 'A', label: 'Alpha' }], value: { code: 'A' } },
      field_type: Object.assign(new FieldType(), { id: 'DynamicList', type: 'DynamicList' })
    });
    const empty = Object.assign(new CaseField(), {
      id: 'empty', value: { list_items: [], value: null },
      field_type: Object.assign(new FieldType(), { id: 'DynamicList', type: 'DynamicList' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {},
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [selected, empty] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['selected']);
  });

  it('Core read field pipe builds collection context without mutating row values', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), {
      id, value,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const conditional = field('child', 'Text', 'visible');
    const row = field('row', 'Complex', { parentAnswer: 'yes' });
    row.field_type.complex_fields = [field('nested', 'Complex', { nestedAnswer: 'yes' })];
    row.field_type.complex_fields[0].parent = row;
    row.field_type.complex_fields[0].field_type.complex_fields = [conditional];
    const collection = field('rows', 'Collection', []);
    row.parent = collection;
    const originalRowValue = { ...row.value as object };

    const result = new CoreReadFieldsFilterPipe().transform(
      row.field_type.complex_fields[0], false, undefined, false, {} as never, 'parent_value', ''
    );

    expect(result.map(item => item.id)).toEqual(['child']);
    expect(row.value).toEqual(originalRowValue);
  });

  it('removes a collection parent prefix before evaluating a read-only row condition', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), {
      id, value,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const status = Object.assign(field('status', 'Text', 'visible'), {
      show_condition: 'Complex1.status="Open"'
    });
    const complex = field('Complex1', 'Complex', { status: 'Open' });
    complex.field_type.complex_fields = [status];
    const row = field('row', 'Complex', { Complex1: complex.value });
    const collection = field('rows', 'Collection', []);
    complex.parent = row;
    row.parent = collection;

    const result = new CoreReadFieldsFilterPipe().transform(
      complex, false, undefined, true, {} as never, 'parent_value', ''
    );

    expect(result).toHaveLength(1);
    expect(result[0].hidden).toBe(false);
  });

  it('keeps embedded false and zero while discarding empty field values', () => {
    const field = (id: string, value: unknown) => ({
      id, value, field_type: { id: 'Text', type: 'Text' }
    }) as CaseField;
    const children = [field('populated', 'Ada'), field('boolean', false), field('number', 0),
      field('empty', ''), field('null', null), field('missing', undefined)];
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: children
      })
    });

    const pipe = new FieldsFilterPipe();
    expect(pipe.transform(parent).map(({ id, value }) => [id, value])).toEqual([
      ['populated', 'Ada'], ['boolean', false], ['number', 0]
    ]);
    expect(pipe.transform(parent, true).map(({ id, value }) => [id, value])).toEqual(
      children.map(({ id, value }) => [id, value])
    );
  });

  it('hydrates external false and zero without overwriting embedded values', () => {
    const field = (id: string, value?: unknown) => Object.assign(new CaseField(), {
      id, value, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const children = [field('populated', 'embedded'), field('boolean'), field('number'),
      field('name'), field('empty'), field('null'), field('missing')];
    const parent = Object.assign(new CaseField(), {
      id: 'parent',
      value: { populated: 'external', boolean: false, number: 0, name: 'Ada', empty: '', null: null },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: children })
    });

    expect(new FieldsFilterPipe().transform(parent).map(({ id, value }) => [id, value])).toEqual([
      ['populated', 'embedded'], ['boolean', false], ['number', 0], ['name', 'Ada']
    ]);
    expect(children.slice(1).every(({ value }) => value === undefined)).toBe(true);
  });

  it('keeps nested populated data in the general field filter', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), { id, label, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', { nested: { child: 'value' }, empty: '' });
    const nested = field('nested', 'Complex', null);
    nested.field_type.complex_fields = [field('child', 'Text', null)];
    parent.field_type.complex_fields = [nested, field('empty', 'Text', null)];
    expect(new FieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['nested']);
  });

});
