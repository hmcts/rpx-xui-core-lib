import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services/session/session-storage.service';
import { CasePaymentHistoryViewerFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/payment/case-payment-history-viewer-field.component';
import { WaysToPayFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/waystopay/waystopay-field.component';

export const registered = true;
@Component({ selector: 'ccpay-payment-lib', template: '', standalone: false })
class PaymentStub {
  @Input() API_ROOT: unknown; @Input() CCD_CASE_NUMBER: unknown; @Input() BULKSCAN_API_ROOT: unknown;
  @Input() SELECTED_OPTION: unknown; @Input() ISBSENABLE: unknown; @Input() LOGGEDINUSEREMAIL: unknown;
  @Input() LOGGEDINUSERROLES: unknown; @Input() REFUNDS_API_ROOT: unknown; @Input() NOTIFICATION_API_ROOT: unknown;
  @Input() VIEW: unknown; @Input() TAKEPAYMENT: unknown; @Input() SERVICEREQUEST: unknown;
  @Input() PAYMENT_GROUP_REF: unknown; @Input() EXC_REFERENCE: unknown; @Input() DCN_NUMBER: unknown;
  @Input() ISPAYMENTSTATUSENABLED: unknown; @Input() CARDPAYMENTRETURNURL: unknown;
}
@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string) { return value; } }

