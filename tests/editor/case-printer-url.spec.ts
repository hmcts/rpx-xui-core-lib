import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { PrintUrlPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/printer/pipes/print-url.pipe';

export const registered = true;

const originalUserAgent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
const pipe = new PrintUrlPipe({ getPrintServiceUrl: () => '/print' } as unknown as AbstractAppConfig);
const remoteUrl = 'https://return-case-doc.ccd.reform.hmcts.net/jurisdictions/TEST/case-types/Test1/cases/1111222233334444';
const localUrl = '/print/jurisdictions/TEST/case-types/Test1/cases/1111222233334444';
const NativeURL = globalThis.URL;

function useUserAgent(userAgent: string): void {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
}

describe('Print URL migration contract', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'URL', { configurable: true, writable: true, value: NativeURL });
    if (originalUserAgent) Object.defineProperty(navigator, 'userAgent', originalUserAgent);
  });

  it.each([
    ['Internet Explorer before 11', 'Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1; WOW64; Trident/6.0)', false],
    ['Internet Explorer 11', 'Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko', false],
    ['a current browser', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/103.0.0.0 Safari/537.36', true]
  ])('rewrites the remote print pathname for %s', (_browser, userAgent, usesUrl) => {
    useUserAgent(userAgent);
    const urlCalls: string[] = [];
    if (!usesUrl) {
      Object.defineProperty(globalThis, 'URL', { configurable: true, writable: true, value: class {
        constructor() { throw new Error('Internet Explorer must not use the URL interface'); }
      } });
    } else {
      class TrackingURL extends NativeURL {
        constructor(input: string | URL, base?: string | URL) {
          urlCalls.push(String(input));
          super(input, base);
        }
      }
      Object.defineProperty(globalThis, 'URL', { configurable: true, writable: true, value: TrackingURL });
    }
    expect(pipe.transform(remoteUrl)).toBe(localUrl);
    if (usesUrl) expect(urlCalls).toEqual([remoteUrl]);
  });

  it.each([['null', null], ['undefined', undefined], ['an empty string', '']])(
    'preserves %s input', (_description, url) => {
      expect(pipe.transform(url as string)).toBe(url);
    }
  );
});
