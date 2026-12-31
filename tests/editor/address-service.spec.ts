import { describe, expect, it, vi } from 'vitest';
import { firstValueFrom, of } from 'rxjs';
import { AddressesService as PublicAddressesService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AddressesService } from '../../projects/core-lib/case/editor-source/lib/shared/services/addresses/addresses.service';
import { AddressParser } from '../../projects/core-lib/case/editor-source/lib/shared/services/addresses/address-parser';

export const registered = true;

describe('Address lookup migration contract', () => {
  it('preserves RD06 address lines and the Welsh country name', () => {
    const result = new AddressParser().parse({ CLASSIFICATION_CODE: 'RD06', SUB_BUILDING_NAME: 'Unit 2', ORGANISATION_NAME: 'Court', BUILDING_NAME: 'Hall', BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'High Street', POST_TOWN: 'Cardiff', POSTCODE: 'CF1', LANGUAGE: 'cy', COUNTRY_CODE: 'w' });
    expect(result.AddressLine1).toBe('Unit 2 Court');
    expect(result.AddressLine2).toBe('Hall');
    expect(result.AddressLine3).toBe('10 High Street');
    expect(result.Country).toBe('Deyrnas Unedig');
  });
  it('uses the postcode lookup and formats returned address lines', async () => {
    const http = { get: vi.fn().mockReturnValue(of({ results: [{ DPA: { BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'DOWNING STREET', POST_TOWN: 'LONDON', POSTCODE: 'SW1A 2AA' } }] })) };
    type Dependencies = ConstructorParameters<typeof AddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new AddressesService(http as unknown as Dependencies[0], config as unknown as Dependencies[1]);
    const result = await firstValueFrom(service.getAddressesForPostcode('SW1A 2AA'));
    expect(http.get).toHaveBeenCalledWith('/lookup/SW1A 2AA', undefined, false);
    expect(result[0].AddressLine1).toBe('10 Downing Street');
    expect(result[0].PostTown).toBe('London');
    expect(result[0].PostCode).toBe('SW1A 2AA');
  });

  it('should expect Country to be in welsh if Language and country code are welsh', async () => {
    const http = { get: vi.fn().mockReturnValue(of({ results: [
      { DPA: { BUILDING_NUMBER: '1', THOROUGHFARE_NAME: 'HIGH STREET', POST_TOWN: 'CARDIFF', POSTCODE: 'CF10 1AA' } },
      { DPA: {
        CLASSIFICATION_CODE: 'C',
        LANGUAGE: 'CY',
        COUNTRY_CODE: 'W',
        POSTCODE: 'CF24 0RZ',
        POST_TOWN: 'CAERDYDD'
      } }
    ] })) };
    type Dependencies = ConstructorParameters<typeof AddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new AddressesService(http as unknown as Dependencies[0], config as unknown as Dependencies[1]);

    const result = await firstValueFrom(service.getAddressesForPostcode('CF24 0RZ'));

    expect(http.get).toHaveBeenCalledWith('/lookup/CF24 0RZ', undefined, false);
    expect(result[result.length - 1].Country).toBe('Deyrnas Unedig');
  });

  it('preserves every postcode result in service order while normalizing each record', async () => {
    const additionalBuildings = Array.from({ length: 18 }, (_, index) => String(index + 2));
    const http = { get: vi.fn().mockReturnValue(of({ results: [
      { DPA: { ORGANISATION_NAME: 'FIRST OFFICE', BUILDING_NUMBER: '1', THOROUGHFARE_NAME: 'MAIN ROAD', POST_TOWN: 'LEEDS', POSTCODE: 'LS1 1AA' } },
      { DPA: { SUB_BUILDING_NAME: 'FLAT 2', BUILDING_NUMBER: '8', THOROUGHFARE_NAME: 'HIGH STREET', POST_TOWN: 'CARDIFF', POSTCODE: 'CF1 2BB' } },
      { DPA: { BUILDING_NAME: 'OLD HALL', THOROUGHFARE_NAME: 'CHURCH LANE', POST_TOWN: 'YORK', POSTCODE: 'YO1 3CC' } },
      ...additionalBuildings.map(BUILDING_NUMBER => ({
        DPA: { BUILDING_NUMBER, THOROUGHFARE_NAME: 'MAIN ROAD', POST_TOWN: 'LEEDS', POSTCODE: 'LS1 1AA' }
      }))
    ] })) };
    type Dependencies = ConstructorParameters<typeof PublicAddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new PublicAddressesService(http as unknown as Dependencies[0], config as unknown as Dependencies[1]);

    const result = await firstValueFrom(service.getAddressesForPostcode('LS1 1AA'));

    expect(http.get).toHaveBeenCalledExactlyOnceWith('/lookup/LS1 1AA', undefined, false);
    expect(result).toHaveLength(21);
    expect(result.map(({ AddressLine1, AddressLine2, PostCode }) => [AddressLine1, AddressLine2, PostCode])).toEqual([
      ['First Office', '1 Main Road', 'LS1 1AA'],
      ['Flat 2 8 High Street', '', 'CF1 2BB'],
      ['Old Hall', 'Church Lane', 'YO1 3CC'],
      ...additionalBuildings.map(number => [`${number} Main Road`, '', 'LS1 1AA'])
    ]);
  });

  it('shifts remaining lines upward and removes null or empty source fields', async () => {
    const record: Record<string, string | null | undefined> = {
      ORGANISATION_NAME: null,
      BUILDING_NAME: '',
      DEPARTMENT_NAME: undefined,
      PO_BOX_NUMBER: null,
      SUB_BUILDING_NAME: '',
      BUILDING_NUMBER: null,
      THOROUGHFARE_NAME: '',
      DEPENDENT_LOCALITY: 'NORTH DISTRICT',
      DOUBLE_DEPENDENT_LOCALITY: null,
      DEPENDENT_THOROUGHFARE_NAME: '',
      POST_TOWN: 'LEEDS',
      POSTCODE: 'LS1 1AA',
    };
    const http = { get: vi.fn().mockReturnValue(of({ results: [{ DPA: record }] })) };
    type Dependencies = ConstructorParameters<typeof AddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new AddressesService(http as unknown as Dependencies[0], config as unknown as Dependencies[1]);

    const [address] = await firstValueFrom(service.getAddressesForPostcode('LS1 1AA'));

    expect(address.AddressLine1).toBe('North District');
    expect(address.AddressLine2).toBe('');
    expect(address.AddressLine3).toBe('');
    expect(address.PostTown).toBe('Leeds');
    expect(address.PostCode).toBe('LS1 1AA');
    expect(JSON.stringify(address)).not.toMatch(/null|undefined/);
  });

  it('reports a subscriber error for a malformed array lookup response', async () => {
    const http = { get: vi.fn().mockReturnValue(of([])) };
    type Dependencies = ConstructorParameters<typeof PublicAddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new PublicAddressesService(
      http as unknown as Dependencies[0], config as unknown as Dependencies[1]
    );

    await expect(firstValueFrom(service.getAddressesForPostcode('LS1 1AA'))).rejects.toBeInstanceOf(Error);
    expect(http.get).toHaveBeenCalledExactlyOnceWith('/lookup/LS1 1AA', undefined, false);
  });

  it('Address lookup additive contract returns an empty list for a valid zero-result response', async () => {
    const http = { get: vi.fn().mockReturnValue(of({ results: [] })) };
    type Dependencies = ConstructorParameters<typeof PublicAddressesService>;
    const config = { getPostcodeLookupUrl: () => '/lookup/${postcode}' };
    const service = new PublicAddressesService(
      http as unknown as Dependencies[0], config as unknown as Dependencies[1]
    );

    await expect(firstValueFrom(service.getAddressesForPostcode('LS1 1AA'))).resolves.toEqual([]);
    expect(http.get).toHaveBeenCalledExactlyOnceWith('/lookup/LS1 1AA', undefined, false);
  });
});
