import { provideHttpClient } from '@angular/common/http';
import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { AbstractAppConfig, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CasePaymentHistoryViewerFieldComponent,
  PaymentReadModule,
  WaysToPayFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { RpxTranslationModule as CoreRpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { RpxTranslationConfig, RpxTranslationModule } from 'rpx-xui-translation';

export async function mountPaymentReadHost(caseReference: string, mode: 'ways-to-pay' | 'payment-history' = 'ways-to-pay') {
  // The pinned Toolkit payment host loads Zone.js for CCPay's asynchronous updates.
  await import('zone.js');
  TestBed.resetTestingModule();
  const origin = window.location.origin;
  const isPaymentHistory = mode === 'payment-history';
  const csrfToken = document.createElement('meta');
  csrfToken.name = 'csrf-token';
  csrfToken.content = 'toolkit-test-token';
  document.head.appendChild(csrfToken);
  await TestBed.configureTestingModule({
    imports: [
      PaymentReadModule,
      RpxTranslationModule.forRoot(new RpxTranslationConfig()),
      ...(isPaymentHistory ? [CoreRpxTranslationModule.forRoot({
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

  const fixture = isPaymentHistory
    ? TestBed.createComponent(CasePaymentHistoryViewerFieldComponent)
    : TestBed.createComponent(WaysToPayFieldComponent);
  const fieldType = isPaymentHistory ? 'CasePaymentHistoryViewer' : 'WaysToPay';
  fixture.componentRef.setInput('caseReference', caseReference);
  fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
    id: `synthetic-${mode}`,
    field_type: { id: fieldType, type: fieldType }
  }));

  const container = document.createElement('section');
  container.dataset.testid = `${mode}-contract`;
  container.appendChild(fixture.nativeElement);
  document.body.appendChild(container);
  fixture.autoDetectChanges();
  return true;
}
