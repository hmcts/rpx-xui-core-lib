import { provideHttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, Input, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CasePaymentHistoryViewerFieldComponent,
  PaymentReadModule,
  WaysToPayFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { RpxTranslationModule as CoreRpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { RpxTranslationConfig, RpxTranslationModule } from 'rpx-xui-translation';

@Component({
  selector: 'core-viewer-payment-test-host',
  imports: [PaletteModule],
  template: `
    <ccd-field-read [caseField]="orderSummary" [caseReference]="caseReference"></ccd-field-read>
    <ccd-field-read [caseField]="paymentHistory" [caseReference]="caseReference"></ccd-field-read>
  `
})
class ViewerPaymentReadHost {
  @Input({ required: true }) caseReference!: string;

  readonly orderSummary = Object.assign(new CaseField(), {
    id: 'order-summary',
    label: 'Order summary',
    display_context: 'READONLY',
    field_type: { id: 'OrderSummary', type: 'Complex' },
    value: {
      Fees: [{ value: { FeeCode: 'FEE1', FeeDescription: 'Application fee', FeeAmount: '10000' } }],
      PaymentTotal: '10000'
    }
  });

  readonly paymentHistory = Object.assign(new CaseField(), {
    id: 'payment-history',
    label: 'Payment history',
    display_context: 'READONLY',
    field_type: { id: 'CasePaymentHistoryViewer', type: 'CasePaymentHistoryViewer' },
    value: null
  });
}

let paymentFixture: ReturnType<typeof TestBed.createComponent>;

export function refreshPaymentReadHost(): void {
  paymentFixture.changeDetectorRef.detectChanges();
  paymentFixture.debugElement.query(By.css('ccpay-case-transactions'))?.injector.get(ChangeDetectorRef).detectChanges();
}

export function paymentReadResponseApplied(expectedGroups: number): boolean {
  const transaction = paymentFixture.debugElement.query(By.css('ccpay-case-transactions'))?.componentInstance;
  return transaction?.paymentGroups?.length === expectedGroups &&
    (expectedGroups > 0 || transaction.isAnyFeeGroupAvilable === false);
}

export async function mountPaymentReadHost(
  caseReference: string,
  mode: 'ways-to-pay' | 'payment-history' | 'viewer-payment' = 'ways-to-pay'
) {
  // The pinned Toolkit payment host loads Zone.js for CCPay's asynchronous updates.
  await import('zone.js');
  TestBed.resetTestingModule();
  const origin = window.location.origin;
  const isPaymentHistory = mode === 'payment-history';
  const isViewerPayment = mode === 'viewer-payment';
  const csrfToken = document.createElement('meta');
  csrfToken.name = 'csrf-token';
  csrfToken.content = 'toolkit-test-token';
  document.head.appendChild(csrfToken);
  await TestBed.configureTestingModule({
    imports: [
      ...(isViewerPayment
        ? [StoreModule.forRoot({}), EffectsModule.forRoot([]), ViewerPaymentReadHost]
        : [PaymentReadModule]),
      RpxTranslationModule.forRoot(new RpxTranslationConfig()),
      ...(isPaymentHistory || isViewerPayment ? [CoreRpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: false
      })] : [])
    ],
    providers: [
      provideZoneChangeDetection(),
      provideHttpClient(),
      provideNoopAnimations(),
      provideRouter([]),
      {
        provide: AbstractAppConfig,
        useValue: {
          getPaymentsUrl: () => origin,
          getPayBulkScanBaseUrl: () => origin,
          getRefundsUrl: () => origin,
          getNotificationUrl: () => origin,
          getPaymentReturnUrl: () => origin
        }
      }
    ]
  }).compileComponents();

  const fixture = isViewerPayment
    ? TestBed.createComponent(ViewerPaymentReadHost)
    : isPaymentHistory
      ? TestBed.createComponent(CasePaymentHistoryViewerFieldComponent)
      : TestBed.createComponent(WaysToPayFieldComponent);
  paymentFixture = fixture;
  fixture.componentRef.setInput('caseReference', caseReference);
  if (!isViewerPayment) {
    const fieldType = isPaymentHistory ? 'CasePaymentHistoryViewer' : 'WaysToPay';
    fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
      id: `synthetic-${mode}`,
      field_type: { id: fieldType, type: fieldType }
    }));
  }

  const container = document.createElement('section');
  container.dataset.testid = `${mode}-contract`;
  container.appendChild(fixture.nativeElement);
  document.body.appendChild(container);
  fixture.autoDetectChanges();
  return true;
}
