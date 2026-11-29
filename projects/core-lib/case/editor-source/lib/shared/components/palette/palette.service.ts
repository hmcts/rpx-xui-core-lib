import { Injectable, Type } from '@angular/core';
import { CaseField } from '../../domain/definition/case-field.model';
import { WriteAddressFieldComponent } from './address/write-address-field.component';
import { CaseFileViewFieldComponent } from './case-file-view/case-file-view-field.component';
import { ReadCaseFlagFieldComponent } from './case-flag/read-case-flag-field.component';
import { WriteCaseFlagFieldComponent } from './case-flag/write-case-flag-field.component';
import { WriteCaseLinkFieldComponent } from './case-link/write-case-link-field.component';
import { WriteCollectionFieldComponent } from './collection/write-collection-field.component';
import { WriteComplexFieldComponent } from './complex/write-complex-field.component';
import { WriteDateContainerFieldComponent } from './date/write-date-container-field.component';
import { WriteDocumentFieldComponent } from './document/write-document-field.component';
import { WriteDynamicListFieldComponent } from './dynamic-list/write-dynamic-list-field.component';
import { WriteDynamicMultiSelectListFieldComponent } from './dynamic-multi-select-list';
import { WriteDynamicRadioListFieldComponent } from './dynamic-radio-list/write-dynamic-radio-list-field.component';
import { WriteEmailFieldComponent } from './email/write-email-field.component';
import { WriteFixedListFieldComponent } from './fixed-list/write-fixed-list-field.component';
import { WriteFixedRadioListFieldComponent } from './fixed-radio-list/write-fixed-radio-list-field.component';
import { CaseHistoryViewerFieldComponent } from './history/case-history-viewer-field.component';
import { WriteJudicialUserFieldComponent } from './judicial-user/write-judicial-user-field.component';
import { WriteStaffUserFieldComponent } from './staff-user/write-staff-user-field.component';
import { LabelFieldComponent } from './label/label-field.component';
import { ReadLinkedCasesFieldComponent, WriteLinkedCasesFieldComponent } from './linked-cases';
import { WriteMoneyGbpFieldComponent } from './money-gbp/write-money-gbp-field.component';
import { WriteMultiSelectListFieldComponent } from './multi-select-list/write-multi-select-list-field.component';
import { WriteNumberFieldComponent } from './number/write-number-field.component';
import { WriteOrderSummaryFieldComponent } from './order-summary/write-order-summary-field.component';
import { WriteOrganisationFieldComponent } from './organisation/write-organisation-field.component';
import { CasePaymentHistoryViewerFieldComponent } from './payment/case-payment-history-viewer-field.component';
import { WritePhoneUKFieldComponent } from './phone-uk/write-phone-uk-field.component';
import { ReadQueryManagementFieldComponent } from './query-management';
import { WriteRichTextAreaFieldComponent } from './rich-text-area/write-rich-text-area-field.component';
import { WriteTextFieldComponent } from './text/write-text-field.component';
import { WriteTextAreaFieldComponent } from './text-area/write-text-area-field.component';
import { UnsupportedFieldComponent } from './unsupported-field.component';
import { WaysToPayFieldComponent } from './waystopay/waystopay-field.component';
import { WriteYesNoFieldComponent } from './yes-no/write-yes-no-field.component';

import { basicReadComponent, readFieldKind, ReadFieldKind } from '@hmcts/rpx-xui-core-lib/case/read-fields';

const writers: Record<ReadFieldKind, Type<object>> = {
  'text': WriteTextFieldComponent,
  'text-area': WriteTextAreaFieldComponent,
  'rich-text-area': WriteRichTextAreaFieldComponent,
  'number': WriteNumberFieldComponent,
  'yes-or-no': WriteYesNoFieldComponent,
  'email': WriteEmailFieldComponent,
  'phone-uk': WritePhoneUKFieldComponent,
  'date': WriteDateContainerFieldComponent,
  'money-gbp': WriteMoneyGbpFieldComponent,
  'dynamic-list': WriteDynamicListFieldComponent,
  'fixed-list': WriteFixedListFieldComponent,
  'dynamic-radio-list': WriteDynamicRadioListFieldComponent,
  'dynamic-multi-select-list': WriteDynamicMultiSelectListFieldComponent,
  'fixed-radio-list': WriteFixedRadioListFieldComponent,
  'address': WriteAddressFieldComponent,
  'order-summary': WriteOrderSummaryFieldComponent,
  'case-link': WriteCaseLinkFieldComponent,
  'organisation': WriteOrganisationFieldComponent,
  'judicial-user': WriteJudicialUserFieldComponent,
  'staff-user': WriteStaffUserFieldComponent,
  'collection': WriteCollectionFieldComponent,
  'multi-select-list': WriteMultiSelectListFieldComponent,
  'document': WriteDocumentFieldComponent,
  'flag-launcher': WriteCaseFlagFieldComponent,
  'complex': WriteComplexFieldComponent,
  'label': LabelFieldComponent,
  'unsupported': UnsupportedFieldComponent,
  'case-file-view': CaseFileViewFieldComponent,
  'query-management': ReadQueryManagementFieldComponent,
  'case-payment-history': CasePaymentHistoryViewerFieldComponent,
  'case-history': CaseHistoryViewerFieldComponent,
  'ways-to-pay': WaysToPayFieldComponent,
  'linked-cases': WriteLinkedCasesFieldComponent,
};

const advancedReaders = {
  'flag-launcher': ReadCaseFlagFieldComponent,
  'case-file-view': CaseFileViewFieldComponent,
  'query-management': ReadQueryManagementFieldComponent,
  'case-payment-history': CasePaymentHistoryViewerFieldComponent,
  'case-history': CaseHistoryViewerFieldComponent,
  'ways-to-pay': WaysToPayFieldComponent,
  'linked-cases': ReadLinkedCasesFieldComponent,
};

@Injectable()
export class PaletteService {
  // Retain the Toolkit registry signature for both form modes.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  public getFieldComponentClass(caseField: CaseField, write: boolean): Type<{}> {
    const kind = readFieldKind(caseField);
    if (write) return writers[kind];
    return basicReadComponent(kind) ?? advancedReaders[kind as keyof typeof advancedReaders];
  }
}
