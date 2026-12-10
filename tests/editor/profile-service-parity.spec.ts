import { HttpHeaders } from '@angular/common/http';
import { Subject, firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { Profile } from '../../projects/core-lib/case/editor-source/lib/shared/domain/profile/profile.model';
import { HttpService } from '../../projects/core-lib/case/editor-source/lib/shared/services/http/http.service';
import { ProfileService } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.service';

function setup() {
  const jurisdictions: Profile['jurisdictions'] = [
    { id: 'PROBATE', name: 'Probate', description: 'Synthetic jurisdiction', caseTypes: [] }
  ];
  const response = {
    user: { idam: { id: 'user-1', email: 'user@example.test', forename: 'Test', surname: 'User', roles: ['case-solicitor'] } },
    channels: ['web'],
    jurisdictions,
    default: { workbasket: { jurisdiction_id: 'PROBATE', case_type_id: 'Grant', state_id: 'Open' } }
  };
  const http = { get: vi.fn<HttpService['get']>(() => of(response)) };
  const config = { getCaseDataUrl: vi.fn(() => 'https://data.example.test') };
  const service = new ProfileService(http as unknown as HttpService, config as unknown as AbstractAppConfig);
  return { service, http, config, response };
}

function expectProfileHeaders(headers: HttpHeaders) {
  expect(headers.get('experimental')).toBe('true');
  expect(headers.get('Accept')).toBe(ProfileService.V2_MEDIATYPE_USER_PROFILE);
  expect(headers.get('Content-Type')).toBe('application/json');
}

describe('ProfileService Toolkit parity', () => {
  it('requests and transforms the server profile using the legacy endpoint and headers', async () => {
    const { service, http, config, response } = setup();
    const profile = await firstValueFrom(service.get());
    expect(config.getCaseDataUrl).toHaveBeenCalledOnce();
    expect(http.get).toHaveBeenCalledOnce();
    const [url, options] = http.get.mock.calls[0];
    expect(url).toBe('https://data.example.test/internal/profile');
    expect(options.observe).toBe('body');
    expectProfileHeaders(options.headers);
    expect(profile).toBeInstanceOf(Profile);
    expect(profile).toMatchObject(response);
    expect(profile.user).toEqual(response.user);
    expect(profile.channels).toEqual(response.channels);
    expect(profile.jurisdictions).toEqual(response.jurisdictions);
    expect(profile.default).toEqual(response.default);
    expect(profile.isSolicitor()).toBe(true);
  });

  it('shares one request and replays its result to later subscribers', async () => {
    const { service, http, response } = setup();
    const pending = new Subject<object>();
    http.get.mockReturnValue(pending.asObservable());
    const first: Profile[] = [];
    const second: Profile[] = [];
    service.get().subscribe(value => first.push(value));
    service.get().subscribe(value => second.push(value));
    expect(http.get).toHaveBeenCalledOnce();

    pending.next(response);
    pending.complete();
    const replayed = await firstValueFrom(service.get());
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(second[0]).toBe(first[0]);
    expect(replayed).toBe(first[0]);
    expect(http.get).toHaveBeenCalledOnce();
  });

  it('makes a fresh request after the profile cache is cleared', async () => {
    const { service, http } = setup();
    await firstValueFrom(service.get());
    service.clearProfileCache();
    await firstValueFrom(service.get());
    expect(http.get).toHaveBeenCalledTimes(2);
  });
});
