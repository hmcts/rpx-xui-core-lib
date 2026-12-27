import { afterEach, describe, expect, it, vi } from 'vitest';
import { WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WindowService as BrowserWindowService } from '@hmcts/rpx-xui-core-lib/browser/window';

const localStorageKey = 'core-window-service-parity-local';
const sessionStorageKey = 'core-window-service-parity-session';

export const registered = true;

describe('Toolkit WindowService parity', () => {
  const service = new WindowService();

  it('shares one injectable class token across the browser and compatibility entrypoints', () => {
    expect(BrowserWindowService).toBe(WindowService);
  });

  afterEach(() => {
    window.localStorage.removeItem(localStorageKey);
    window.sessionStorage.removeItem(sessionStorageKey);
    vi.restoreAllMocks();
  });

  it('persists and reads a local storage key and value', () => {
    service.setLocalStorage(localStorageKey, 'saved filters');

    expect(window.localStorage.getItem(localStorageKey)).toBe('saved filters');
    expect(service.getLocalStorage(localStorageKey)).toBe('saved filters');
  });

  it('removes the requested local storage key', () => {
    window.localStorage.setItem(localStorageKey, 'saved filters');

    service.removeLocalStorage(localStorageKey);

    expect(window.localStorage.getItem(localStorageKey)).toBeNull();
    expect(service.getLocalStorage(localStorageKey)).toBeNull();
  });

  it('reads the requested session storage key', () => {
    window.sessionStorage.setItem(sessionStorageKey, 'organisation details');

    expect(service.getSessionStorage(sessionStorageKey)).toBe('organisation details');
  });

  it('persists a session storage key and value', () => {
    service.setSessionStorage(sessionStorageKey, 'organisation details');

    expect(window.sessionStorage.getItem(sessionStorageKey)).toBe('organisation details');
  });

  it('opens a new tab with safe features and clears the returned popup opener', () => {
    const openedWindow = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(openedWindow);

    service.openOnNewTab('/viewer');

    expect(open).toHaveBeenCalledWith('/viewer', '_blank', 'noopener,noreferrer');
    expect(openedWindow.opener).toBeNull();
  });
});
