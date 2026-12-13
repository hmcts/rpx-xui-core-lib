import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EnumDisplayDescriptionPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/generic/enum-display-description/enum-display-description.pipe';
import { FieldLabelPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/field-label.pipe';
import { IsCompoundPipe } from '../../projects/core-lib/case/read-fields/lib/shared/components/palette/utils/is-compound.pipe';
import { RpxTranslatePipe } from '@hmcts/rpx-xui-core-lib/i18n';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

function fieldLabelPipe() {
  const translate = vi.fn((value: string) => `translated:${value}`);
  return {
    pipe: new FieldLabelPipe({ transform: translate } as unknown as RpxTranslatePipe),
    translate
  };
}

function caseField(value: Record<string, unknown>): CaseField {
  return value as unknown as CaseField;
}

describe('Toolkit field display pipe parity', () => {
  describe('FieldLabelPipe', () => {
    it('should return empty string for null values', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(null)).toBe('');
      expect(translate).not.toHaveBeenCalled();
    });

    it('should return empty string for undefined label', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({}))).toBe('');
      expect(translate).not.toHaveBeenCalled();
    });

    it('should return label for undefined display_context', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label' }))).toBe('translated:label');
      expect(translate).toHaveBeenCalledExactlyOnceWith('label');
    });

    it('should add OPTIONAL label if display_context field is OPTIONAL', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', display_context: 'OPTIONAL' })))
        .toBe('translated:label (translated:Optional)');
      expect(translate).toHaveBeenNthCalledWith(1, 'label');
      expect(translate).toHaveBeenNthCalledWith(2, 'Optional');
    });

    it('should return label if display_context field is NOT OPTIONAL', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', display_context: 'ANYTHING ELSE' })))
        .toBe('translated:label');
      expect(translate).toHaveBeenCalledExactlyOnceWith('label');
    });

    it('should return translated label for non-translated field', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', isTranslated: false })))
        .toBe('translated:label');
      expect(translate).toHaveBeenCalledExactlyOnceWith('label');
    });

    it('should return original label for already translated field', () => {
      const { pipe, translate } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'translatedLabel', isTranslated: true })))
        .toBe('translatedLabel');
      expect(translate).not.toHaveBeenCalled();
    });

    it('should handle null display_context gracefully', () => {
      const { pipe } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', display_context: null }))).toBe('translated:label');
    });

    it('should handle empty display_context gracefully', () => {
      const { pipe } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', display_context: '' }))).toBe('translated:label');
    });

    it('should handle undefined display_context gracefully', () => {
      const { pipe } = fieldLabelPipe();
      expect(pipe.transform(caseField({ label: 'label', display_context: undefined }))).toBe('translated:label');
    });
  });

  describe('IsCompoundPipe', () => {
    const pipe = new IsCompoundPipe();

    it('should identify null field as NOT compound', () => {
      expect(pipe.transform(null)).toBe(false);
    });

    it('should identify undefined field_type as NOT compound', () => {
      expect(pipe.transform(caseField({}))).toBe(false);
    });

    it('should identify undefined field_type.type as NOT compound', () => {
      expect(pipe.transform(caseField({ field_type: {} }))).toBe(false);
    });

    it('should identify Text field as NOT compound', () => {
      expect(pipe.transform(caseField({ field_type: { type: 'Text' } }))).toBe(false);
    });

    it('should identify Complex field as compound', () => {
      const compoundTypes = [
        'Complex', 'Label', 'AddressGlobal', 'AddressUK', 'AddressGlobalUK',
        'CasePaymentHistoryViewer', 'CaseHistoryViewer', 'Organisation', 'WaysToPay',
        'ComponentLauncher', 'FlagLauncher', 'CaseFlag'
      ];
      for (const type of compoundTypes) {
        expect(pipe.transform(caseField({ field_type: { type } })), type).toBe(true);
      }
    });

    it('should identify Label fields as compound', () => {
      expect(pipe.transform(caseField({ field_type: { type: 'Label' } }))).toBe(true);
    });

    it('should identify AddressGlobal fields as compound', () => {
      expect(pipe.transform(caseField({ field_type: { type: 'AddressGlobal' } }))).toBe(true);
    });

    it('should identify Complex fields and CaseLink id as NOT compound', () => {
      expect(pipe.transform(caseField({ field_type: { type: 'Complex', id: 'CaseLink' } }))).toBe(false);
    });

    it('should identify Complex fields and JudicialUser as NOT compound', () => {
      expect(pipe.transform(caseField({ field_type: { type: 'Complex', id: 'JudicialUser' } }))).toBe(false);
    });
  });

  describe('EnumDisplayDescriptionPipe', () => {
    it('create an instance', () => {
      expect(new EnumDisplayDescriptionPipe()).toBeTruthy();
    });

    it('should transform enum to array of descriptions', () => {
      enum DummyEnum {
        FIRST = 'First',
        SECOND = 'Second',
        THIRD = 'Third'
      }

      expect(new EnumDisplayDescriptionPipe().transform(DummyEnum)).toEqual(['First', 'Second', 'Third']);
    });
  });
});
