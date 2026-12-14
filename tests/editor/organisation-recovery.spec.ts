import { HttpClient, HttpResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrganisationService } from '../../projects/core-lib/case/editor-source/lib/shared/services/organisation/organisation.service';

const url = 'api/caseshare/orgs';
const ttl = 300_000;
const office = {
  organisationIdentifier: 'org-1',
  name: 'First office',
  contactInformation: [{ addressLine1: '1 High Street', townCity: 'Cardiff', postCode: 'CF10 1AA' }],
};
const otherOffice = { ...office, organisationIdentifier: 'org-2', name: 'Second office' };
function cacheConfig(timeout: number | undefined) {
  return { getPrdUrl: () => url, getCacheTimeOut: () => timeout } as unknown as ConstructorParameters<typeof OrganisationService>[1];
}

const config = cacheConfig(ttl);

function httpService() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  return {
    service: new OrganisationService(TestBed.inject(HttpClient), config),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('Organisation list cache recovery', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives waiting callers an empty result after a failure and lets the next subscription retry', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { service, http } = httpService();
    const organisations = service.getActiveOrganisations();
    const first = firstValueFrom(organisations);
    const second = firstValueFrom(service.getActiveOrganisations());
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    await expect(first).resolves.toEqual([]);
    await expect(second).resolves.toEqual([]);

    const retry = firstValueFrom(organisations);
    http.expectOne(url).flush([office]);
    await expect(retry).resolves.toEqual([expect.objectContaining({
      organisationIdentifier: 'org-1', name: 'First office', addressLine1: '1 High Street', townCity: 'Cardiff', postCode: 'CF10 1AA',
    })]);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message: 'Error while retrieving active organisations.',
      context: expect.objectContaining({ error: expect.objectContaining({ status: 503 }) }),
    }));
    http.verify();
  });

  it('shares active HTTP work and reuses a successful empty response until the configured expiry', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { service, http } = httpService();
    const abandoned = service.getActiveOrganisations().subscribe();
    const abandonedRequest = http.expectOne(url);
    abandoned.unsubscribe();
    expect(abandonedRequest.cancelled).toBe(true);

    const first = firstValueFrom(service.getActiveOrganisations());
    const second = firstValueFrom(service.getActiveOrganisations());
    http.expectOne(url).flush([]);
    await expect(first).resolves.toEqual([]);
    await expect(second).resolves.toEqual([]);
    clock.mockReturnValue(1000 + ttl - 1);
    await expect(firstValueFrom(service.getActiveOrganisations())).resolves.toEqual([]);
    http.expectNone(url);

    clock.mockReturnValue(1000 + ttl);
    const refreshed = firstValueFrom(service.getActiveOrganisations());
    http.expectOne(url).flush([otherOffice]);
    await expect(refreshed).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-2' })]);
    http.verify();
  });

  it('reuses the value for a subscription made immediately inside the first subscriber', () => {
    const { service, http } = httpService();
    const organisations = service.getActiveOrganisations();
    const reentrant = vi.fn();
    organisations.subscribe(() => organisations.subscribe(reentrant));
    http.expectOne(url).flush([office]);
    expect(reentrant).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ organisationIdentifier: 'org-1' })]);
    http.verify();
  });

  it('retains the default unbounded replay window and the one millisecond minimum', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const unbounded = vi.fn().mockReturnValue(of(new HttpResponse({ body: [office] })));
    const service = new OrganisationService(new HttpClient({ handle: unbounded }), cacheConfig(undefined));
    await firstValueFrom(service.getActiveOrganisations());
    clock.mockReturnValue(1000 + 2 * ttl);
    await firstValueFrom(service.getActiveOrganisations());
    expect(unbounded).toHaveBeenCalledOnce();

    const handle = vi.fn()
      .mockReturnValueOnce(of(new HttpResponse({ body: [office] })))
      .mockReturnValueOnce(of(new HttpResponse({ body: [otherOffice] })));
    const minimum = new OrganisationService(new HttpClient({ handle }), cacheConfig(0));
    clock.mockReturnValue(1000);
    const organisations = minimum.getActiveOrganisations();
    await firstValueFrom(organisations);
    await expect(firstValueFrom(organisations)).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-1' })]);
    expect(handle).toHaveBeenCalledOnce();
    clock.mockReturnValue(1001);
    await expect(firstValueFrom(organisations)).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-2' })]);
  });

  it('refreshes an expired synchronous HTTP response when the same stream is subscribed again', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const handle = vi.fn()
      .mockReturnValueOnce(of(new HttpResponse({ body: [office] })))
      .mockReturnValueOnce(of(new HttpResponse({ body: [otherOffice] })));
    const service = new OrganisationService(new HttpClient({ handle }), config);
    const organisations = service.getActiveOrganisations();
    await expect(firstValueFrom(organisations)).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-1' })]);
    clock.mockReturnValue(1000 + ttl - 1);
    await expect(firstValueFrom(organisations)).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-1' })]);
    expect(handle).toHaveBeenCalledOnce();

    clock.mockReturnValue(1000 + ttl);
    await expect(firstValueFrom(organisations)).resolves.toEqual([expect.objectContaining({ organisationIdentifier: 'org-2' })]);
    expect(handle).toHaveBeenCalledTimes(2);
  });
});

describe('OrganisationService Toolkit source parity', () => {
  it('maps every asserted contact field from the first organisation address', async () => {
    const { service, http } = httpService();
    const result = firstValueFrom(service.getActiveOrganisations());
    http.expectOne(url).flush([{
      organisationIdentifier: 'org-source',
      name: 'Source organisation',
      contactInformation: [{
        addressLine1: '12',
        addressLine2: 'Nithdale Role',
        addressLine3: '',
        townCity: 'Liverpool',
        county: 'Merseyside',
        country: 'UK',
        postCode: 'L15 5AX',
        dxAddress: []
      }]
    }]);

    await expect(result).resolves.toEqual([expect.objectContaining({
      organisationIdentifier: 'org-source',
      name: 'Source organisation',
      addressLine1: '12',
      addressLine2: 'Nithdale Role',
      addressLine3: '',
      townCity: 'Liverpool',
      postCode: 'L15 5AX'
    })]);
    http.verify();
  });
});
