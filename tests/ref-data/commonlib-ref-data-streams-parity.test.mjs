import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstValueFrom, of } from 'rxjs';
import { RefDataDataAccessService, RefDataService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';

function createDataAccess(regions, services) {
  const dataAccess = Object.create(RefDataDataAccessService.prototype);
  Object.assign(dataAccess, {
    getRegions: () => of(regions),
    getServices: () => of(services),
    getLocations: () => of([]),
    getLocationsByServiceCode: () => of({ court_venues: [] }),
  });
  return dataAccess;
}

test('CommonLib RefData regions stream forwards the supplied region records', async () => {
  const regions = [
    { region_id: 'region-north', description: 'Synthetic North' },
    { region_id: 'region-south', description: 'Synthetic South' },
  ];
  const service = new RefDataService(createDataAccess(regions, []));

  assert.deepEqual(await firstValueFrom(service.regions$), regions);
});

test('CommonLib RefData services stream forwards the supplied service records', async () => {
  const services = [
    { service_id: 701, service_code: 'SYN-A', service_description: 'Synthetic Service A' },
    { service_id: 702, service_code: 'SYN-B', service_description: 'Synthetic Service B' },
  ];
  const service = new RefDataService(createDataAccess([], services));

  assert.deepEqual(await firstValueFrom(service.services$), services);
});