describe('Payment bindings migration contract', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [PaymentStub, TranslateStub, CasePaymentHistoryViewerFieldComponent, WaysToPayFieldComponent],
      providers: [
        { provide: AbstractAppConfig, useValue: { getPaymentsUrl: () => '/pay', getPayBulkScanBaseUrl: () => '/bulk', getRefundsUrl: () => '/refund', getNotificationUrl: () => '/notify', getPaymentReturnUrl: () => '/return' } },
        { provide: SessionStorageService, useValue: { getItem: () => JSON.stringify({ roles: ['role'], email: 'user@example.test', sub: 'legacy-subject@example.test' }) } }
      ]
    }).compileComponents();
  });
  it('passes every configured history input and fallback value through to payment', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    fixture.componentInstance.caseField = { metadata: true } as unknown as typeof fixture.componentInstance.caseField;
    fixture.componentInstance.caseReference = '123';
    fixture.detectChanges();
    const payment = fixture.debugElement.query(By.directive(PaymentStub)).componentInstance as PaymentStub;
    expect({
      API_ROOT: payment.API_ROOT,
      CCD_CASE_NUMBER: payment.CCD_CASE_NUMBER,
      SELECTED_OPTION: payment.SELECTED_OPTION,
      BULKSCAN_API_ROOT: payment.BULKSCAN_API_ROOT,
      ISBSENABLE: payment.ISBSENABLE,
      LOGGEDINUSEREMAIL: payment.LOGGEDINUSEREMAIL,
      LOGGEDINUSERROLES: payment.LOGGEDINUSERROLES,
      REFUNDS_API_ROOT: payment.REFUNDS_API_ROOT,
      NOTIFICATION_API_ROOT: payment.NOTIFICATION_API_ROOT,
      VIEW: payment.VIEW,
      TAKEPAYMENT: payment.TAKEPAYMENT,
      SERVICEREQUEST: payment.SERVICEREQUEST,
      PAYMENT_GROUP_REF: payment.PAYMENT_GROUP_REF,
      EXC_REFERENCE: payment.EXC_REFERENCE,
      DCN_NUMBER: payment.DCN_NUMBER,
      ISPAYMENTSTATUSENABLED: payment.ISPAYMENTSTATUSENABLED
    }).toEqual({
      API_ROOT: '/pay', CCD_CASE_NUMBER: '123', SELECTED_OPTION: 'CCDorException', BULKSCAN_API_ROOT: '/bulk',
      ISBSENABLE: 'true', LOGGEDINUSEREMAIL: 'user@example.test', LOGGEDINUSERROLES: ['role'],
      REFUNDS_API_ROOT: '/refund', NOTIFICATION_API_ROOT: '/notify', VIEW: 'case-transactions', TAKEPAYMENT: false,
      SERVICEREQUEST: false, PAYMENT_GROUP_REF: null, EXC_REFERENCE: '123', DCN_NUMBER: null, ISPAYMENTSTATUSENABLED: 'Enable'
    });
  });

  it('returns the configured history payment base URL', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getBaseURL()).toBe('/pay');
  });
  it('returns the configured history bulk-scan URL', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getPayBulkScanBaseURL()).toBe('/bulk');
  });
  it('returns the configured history refunds URL', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getRefundsUrl()).toBe('/refund');
  });
  it('returns the configured history notification URL', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getNotificationUrl()).toBe('/notify');
  });
  it('returns empty history roles when user details are not initialized', () => {
    vi.spyOn(TestBed.inject(SessionStorageService), 'getItem').mockReturnValue(null);
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getUserRoles()).toEqual([]);
  });
  it('returns an empty history email when user details are not initialized', () => {
    vi.spyOn(TestBed.inject(SessionStorageService), 'getItem').mockReturnValue(null);
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getUserEmail()).toBe('');
  });
  it('uses stored email rather than a legacy subject for payment identity', () => {
    const fixture = TestBed.createComponent(CasePaymentHistoryViewerFieldComponent);
    expect(fixture.componentInstance.getUserEmail()).toBe('user@example.test');
  });
  it('does not create ways-to-pay when the user has no roles', () => {
    const storage = TestBed.inject(SessionStorageService);
    vi.spyOn(storage, 'getItem').mockReturnValue(JSON.stringify({ roles: [] }));
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    fixture.componentInstance.caseField = { metadata: true } as unknown as typeof fixture.componentInstance.caseField;
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(PaymentStub))).toBeNull();
  });
  it('passes the existing ways-to-pay input values through to payment', () => {
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    fixture.componentInstance.caseField = { metadata: true } as unknown as typeof fixture.componentInstance.caseField;
    fixture.componentInstance.caseReference = '123';
    fixture.detectChanges();
    const payment = fixture.debugElement.query(By.directive(PaymentStub)).componentInstance as PaymentStub;
    expect({
      API_ROOT: payment.API_ROOT,
      CCD_CASE_NUMBER: payment.CCD_CASE_NUMBER,
      BULKSCAN_API_ROOT: payment.BULKSCAN_API_ROOT,
      SELECTED_OPTION: payment.SELECTED_OPTION,
      REFUNDS_API_ROOT: payment.REFUNDS_API_ROOT,
      NOTIFICATION_API_ROOT: payment.NOTIFICATION_API_ROOT,
      VIEW: payment.VIEW,
      TAKEPAYMENT: payment.TAKEPAYMENT,
      SERVICEREQUEST: payment.SERVICEREQUEST,
      PAYMENT_GROUP_REF: payment.PAYMENT_GROUP_REF,
      EXC_REFERENCE: payment.EXC_REFERENCE,
      DCN_NUMBER: payment.DCN_NUMBER,
      LOGGEDINUSERROLES: payment.LOGGEDINUSERROLES,
      ISPAYMENTSTATUSENABLED: payment.ISPAYMENTSTATUSENABLED,
      CARDPAYMENTRETURNURL: payment.CARDPAYMENTRETURNURL
    }).toEqual({
      API_ROOT: '/pay', CCD_CASE_NUMBER: '123', BULKSCAN_API_ROOT: '/bulk', SELECTED_OPTION: 'CCDorException',
      REFUNDS_API_ROOT: '/refund', NOTIFICATION_API_ROOT: '/notify', VIEW: 'case-transactions', TAKEPAYMENT: false,
      SERVICEREQUEST: true, PAYMENT_GROUP_REF: null, EXC_REFERENCE: '123', DCN_NUMBER: null,
      LOGGEDINUSERROLES: ['role'], ISPAYMENTSTATUSENABLED: 'Enable', CARDPAYMENTRETURNURL: '/return'
    });
  });

  it('returns the configured ways-to-pay payment base URL', () => {
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    expect(fixture.componentInstance.getBaseURL()).toBe('/pay');
  });
  it('returns the configured ways-to-pay bulk-scan URL', () => {
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    expect(fixture.componentInstance.getPayBulkScanBaseURL()).toBe('/bulk');
  });
  it('returns the configured ways-to-pay refunds URL', () => {
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    expect(fixture.componentInstance.getRefundsUrl()).toBe('/refund');
  });
  it('returns empty ways-to-pay roles when user details are not initialized', () => {
    vi.spyOn(TestBed.inject(SessionStorageService), 'getItem').mockReturnValue(null);
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    expect(fixture.componentInstance.getUserRoles()).toEqual([]);
  });
  it('returns an empty ways-to-pay email when user details are not initialized', () => {
    vi.spyOn(TestBed.inject(SessionStorageService), 'getItem').mockReturnValue(null);
    const fixture = TestBed.createComponent(WaysToPayFieldComponent);
    expect(fixture.componentInstance.getUserEmail()).toBe('');
  });
});
