import { provideHttpClient } from '@angular/common/http';
import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { AbstractAppConfig, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaymentReadModule, WaysToPayFieldComponent } from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { RpxTranslationConfig, RpxTranslationModule } from 'rpx-xui-translation';

export async function mountPaymentReadHost(caseReference: string) {
  // The pinned Toolkit payment host loads Zone.js for CCPay's asynchronous updates.
  await import('zone.js');
  TestBed.resetTestingModule();
  const origin = window.location.origin;
  const csrfToken = document.createElement('meta');
  csrfToken.name = 'csrf-token';
  csrfToken.content = 'toolkit-test-token';
  document.head.appendChild(csrfToken);
  await TestBed.configureTestingModule({
    imports: [PaymentReadModule, RpxTranslationModule.forRoot(new RpxTranslationConfig())],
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

  const fixture = TestBed.createComponent(WaysToPayFieldComponent);
  fixture.componentRef.setInput('caseReference', caseReference);
  fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
    id: 'synthetic-ways-to-pay',
    field_type: { id: 'WaysToPay', type: 'WaysToPay' }
  }));

  const container = document.createElement('section');
  container.dataset.testid = 'ways-to-pay-contract';
  container.appendChild(fixture.nativeElement);
  document.body.appendChild(container);
  fixture.autoDetectChanges();
  return true;
}
