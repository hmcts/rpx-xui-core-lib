import { Component } from '@angular/core';
import { AbstractAppConfig, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaymentField } from '../base-field/payment-field.component';

@Component({
  selector: 'ccd-ways-to-pay-field',
  templateUrl: './waystopay-field.component.html',
  standalone: false
})
export class WaysToPayFieldComponent extends PaymentField {
  constructor(
    appConfig: AbstractAppConfig,
    sessionStorage: SessionStorageService
  ) {
    super(appConfig, sessionStorage);
  }

  public getCardPaymentReturnUrl(): string {
    return this.appConfig.getPaymentReturnUrl();
  }
}
