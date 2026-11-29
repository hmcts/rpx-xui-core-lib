import { Component } from '@angular/core';
import { AbstractAppConfig, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaymentField } from '../base-field/payment-field.component';

@Component({
  selector: 'ccd-case-payment-history-viewer-field',
  templateUrl: 'case-payment-history-viewer-field.html',
  styleUrls: ['./case-payment-history-viewer-field.scss'],
  standalone: false
})
export class CasePaymentHistoryViewerFieldComponent extends PaymentField {
  public readonly PAYMENT_HISTORY_WARNING = 'Recent payments may take a few minutes to reflect here.';
  constructor(
    appConfig: AbstractAppConfig,
    sessionStorage: SessionStorageService
  ) {
    super(appConfig, sessionStorage);
  }
}
