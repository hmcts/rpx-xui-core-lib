import type { ReadCookieService } from '../../../services/cookie/read-cookie-service';

export function readEventLanguage(cookies: ReadCookieService): 'en' | 'cy' {
  return cookies.getCookie('exui-preferred-language')?.trim() === 'cy' ? 'cy' : 'en';
}
