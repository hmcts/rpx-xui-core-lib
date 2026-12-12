import { Type } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { readFieldKind } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { SearchResultReadResolver } from '../../projects/core-lib/case/search-results/search-result-read-resolver';
import * as palette from '../../projects/core-lib/case/editor-source/lib/shared/components/palette';

function field(type: string, id: string = type, display?: string): CaseField {
  return Object.assign(new CaseField(), { field_type: { type, id }, display_context_parameter: display });
}

function fieldWithNullableType(type: string | null, id = 'AnID'): CaseField {
  return Object.assign(new CaseField(), { field_type: { type, id } });
}

describe('Search and editor field registry', () => {
  it('retains every scalar, complex, launcher and unsupported read and write constructor', async () => {
    const collection = field('Collection', 'AnID');
    Object.assign(collection.field_type, {
      collection_field_type: { id: 'AnID', type: 'Collection' }
    });
    const cases: [CaseField, Type<unknown>, Type<unknown>][] = [
      [field('Postcode'), palette.ReadTextFieldComponent, palette.WriteTextFieldComponent],
      [field('TextArea'), palette.ReadTextAreaFieldComponent, palette.WriteTextAreaFieldComponent],
      [field('RichTextArea'), palette.ReadRichTextAreaFieldComponent, palette.WriteRichTextAreaFieldComponent],
      [field('Number'), palette.ReadNumberFieldComponent, palette.WriteNumberFieldComponent],
      [field('YesOrNo'), palette.ReadYesNoFieldComponent, palette.WriteYesNoFieldComponent],
      [field('Email'), palette.ReadEmailFieldComponent, palette.WriteEmailFieldComponent],
      [field('PhoneUK'), palette.ReadPhoneUKFieldComponent, palette.WritePhoneUKFieldComponent],
      [field('DateTime'), palette.ReadDateFieldComponent, palette.WriteDateContainerFieldComponent],
      [field('MoneyGBP'), palette.ReadMoneyGbpFieldComponent, palette.WriteMoneyGbpFieldComponent],
      [field('DynamicList'), palette.ReadDynamicListFieldComponent, palette.WriteDynamicListFieldComponent],
      [field('FixedList'), palette.ReadFixedListFieldComponent, palette.WriteFixedListFieldComponent],
      [field('DynamicRadioList'), palette.ReadDynamicRadioListFieldComponent, palette.WriteDynamicRadioListFieldComponent],
      [field('DynamicMultiSelectList'), palette.ReadDynamicMultiSelectListFieldComponent, palette.WriteDynamicMultiSelectListFieldComponent],
      [field('FixedRadioList'), palette.ReadFixedRadioListFieldComponent, palette.WriteFixedRadioListFieldComponent],
      [field('Complex', 'AddressUK'), palette.ReadComplexFieldComponent, palette.WriteAddressFieldComponent],
      [field('Complex', 'OrderSummary'), palette.ReadOrderSummaryFieldComponent, palette.WriteOrderSummaryFieldComponent],
      [field('Complex', 'CaseLink'), palette.ReadCaseLinkFieldComponent, palette.WriteCaseLinkFieldComponent],
      [field('Complex', 'Organisation'), palette.ReadOrganisationFieldComponent, palette.WriteOrganisationFieldComponent],
      [field('Complex', 'JudicialUser'), palette.ReadJudicialUserFieldComponent, palette.WriteJudicialUserFieldComponent],
      [field('Complex', 'StaffUser'), palette.ReadStaffUserFieldComponent, palette.WriteStaffUserFieldComponent],
      [field('Complex', 'AnID'), palette.ReadComplexFieldComponent, palette.WriteComplexFieldComponent],
      [collection, palette.ReadCollectionFieldComponent, palette.WriteCollectionFieldComponent],
      [field('MultiSelectList'), palette.ReadMultiSelectListFieldComponent, palette.WriteMultiSelectListFieldComponent],
      [field('Document'), palette.ReadDocumentFieldComponent, palette.WriteDocumentFieldComponent],
      [field('FlagLauncher'), palette.ReadCaseFlagFieldComponent, palette.WriteCaseFlagFieldComponent],
      [field('Text'), palette.ReadTextFieldComponent, palette.WriteTextFieldComponent],
      [field('Date'), palette.ReadDateFieldComponent, palette.WriteDateContainerFieldComponent],
      [field('Complex', 'AddressGlobalUK'), palette.ReadComplexFieldComponent, palette.WriteAddressFieldComponent],
      [field('Complex'), palette.ReadComplexFieldComponent, palette.WriteComplexFieldComponent],
      [field('Label'), palette.LabelFieldComponent, palette.LabelFieldComponent],
      [field('ComponentThatDoesNotExist'), palette.UnsupportedFieldComponent, palette.UnsupportedFieldComponent],
      [field('ComponentLauncher', '', '#ARGUMENT(READ,CaseFileView,UPDATE)'), palette.CaseFileViewFieldComponent, palette.CaseFileViewFieldComponent],
      [field('ComponentLauncher', '', '#ARGUMENT(CaseFileView)'), palette.CaseFileViewFieldComponent, palette.CaseFileViewFieldComponent],
      [field('ComponentLauncher', '', '#ARGUMENT(READ,QueryManagement,UPDATE)'), palette.ReadQueryManagementFieldComponent, palette.ReadQueryManagementFieldComponent],
      [field('CasePaymentHistoryViewer'), palette.CasePaymentHistoryViewerFieldComponent, palette.CasePaymentHistoryViewerFieldComponent],
      [field('CaseHistoryViewer'), palette.CaseHistoryViewerFieldComponent, palette.CaseHistoryViewerFieldComponent],
      [field('WaysToPay'), palette.WaysToPayFieldComponent, palette.WaysToPayFieldComponent],
      [field('ComponentLauncher', '', '#ARGUMENT(READ,LinkedCases,UPDATE)'), palette.ReadLinkedCasesFieldComponent, palette.WriteLinkedCasesFieldComponent],
    ];
    const lookup = new palette.PaletteService();
    const results = new SearchResultReadResolver();
    for (const [definition, reader, writer] of cases) {
      expect(lookup.getFieldComponentClass(definition, false)).toBe(reader);
      expect(lookup.getFieldComponentClass(definition, true)).toBe(writer);
      expect(await results.resolve(definition)).toBe(reader);
    }
  });

  it('preserves first-custom-token precedence and renders malformed launchers as unsupported', () => {
    const registry = new palette.PaletteService();
    const results = new SearchResultReadResolver();
    for (const argument of [undefined, '#TABLE(a,b)', '#ARGUMENTS(READ,LinkedCases)', '#ARGUMENT()', '#ARGUMENT(READ,UPDATE)', '#ARGUMENT(unknown,QueryManagement)', '#ARGUMENT( LinkedCases)', '#ARGUMENT(linkedcases)']) {
      const definition = field('ComponentLauncher', '', argument);
      expect(readFieldKind(definition)).toBe('unsupported');
      expect(registry.getFieldComponentClass(definition, true)).toBe(palette.UnsupportedFieldComponent);
      expect(results.resolve(definition)).toBe(palette.UnsupportedFieldComponent);
    }
    expect(readFieldKind(field('ComponentLauncher', '', '#ARGUMENT(UPDATE,LinkedCases,QueryManagement)'))).toBe('linked-cases');
    for (const malformed of ['', 'unmatched', '#ARGUMENT(']) {
      const definition = field('ComponentLauncher', '', malformed);
      expect(readFieldKind(definition)).toBe('unsupported');
      expect(registry.getFieldComponentClass(definition, true)).toBe(palette.UnsupportedFieldComponent);
    }
  });

  it('matches Toolkit palette source cases for null field types and exact launcher arguments', () => {
    const registry = new palette.PaletteService();
    const unsupported = fieldWithNullableType(null);
    expect(registry.getFieldComponentClass(unsupported, false)).toBe(palette.UnsupportedFieldComponent);
    expect(registry.getFieldComponentClass(unsupported, true)).toBe(palette.UnsupportedFieldComponent);

    const linkedCasesCreate = field('ComponentLauncher', '', '#ARGUMENT(CREATE,LinkedCases)');
    expect(registry.getFieldComponentClass(linkedCasesCreate, false)).toBe(palette.ReadLinkedCasesFieldComponent);
    expect(registry.getFieldComponentClass(linkedCasesCreate, true)).toBe(palette.WriteLinkedCasesFieldComponent);

    const unknownLauncher = field('ComponentLauncher', '', '#ARGUMENT(abc)');
    expect(registry.getFieldComponentClass(unknownLauncher, false)).toBe(palette.UnsupportedFieldComponent);
    expect(registry.getFieldComponentClass(unknownLauncher, true)).toBe(palette.UnsupportedFieldComponent);
  });
});
