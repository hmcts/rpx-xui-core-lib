import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';

function field(
  id: string,
  type: FieldType['type'],
  value: unknown = null,
  complexFields: CaseField[] = [],
  extra: Record<string, unknown> = {}
): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    value,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: complexFields, ...extra })
  });
}

describe('ReadFieldsFilterPipe remaining public branch behavior', () => {
  it('retains a nested collection when its parent supplies a dynamically shaped value', () => {
    const records = field('records', 'Collection', null, [], {
      collection_field_type: { id: 'Record', type: 'Complex', complex_fields: [] }
    });
    const person = field('person', 'Complex', null, [records]);
    const root = field('root', 'Complex', { person: { records: { legacy: 'retained' } } }, [person]);

    const result = new ReadFieldsFilterPipe().transform(root);

    expect(result.map(item => item.id)).toEqual(['person']);
    expect(result[0].value).toEqual({ records: { legacy: 'retained' } });
  });

  it('retains non-empty primitive collections and filters empty ones', () => {
    const tags = field('tags', 'Collection', null, [], {
      collection_field_type: { id: 'Tag', type: 'Text' }
    });
    const emptyTags = field('emptyTags', 'Collection', null, [], {
      collection_field_type: { id: 'Tag', type: 'Text' }
    });
    const root = field('root', 'Complex', { tags: ['urgent'], emptyTags: [] }, [tags, emptyTags]);

    const result = new ReadFieldsFilterPipe().transform(root);

    expect(result.map(item => item.id)).toEqual(['tags']);
    expect(result[0].value).toEqual(['urgent']);
  });

  it('evaluates a nested show condition against the collection row selected by the path', () => {
    const status = Object.assign(field('status', 'Text'), { show_condition: 'rows.status="Open"' });
    const root = field('root', 'Complex', {}, [status]);
    const form = new FormGroup({ data: new FormControl({ rows: [{ value: { status: 'Open' } }] }) });
    const data = form.controls.data as FormControl;

    const result = new ReadFieldsFilterPipe().transform(root, true, undefined, true, data, 'rows_0');

    expect(result).toHaveLength(1);
    expect(result[0].hidden).toBe(false);
  });

  it('strips the collection parent prefix when evaluating the hydrated row value', () => {
    const status = Object.assign(field('status', 'Text'), { show_condition: 'rows.status="Open"' });
    const root = field('rows', 'Complex', { status: 'Open' }, [status]);

    const result = new ReadFieldsFilterPipe().transform(root, true, undefined, true);

    expect(result).toHaveLength(1);
    expect(result[0].hidden).toBe(false);
  });

  it('handles an empty form context and filters an empty unlabeled label field', () => {
    const parentForm = new FormGroup({ data: new FormControl(null) });
    const emptyForm = parentForm.controls.data;
    const visible = field('visible', 'Text', 'ready');
    const emptyLabel = Object.assign(field('emptyLabel', 'Label'), { label: '' });
    const root = field('root', 'Complex', null, [visible, emptyLabel]);

    const result = new ReadFieldsFilterPipe().transform(root, false, undefined, true, emptyForm, undefined, 'missing_0');

    expect(result.map(item => item.id)).toEqual(['visible']);
    expect(result[0].hidden).toBe(false);
  });

  it('returns no children when complex field metadata has no child list', () => {
    const root = field('root', 'Complex', null, [], { complex_fields: null });

    expect(new ReadFieldsFilterPipe().transform(root)).toEqual([]);
  });
});
