import { describe, expect, it, vi } from 'vitest';
import { firstValueFrom, of } from 'rxjs';
import { CaseFlagRefdataService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-flag/case-flag-refdata.service';
import { RefdataCaseFlagType } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-flag/refdata-case-flag-type.enum';

export const registered = true;

describe('Case flag reference data migration contract', () => {
  it('requests flag data with the supplied service, type, language and visibility filters', async () => {
    const flags = [{ FlagDetails: [{ flagCode: 'F1' }] }];
    const get = vi.fn(() => of({ flags }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('ABA1', RefdataCaseFlagType.CASE, true, true))).resolves.toBe(flags[0].FlagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/ABA1?flag-type=CASE&welsh-required=Y&available-external-flag=Y',
      { observe: 'body' }
    );
  });

  it('requests party flags without Welsh requirement or external-only filtering when omitted', async () => {
    const flagDetails = [{ flagCode: 'F2' }];
    const get = vi.fn(() => of({ flags: [{ FlagDetails: flagDetails }] }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('ABA2', RefdataCaseFlagType.PARTY))).resolves.toBe(flagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/ABA2?flag-type=PARTY&available-external-flag=N',
      { observe: 'body' }
    );
  });

  it('requests Welsh party flags without external-only filtering and returns FlagDetails', async () => {
    const flagDetails = [{ flagCode: 'F-welsh-party' }];
    const get = vi.fn(() => of({ flags: [{ FlagDetails: flagDetails }] }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('BBA3', RefdataCaseFlagType.PARTY, true))).resolves.toBe(flagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/BBA3?flag-type=PARTY&welsh-required=Y&available-external-flag=N',
      { observe: 'body' }
    );
  });

  it('requests the service-ID-only URL and returns FlagDetails', async () => {
    const flagDetails = [{ flagCode: 'F-default' }];
    const get = vi.fn(() => of({ flags: [{ FlagDetails: flagDetails }] }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('BBA3'))).resolves.toBe(flagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/BBA3?available-external-flag=N',
      { observe: 'body' }
    );
  });

  it('requests flags without Welsh translations when explicitly disabled', async () => {
    const flagDetails = [{ flagCode: 'F3' }];
    const get = vi.fn(() => of({ flags: [{ FlagDetails: flagDetails }] }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('BBA3', null, false))).resolves.toBe(flagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/BBA3?welsh-required=N&available-external-flag=N',
      { observe: 'body' }
    );
  });

  it('requests external flags when Welsh translations are explicitly disabled', async () => {
    const flagDetails = [{ flagCode: 'F4' }];
    const get = vi.fn(() => of({ flags: [{ FlagDetails: flagDetails }] }));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: () => 'https://refdata.test/flags/:sid' } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('BBA3', null, false, true))).resolves.toBe(flagDetails);
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'https://refdata.test/flags/BBA3?welsh-required=N&available-external-flag=Y',
      { observe: 'body' }
    );
  });

  it('rejects empty or malformed flag responses through the observable error channel', async () => {
    for (const body of [null, {}, { flags: [] }, { flags: [null] }, { flags: [{}] }, { flags: [{ FlagDetails: [] }] }]) {
      const service = new CaseFlagRefdataService(
        { get: () => of(body) } as never,
        { getCaseFlagsRefdataApiUrl: () => '/flags/:sid' } as never
      );
      await expect(firstValueFrom(service.getCaseFlagsRefdata('ABA1'))).rejects.toThrow('No flag types could be retrieved');
    }
  });

  it('returns null when reference-data endpoints are not configured', async () => {
    const get = vi.fn();
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: (): string | null => null, getLocationRefApiUrl: (): string | null => null } as never
    );

    await expect(firstValueFrom(service.getCaseFlagsRefdata('ABA1'))).resolves.toBeNull();
    await expect(firstValueFrom(service.getHmctsServiceDetailsByServiceName('Divorce'))).resolves.toBeNull();
    await expect(firstValueFrom(service.getHmctsServiceDetailsByCaseType('CaseType'))).resolves.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('looks up service names and case types using their established query keys', () => {
    const get = vi.fn((url: string) => of([{ service_code: url }]));
    const service = new CaseFlagRefdataService(
      { get } as never,
      { getCaseFlagsRefdataApiUrl: (): string | null => null, getLocationRefApiUrl: (): string | null => 'https://refdata.test/location' } as never
    );

    service.getHmctsServiceDetailsByServiceName('Divorce,Probate');
    service.getHmctsServiceDetailsByServiceName();
    service.getHmctsServiceDetailsByCaseType('FinancialRemedy');
    service.getHmctsServiceDetailsByCaseType();

    expect(get.mock.calls.map(([url]) => url)).toEqual([
      'https://refdata.test/location/orgServices?ccdServiceNames=Divorce,Probate',
      'https://refdata.test/location/orgServices',
      'https://refdata.test/location/orgServices?ccdCaseType=FinancialRemedy',
      'https://refdata.test/location/orgServices'
    ]);
  });
});
