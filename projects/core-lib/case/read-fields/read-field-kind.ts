import { Type } from '@angular/core';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DisplayContextCustomParameter, DisplayContextParameter } from './lib/shared/domain/definition/display-context-enum.model';
import { LabelFieldComponent } from './lib/shared/components/palette/label/label-field.component';
import { ReadCaseLinkFieldComponent } from './lib/shared/components/palette/case-link/read-case-link-field.component';
import { ReadCollectionFieldComponent } from './lib/shared/components/palette/collection/read-collection-field.component';
import { ReadComplexFieldComponent } from './lib/shared/components/palette/complex/read-complex-field.component';
import { ReadDateFieldComponent } from './lib/shared/components/palette/date/read-date-field.component';
import { ReadDocumentFieldComponent } from './lib/shared/components/palette/document/read-document-field.component';
import { ReadDynamicListFieldComponent } from './lib/shared/components/palette/dynamic-list/read-dynamic-list-field.component';
import { ReadDynamicMultiSelectListFieldComponent } from './lib/shared/components/palette/dynamic-multi-select-list/read-dynamic-multi-select-list-field.component';
import { ReadDynamicRadioListFieldComponent } from './lib/shared/components/palette/dynamic-radio-list/read-dynamic-radio-list-field.component';
import { ReadEmailFieldComponent } from './lib/shared/components/palette/email/read-email-field.component';
import { ReadFixedListFieldComponent } from './lib/shared/components/palette/fixed-list/read-fixed-list-field.component';
import { ReadFixedRadioListFieldComponent } from './lib/shared/components/palette/fixed-radio-list/read-fixed-radio-list-field.component';
import { ReadJudicialUserFieldComponent } from './lib/shared/components/palette/judicial-user/read-judicial-user-field.component';
import { ReadMoneyGbpFieldComponent } from './lib/shared/components/palette/money-gbp/read-money-gbp-field.component';
import { ReadMultiSelectListFieldComponent } from './lib/shared/components/palette/multi-select-list/read-multi-select-list-field.component';
import { ReadNumberFieldComponent } from './lib/shared/components/palette/number/read-number-field.component';
import { ReadOrderSummaryFieldComponent } from './lib/shared/components/palette/order-summary/read-order-summary-field.component';
import { ReadOrganisationFieldComponent } from './lib/shared/components/palette/organisation/read-organisation-field.component';
import { ReadPhoneUKFieldComponent } from './lib/shared/components/palette/phone-uk/read-phone-uk-field.component';
import { ReadRichTextAreaFieldComponent } from './lib/shared/components/palette/rich-text-area/read-rich-text-area-field.component';
import { ReadStaffUserFieldComponent } from './lib/shared/components/palette/staff-user/read-staff-user-field.component';
import { ReadTextAreaFieldComponent } from './lib/shared/components/palette/text-area/read-text-area-field.component';
import { ReadTextFieldComponent } from './lib/shared/components/palette/text/read-text-field.component';
import { ReadYesNoFieldComponent } from './lib/shared/components/palette/yes-no/read-yes-no-field.component';
import { UnsupportedFieldComponent } from './lib/shared/components/palette/unsupported-field.component';

const ordinary = {
  'text': ReadTextFieldComponent,
  'text-area': ReadTextAreaFieldComponent,
  'rich-text-area': ReadRichTextAreaFieldComponent,
  'number': ReadNumberFieldComponent,
  'yes-or-no': ReadYesNoFieldComponent,
  'email': ReadEmailFieldComponent,
  'phone-uk': ReadPhoneUKFieldComponent,
  'date': ReadDateFieldComponent,
  'money-gbp': ReadMoneyGbpFieldComponent,
  'dynamic-list': ReadDynamicListFieldComponent,
  'fixed-list': ReadFixedListFieldComponent,
  'dynamic-radio-list': ReadDynamicRadioListFieldComponent,
  'dynamic-multi-select-list': ReadDynamicMultiSelectListFieldComponent,
  'fixed-radio-list': ReadFixedRadioListFieldComponent,
  'address': ReadComplexFieldComponent,
  'order-summary': ReadOrderSummaryFieldComponent,
  'case-link': ReadCaseLinkFieldComponent,
  'organisation': ReadOrganisationFieldComponent,
  'judicial-user': ReadJudicialUserFieldComponent,
  'staff-user': ReadStaffUserFieldComponent,
  'collection': ReadCollectionFieldComponent,
  'multi-select-list': ReadMultiSelectListFieldComponent,
  'document': ReadDocumentFieldComponent,
  'complex': ReadComplexFieldComponent,
  'label': LabelFieldComponent,
  'unsupported': UnsupportedFieldComponent,
} as const;

export type ReadFieldKind = keyof typeof ordinary | 'case-file-view' | 'linked-cases' | 'query-management'
  | 'case-payment-history' | 'case-history' | 'ways-to-pay' | 'flag-launcher';

export function basicReadComponent(kind: ReadFieldKind): Type<object> | undefined {
  return Object.hasOwn(ordinary, kind) ? ordinary[kind as keyof typeof ordinary] : undefined;
}

export function readFieldKind(field: CaseField): ReadFieldKind {
  switch (field.field_type.type) {
    case 'Text':
    case 'Postcode': return 'text';
    case 'TextArea': return 'text-area';
    case 'RichTextArea': return 'rich-text-area';
    case 'Number': return 'number';
    case 'YesOrNo': return 'yes-or-no';
    case 'Email': return 'email';
    case 'PhoneUK': return 'phone-uk';
    case 'Date':
    case 'DateTime': return 'date';
    case 'MoneyGBP': return 'money-gbp';
    case 'DynamicList': return 'dynamic-list';
    case 'FixedList': return 'fixed-list';
    case 'DynamicRadioList': return 'dynamic-radio-list';
    case 'DynamicMultiSelectList': return 'dynamic-multi-select-list';
    case 'FixedRadioList': return 'fixed-radio-list';
    case 'Collection': return 'collection';
    case 'MultiSelectList': return 'multi-select-list';
    case 'Document': return 'document';
    case 'FlagLauncher': return 'flag-launcher';
    case 'Complex':
      switch (field.field_type.id) {
        case 'AddressGlobalUK':
        case 'AddressUK': return 'address';
        case 'OrderSummary': return 'order-summary';
        case 'CaseLink': return 'case-link';
        case 'Organisation': return 'organisation';
        case 'JudicialUser': return 'judicial-user';
        case 'StaffUser': return 'staff-user';
        default: return 'complex';
      }
    case 'Label': return 'label';
    case 'CasePaymentHistoryViewer': return 'case-payment-history';
    case 'CaseHistoryViewer': return 'case-history';
    case 'WaysToPay': return 'ways-to-pay';
    case 'ComponentLauncher': {
      const argument = field.display_context_parameter?.match(/#ARGUMENT\((.*?)\)/)?.[1];
      const launcher = argument?.split(',').find(value => !Object.values(DisplayContextParameter).some(context => context === value));
      switch (launcher) {
        case DisplayContextCustomParameter.CaseFileView: return 'case-file-view';
        case DisplayContextCustomParameter.LinkedCases: return 'linked-cases';
        case DisplayContextCustomParameter.QueryManagement: return 'query-management';
        default: return 'unsupported';
      }
    }
    default: return 'unsupported';
  }
}
