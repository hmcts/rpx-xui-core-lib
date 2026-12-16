import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AddressService } from '@hmcts/rpx-xui-core-lib/ui/address';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

describe('CommonLib AddressService postcode transport', () => {
  it('preserves the 503 response for a postcode lookup caller', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AddressService],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(AddressService);
    const next = vi.fn();
    const error = vi.fn<(failure: unknown) => void>();
    const complete = vi.fn();

    const subscription = service.getAddressesForPostcode('AB12CD').subscribe({ next, error, complete });
    try {
      const request = http.expectOne({ method: 'GET', url: '/external/addresses?postcode=AB12CD' });
      request.flush('address service unavailable', { status: 503, statusText: 'Service Unavailable' });
      http.verify();

      expect(error).toHaveBeenCalledTimes(1);
      const failure = error.mock.calls[0][0];
      expect(failure).toBeInstanceOf(HttpErrorResponse);
      expect(failure).toMatchObject({ status: 503, error: 'address service unavailable' });
      expect(next).not.toHaveBeenCalled();
      expect(complete).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
    }
  });
});
