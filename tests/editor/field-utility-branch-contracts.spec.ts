import { describe, expect, it, vi } from 'vitest';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/fields-filter.pipe';
import { IsReadOnlyAndNotCollectionPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/is-read-only-and-not-collection.pipe';

export const registered = true;

function field(id: string, type: string, value: unknown = null, extra: Record<string, unknown> = {}): CaseField {
  return Object.assign(new CaseField(), {
    id, label: '', value,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: [] }),
    ...extra,
  });
}

describe('Editor field utility branch contracts', () => {
  it('returns false for read-only checks when field metadata or field type is missing', () => {
    const isReadOnly = vi.fn(() => true);
    const pipe = new IsReadOnlyAndNotCollectionPipe({ isReadOnly } as never);

    expect(pipe.transform(null as unknown as CaseField)).toBe(false);
    expect(pipe.transform({} as CaseField)).toBe(false);
    expect(pipe.transform({ field_type: {} } as CaseField)).toBe(false);
    expect(isReadOnly).not.toHaveBeenCalled();
  });

  it('excludes collections and applies case-field policy to other valid field types', () => {
    const isReadOnly = vi.fn((item: CaseField) => item.display_context === 'READONLY');
    const pipe = new IsReadOnlyAndNotCollectionPipe({ isReadOnly } as never);

    expect(pipe.transform(field('rows', 'Collection', null, { display_context: 'READONLY' }))).toBe(false);
    expect(pipe.transform(field('fixed', 'Text', null, { display_context: 'READONLY' }))).toBe(true);
    expect(pipe.transform(field('answer', 'Text', null, { display_context: 'OPTIONAL' }))).toBe(false);
    expect(isReadOnly).toHaveBeenCalledTimes(2);
  });

  it('returns no fields for an invalid parent or absent child metadata', () => {
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(null as unknown as CaseField)).toEqual([]);
    expect(pipe.transform({} as CaseField)).toEqual([]);
    expect(pipe.transform(field('parent', 'Complex', {}, { field_type: { id: 'Complex', type: 'Complex', complex_fields: null } }))).toEqual([]);
  });

  it('filters hidden conditional fields and retains visible and unconditional values', () => {
    const shown = Object.assign(field('shown', 'Text'), { show_condition: 'root.allowed="yes"' });
    const hidden = Object.assign(field('hidden', 'Text'), { show_condition: 'root.allowed="no"' });
    const ordinary = field('ordinary', 'Text');
    const parent = field('root', 'Complex', { allowed: 'yes', shown: 'visible', hidden: 'secret', ordinary: 'plain' });
    parent.field_type.complex_fields = [shown, hidden, ordinary];

    const result = new FieldsFilterPipe().transform(parent, false, undefined, true);

    expect(result.map(item => [item.id, item.value])).toEqual([['shown', 'visible'], ['ordinary', 'plain']]);
    expect(hidden.value).toBeNull();
  });

  it('keeps requested empty fields and populated labels while filtering empty unlabeled fields', () => {
    const empty = field('empty', 'Text', '');
    const label = field('heading', 'Label', null, { label: 'Summary' });
    const emptyLabel = field('empty-heading', 'Label', null, { label: '' });
    const parent = field('parent', 'Complex', {});
    parent.field_type.complex_fields = [empty, label, emptyLabel];
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(parent).map(item => item.id)).toEqual(['heading']);
    expect(pipe.transform(parent, true).map(item => item.id)).toEqual(['empty', 'heading', 'empty-heading']);
    expect(empty.value).toBe('');
  });

  it('copies only a valid parent display context to fields without one', () => {
    const child = field('answer', 'Text', 'ready');
    const parent = field('parent', 'Complex', { answer: 'ready' }, { display_context: 'OPTIONAL' });
    parent.field_type.complex_fields = [child];

    expect(new FieldsFilterPipe().transform(parent)[0].display_context).toBe('OPTIONAL');

    parent.display_context = 'UNKNOWN';
    expect(new FieldsFilterPipe().transform(parent)[0].display_context).toBeUndefined();
  });

  it('drops a complex field when all descendants are empty and retains it when a child has a value', () => {
    const nestedValue = field('name', 'Text');
    const nested = field('person', 'Complex');
    nested.field_type.complex_fields = [nestedValue];
    const parent = field('parent', 'Complex', { person: { name: '' } });
    parent.field_type.complex_fields = [nested];
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(parent)).toEqual([]);
    parent.value = { person: { name: 'Ada' } };
    expect(pipe.transform(parent).map(item => item.id)).toEqual(['person']);
  });
});
