import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { PaymentLibModule } from '@hmcts/ccpay-web-component';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CasePaymentHistoryViewerFieldComponent } from './lib/payment/case-payment-history-viewer-field.component';
import { WaysToPayFieldComponent } from './lib/waystopay/waystopay-field.component';

const declarations = [CasePaymentHistoryViewerFieldComponent, WaysToPayFieldComponent];

@NgModule({
  imports: [CommonModule, PaymentLibModule, RpxTranslationPipeModule],
  declarations,
  exports: declarations
})
export class PaymentReadModule {}
