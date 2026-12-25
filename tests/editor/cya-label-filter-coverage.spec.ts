import { describe, expect, it } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CcdCYAPageLabelFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-cyapage-label-filter.pipe';

const field = (type: string, complexFields?: CaseField[]) => ({
  field_type: { type, ...(complexFields ? { complex_fields: complexFields } : {}) }
}) as CaseField;

describe('CYA label filtering', () => {
  it('removes label fields from complex values and nested collections', () => {
    const label = field('Label');
    const text = field('Text');
    const complex = field('Complex', [label, text]);
    const collection = {
      field_type: { type: 'Collection', collection_field_type: { complex_fields: [complex] } }
    } as CaseField;

    expect(new CcdCYAPageLabelFilterPipe().transform([collection])).toEqual([collection]);
    expect(collection.field_type.collection_field_type.complex_fields).toEqual([complex]);
    expect(complex.field_type.complex_fields).toEqual([text]);
  });

  it('leaves ordinary fields and empty complex definitions unchanged', () => {
    const ordinary = field('Text');
    const emptyComplex = field('Complex', []);
    const emptyCollection = {
      field_type: { type: 'Collection', collection_field_type: { complex_fields: [] } }
    } as CaseField;

    expect(new CcdCYAPageLabelFilterPipe().transform([ordinary, emptyComplex, emptyCollection])).toEqual([
      ordinary, emptyComplex, emptyCollection
    ]);
  });

  it('keeps a root Label field while filtering Label children from complex values', () => {
    const rootLabel = field('Label');
    rootLabel.field_type.id = 'Label';
    const nestedLabel = field('Label');
    nestedLabel.id = 'otherOrder';
    nestedLabel.field_type.id = 'Label';
    const text = field('TextArea');
    text.id = 'otherOrder';
    text.field_type.id = 'TextArea';
    const complex = field('Complex', [nestedLabel, text]);

    expect(new CcdCYAPageLabelFilterPipe().transform([rootLabel, complex])).toEqual([rootLabel, complex]);
    expect(complex.field_type.complex_fields).toEqual([text]);
    expect(complex.field_type.complex_fields[0].id).toBe('otherOrder');
    expect(complex.field_type.complex_fields[0].field_type.id).toBe('TextArea');
  });
});
