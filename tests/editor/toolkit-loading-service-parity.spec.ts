import { describe, expect, it } from 'vitest';
import { LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

describe('Toolkit LoadingService parity', () => {
  it('clears the shared spinner after no-argument unregister', () => {
    const loading = new LoadingService();
    const spinner = loading.register();

    loading.addSharedSpinner(spinner);
    expect(loading.hasSharedSpinner()).toBe(true);

    loading.unregisterSharedSpinner();

    expect(loading.hasSharedSpinner()).toBe(false);
  });
});
