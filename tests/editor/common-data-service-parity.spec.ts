import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CommonDataService, LovRefDataByServiceModel, LovRefDataModel, ServiceOrg } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

export const registered = true;

describe('CommonDataService public migration contract', () => {
  let service: CommonDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CommonDataService]
    });
    service = TestBed.inject(CommonDataService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('GETs reference data from the supplied URL and returns the typed response body', async () => {
    const response: LovRefDataByServiceModel = { list_of_values: [
      {
        category_key: 'DummyRefData1', key: 'dummyOne', value_en: 'Dummy Ref Data 1', value_cy: '',
        hint_text_en: 'dummy ref data reason 1', hint_text_cy: '', lov_order: 1,
        parent_category: '', parent_key: null, active_flag: 'Y', child_nodes: null
      } satisfies LovRefDataModel
    ] };
    const result = firstValueFrom(service.getRefData('/refData'));

    const request = http.expectOne('/refData');
    expect(request.request.method).toBe('GET');
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('GETs service organisation data from the supplied URL and returns the typed response body', async () => {
    const response: ServiceOrg[] = [{
      business_are: 'area', ccd_case_types: 'case Type', ccd_service_name: 'case name', jurisdiction: 'Civil',
      last_update: '22/08/1999', org_unit: 'unit', service_code: 'code', service_description: 'description',
      service_id: 39, service_short_description: 'short descr', sub_business_area: 'buss area'
    }];
    const result = firstValueFrom(service.getServiceOrgData('/refdata/location/orgServices?ccdCaseType=39'));

    const request = http.expectOne('/refdata/location/orgServices?ccdCaseType=39');
    expect(request.request.method).toBe('GET');
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('returns null for a null reference-data URL without sending a request', async () => {
    const result = await firstValueFrom(service.getRefData(null as unknown as string));
    expect(result).toBeNull();
    http.expectNone(() => true);
  });

  it('returns null for a null service-organisation URL without sending a request', async () => {
    const result = await firstValueFrom(service.getServiceOrgData(null as unknown as string));
    expect(result).toBeNull();
    http.expectNone(() => true);
  });
});
