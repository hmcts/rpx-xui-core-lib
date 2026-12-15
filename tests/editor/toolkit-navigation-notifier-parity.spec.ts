import { describe, expect, it } from 'vitest';
import { NavigationNotifierService, NavigationOrigin } from '@hmcts/rpx-xui-core-lib/case/feedback/state';

export const registered = true;

describe('Toolkit NavigationNotifierService parity', () => {
  it('emits the DRAFT_DELETED origin unchanged on the public navigation stream', () => {
    const service = new NavigationNotifierService();
    const observed: unknown[] = [];
    const subscription = service.navigation.subscribe(value => observed.push(value));

    try {
      const origin = { action: NavigationOrigin.DRAFT_DELETED };
      service.announceNavigation(origin);

      expect(observed).toHaveLength(2);
      expect(observed[1]).toBe(origin);
    } finally {
      subscription.unsubscribe();
    }
  });
});
