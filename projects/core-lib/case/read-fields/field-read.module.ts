import { CollectionCaseFieldPipe } from './lib/shared/components/palette/complex/collection-case-field.pipe';
import { DashPipe } from './lib/shared/components/palette/utils/dash.pipe';
import { ReadOrderSummaryRowComponent } from './lib/shared/components/palette/order-summary/read-order-summary-row.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { MarkdownRendererComponent } from './lib/shared/components/palette/markdown/markdown-renderer.component';
import { CcdCollectionTableCaseFieldsFilterPipe } from './lib/shared/pipes/complex/ccd-collection-table-value-case-fields.pipe';
import { DatePipe } from './lib/shared/components/palette/utils/date.pipe';
import { DynamicListPipe } from './lib/shared/components/palette/dynamic-list/dynamic-list.pipe';
import { DynamicRadioListPipe } from './lib/shared/components/palette/dynamic-radio-list/dynamic-radio-list.pipe';
import { FieldReadComponent } from './lib/shared/components/palette/base-field/field-read.component';
import { FieldReadLabelComponent } from './lib/shared/components/palette/base-field/field-read-label.component';
import { FixedListPipe } from './lib/shared/components/palette/fixed-list/fixed-list.pipe';
import { FixedRadioListPipe } from './lib/shared/components/palette/fixed-radio-list/fixed-radio-list.pipe';
import { IsCompoundPipe } from './lib/shared/components/palette/utils/is-compound.pipe';
import { LabelFieldComponent } from './lib/shared/components/palette/label/label-field.component';
import { LabelSubstitutorDirective } from './lib/shared/directives/substitutor/label-substitutor.directive';
import { LoadingSpinnerComponent } from './lib/shared/components/loading-spinner/loading-spinner.component';
import { MarkdownComponent } from './lib/shared/components/palette/markdown/markdown.component';
import { ReadCaseLinkFieldComponent } from './lib/shared/components/palette/case-link/read-case-link-field.component';
import { ReadCollectionFieldComponent } from './lib/shared/components/palette/collection/read-collection-field.component';
import { ReadComplexFieldCollectionTableComponent } from './lib/shared/components/palette/complex/read-complex-field-collection-table.component';
import { ReadComplexFieldComponent } from './lib/shared/components/palette/complex/read-complex-field.component';
import { ReadComplexFieldRawComponent } from './lib/shared/components/palette/complex/read-complex-field-raw.component';
import { ReadComplexFieldTableComponent } from './lib/shared/components/palette/complex/read-complex-field-table.component';
import { ReadDateFieldComponent } from './lib/shared/components/palette/date/read-date-field.component';
import { ReadDocumentFieldComponent } from './lib/shared/components/palette/document/read-document-field.component';
import { ReadDynamicListFieldComponent } from './lib/shared/components/palette/dynamic-list/read-dynamic-list-field.component';
import { ReadDynamicMultiSelectListFieldComponent } from './lib/shared/components/palette/dynamic-multi-select-list/read-dynamic-multi-select-list-field.component';
import { ReadDynamicRadioListFieldComponent } from './lib/shared/components/palette/dynamic-radio-list/read-dynamic-radio-list-field.component';
import { ReadEmailFieldComponent } from './lib/shared/components/palette/email/read-email-field.component';
import { ReadFieldsFilterPipe } from './lib/shared/pipes/complex/ccd-read-fields-filter.pipe';
import { ReadFixedListFieldComponent } from './lib/shared/components/palette/fixed-list/read-fixed-list-field.component';
import { ReadFixedRadioListFieldComponent } from './lib/shared/components/palette/fixed-radio-list/read-fixed-radio-list-field.component';
import { ReadJudicialUserFieldComponent } from './lib/shared/components/palette/judicial-user/read-judicial-user-field.component';
import { ReadMoneyGbpFieldComponent } from './lib/shared/components/palette/money-gbp/read-money-gbp-field.component';
import { ReadMultiSelectListFieldComponent } from './lib/shared/components/palette/multi-select-list/read-multi-select-list-field.component';
import { ReadNumberFieldComponent } from './lib/shared/components/palette/number/read-number-field.component';
import { ReadOrderSummaryFieldComponent } from './lib/shared/components/palette/order-summary/read-order-summary-field.component';
import { ReadOrganisationFieldComponent } from './lib/shared/components/palette/organisation/read-organisation-field.component';
import { ReadOrganisationFieldRawComponent } from './lib/shared/components/palette/organisation/read-organisation-field-raw.component';
import { ReadOrganisationFieldTableComponent } from './lib/shared/components/palette/organisation/read-organisation-field-table.component';
import { ReadPhoneUKFieldComponent } from './lib/shared/components/palette/phone-uk/read-phone-uk-field.component';
import { ReadRichTextAreaFieldComponent } from './lib/shared/components/palette/rich-text-area/read-rich-text-area-field.component';
import { ReadStaffUserFieldComponent } from './lib/shared/components/palette/staff-user/read-staff-user-field.component';
import { ReadTextAreaFieldComponent } from './lib/shared/components/palette/text-area/read-text-area-field.component';
import { ReadTextFieldComponent } from './lib/shared/components/palette/text/read-text-field.component';
import { ReadYesNoFieldComponent } from './lib/shared/components/palette/yes-no/read-yes-no-field.component';
import { UnsupportedFieldComponent } from './lib/shared/components/palette/unsupported-field.component';

const declarations = [
  CcdCollectionTableCaseFieldsFilterPipe,
  DashPipe,
  DatePipe,
  DynamicListPipe,
  DynamicRadioListPipe,
  FieldReadComponent,
  FieldReadLabelComponent,
  FixedListPipe,
  FixedRadioListPipe,
  IsCompoundPipe,
  LabelFieldComponent,
  LabelSubstitutorDirective,
  LoadingSpinnerComponent,
  MarkdownComponent,
  ReadCaseLinkFieldComponent,
  ReadCollectionFieldComponent,
  ReadComplexFieldCollectionTableComponent,
  ReadComplexFieldComponent,
  ReadComplexFieldRawComponent,
  ReadComplexFieldTableComponent,
  ReadDateFieldComponent,
  ReadDocumentFieldComponent,
  ReadDynamicListFieldComponent,
  ReadDynamicMultiSelectListFieldComponent,
  ReadDynamicRadioListFieldComponent,
  ReadEmailFieldComponent,
  ReadFieldsFilterPipe,
  ReadFixedListFieldComponent,
  ReadFixedRadioListFieldComponent,
  ReadJudicialUserFieldComponent,
  ReadMoneyGbpFieldComponent,
  ReadMultiSelectListFieldComponent,
  ReadNumberFieldComponent,
  ReadOrderSummaryFieldComponent,
  ReadOrderSummaryRowComponent,
  ReadOrganisationFieldComponent,
  ReadOrganisationFieldRawComponent,
  ReadOrganisationFieldTableComponent,
  ReadPhoneUKFieldComponent,
  ReadRichTextAreaFieldComponent,
  ReadStaffUserFieldComponent,
  ReadTextAreaFieldComponent,
  ReadTextFieldComponent,
  ReadYesNoFieldComponent,
  UnsupportedFieldComponent,
];

@NgModule({
  imports: [CollectionCaseFieldPipe, CommonModule, RouterModule, CaseReferenceModule, RpxTranslationPipeModule],
  declarations: [...declarations, MarkdownRendererComponent],
  exports: declarations
})
export class FieldReadModule {}
