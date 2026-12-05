import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { WindowService } from '../../projects/core-lib/case/editor-source/lib/shared/services/window/window.service';

describe('Deferred media viewer handoff', () => {
  const token = 'synthetic-token';
  let child: { closed: boolean; opener: Window | null; postMessage: Mock; close: Mock };
  type DeferredWindowService = WindowService & {
    openOnNewTabWithDeferredMessage: (url: string, token: string) => { deliver: (message: string) => void; cancel: () => void } | null
  };
  let service: DeferredWindowService;

  beforeEach(() => {
    vi.useFakeTimers();
    child = { closed: false, opener: window, postMessage: vi.fn(), close: vi.fn(() => { child.closed = true; }) };
    vi.spyOn(window, 'open').mockReturnValue(child as unknown as Window);
    service = new WindowService() as unknown as DeferredWindowService;
  });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it('opens the popup synchronously and sends data only after it is ready', () => {
    const handoff = service.openOnNewTabWithDeferredMessage('/viewer', token);
    expect(window.open).toHaveBeenCalledWith('/viewer', '_blank');
    expect(child.postMessage).not.toHaveBeenCalled();

    handoff?.deliver('case details ready');
    expect(child.postMessage).toHaveBeenCalledExactlyOnceWith(
      { type: 'MEDIA_VIEWER_HANDOFF', token, payload: 'case details ready' }, window.location.origin
    );
    const acknowledgement = new Event('message');
    Object.defineProperties(acknowledgement, {
      origin: { value: window.location.origin },
      source: { value: child },
      data: { value: { type: 'MEDIA_VIEWER_HANDOFF_RECEIVED', token } }
    });
    window.dispatchEvent(acknowledgement);
    expect(child.opener).toBeNull();
  });

  it('closes the reserved popup when loading its case data fails', () => {
    const handoff = service.openOnNewTabWithDeferredMessage('/viewer', token);
    handoff?.cancel();

    expect(child.close).toHaveBeenCalledOnce();
    expect(child.closed).toBe(true);
    expect(child.postMessage).not.toHaveBeenCalled();
  });
});
