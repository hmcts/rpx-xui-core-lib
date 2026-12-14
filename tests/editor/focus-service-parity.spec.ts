import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusService } from '@hmcts/rpx-xui-core-lib/case/feedback/state';

export const registered = true;

describe('Toolkit FocusService parity', () => {
  afterEach(() => vi.restoreAllMocks());

  it('looks up the configured target and does nothing when it is absent', () => {
    const lookup = vi.spyOn(document, 'getElementById').mockReturnValue(null);
    const service = new FocusService();

    service.focus();

    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith(service.elementIdToFocus);
  });

  it('looks up the configured target and focuses it when present', () => {
    const target = document.createElement('button');
    const focus = vi.spyOn(target, 'focus');
    const lookup = vi.spyOn(document, 'getElementById').mockReturnValue(target);
    const service = new FocusService();

    service.focus();

    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith(service.elementIdToFocus);
    expect(focus).toHaveBeenCalledOnce();
  });
});
