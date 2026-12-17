import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { AbstractAppConfig, CaseField, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaymentReadModule, WaysToPayFieldComponent } from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { RpxTranslationConfig, RpxTranslationModule } from 'rpx-xui-translation';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

export const registered = true;

const caseReference = '1111222233334444';
const paymentApi = '/synthetic-payments';

describe('Toolkit WaysToPay role gating', () => {
  let storedProfile: string | null;
  let csrfToken: HTMLMetaElement;

  beforeEach(async () => {
    storedProfile = null;
    // The real CCPay child requires a token if it mounts during the regression control.
    csrfToken = document.createElement('meta');
    csrfToken.name = 'csrf-token';
    csrfToken.content = 'synthetic-test-token';
    document.head.appendChild(csrfToken);

    await TestBed.configureTestingModule({
      imports: [PaymentReadModule, RpxTranslationModule.forRoot(new RpxTranslationConfig())],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideRouter([]),
        {
          provide: AbstractAppConfig,
          useValue: {
            getPaymentsUrl: () => paymentApi,
            getPayBulkScanBaseUrl: () => paymentApi,
            getRefundsUrl: () => paymentApi,
            getNotificationUrl: () => paymentApi,
            getPaymentReturnUrl: () => paymentApi
          }
        },
        {
          provide: SessionStorageService,
          useValue: { getItem: (key: string) => key === 'userDetails' ? storedProfile : null }
        }
      ]
    }).compileComponents();
  });

  afterEach(() => csrfToken.remove());

  function renderWaysToPay() {
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    fixture.componentRef.setInput('caseReference', caseReference);
    fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
      id: 'synthetic-ways-to-pay',
      field_type: { id: 'WaysToPay', type: 'WaysToPay' }
    }));
    fixture.detectChanges();
    return fixture;
  }

  it.each([
    { scenario: 'a missing profile', profile: null },
    { scenario: 'missing roles', profile: JSON.stringify({ id: 'synthetic-caseworker' }) },
    { scenario: 'empty roles', profile: JSON.stringify({ roles: [] }) }
  ])('does not mount CCPay or request payment data for $scenario', async ({ profile }) => {
    storedProfile = profile;
    const http = TestBed.inject(HttpTestingController);
    const fixture = renderWaysToPay();

    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.caseReference).toBe(caseReference);
    expect(host.querySelector('ccpay-payment-lib')).toBeNull();
    http.verify();
  });
});
