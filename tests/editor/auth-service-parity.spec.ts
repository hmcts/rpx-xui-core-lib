import { describe, expect, it } from 'vitest';
import { AbstractAppConfig, AuthService } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

describe('AuthService login redirect migration contract', () => {
  it('builds the IDAM login URL with an encoded redirect URI from the current origin', () => {
    const loginUrl = 'http://idam/login';
    const clientId = 'some_client_id';
    const location = { origin: 'http://localhost', href: '' };
    const document = { location } as unknown as Document;
    const config = {
      getLoginUrl: () => loginUrl,
      getOAuth2ClientId: () => clientId
    } as AbstractAppConfig;
    const service = new AuthService(config, document);

    expect(service.redirectUri()).toBe('http://localhost/oauth2redirect');

    service.signIn();

    expect(location.href).toBe(
      'http://idam/login?response_type=code&client_id=some_client_id&redirect_uri=http%3A%2F%2Flocalhost%2Foauth2redirect'
    );
  });
});
