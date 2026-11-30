import { describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';
import { Profile, ProfileNotifier, ProfileResolver } from '@hmcts/rpx-xui-core-lib/case/editor-source';

function createResolver(notifier = new ProfileNotifier()) {
  const response = new Subject<Profile>();
  const service = { get: vi.fn(() => response) };
  const resolver = new ProfileResolver(
    service as unknown as ConstructorParameters<typeof ProfileResolver>[0], notifier
  );
  return { response, service, resolver, notifier };
}

function profile(id: string): Profile {
  return Object.assign(new Profile(), {
    user: { idam: { id, email: `${id}@example.invalid`, forename: 'Example', surname: 'User', roles: [] } }
  });
}

describe('Profile resolver and notifier lifecycle', () => {
  it('announces the same resolved profile before delivering it to the route subscriber', () => {
    const { resolver, response, service, notifier } = createResolver();
    const received: Profile[] = [];
    const order: string[] = [];
    const notifications = notifier.profile.subscribe(value => { received.push(value); order.push('notifier'); });
    order.length = 0;
    const resolved = vi.fn((value: Profile) => {
      expect(notifier.profileSource.value).toBe(value);
      order.push('resolver');
    });
    const subscription = resolver.resolve().subscribe(resolved);
    expect(service.get).toHaveBeenCalledOnce();
    expect(resolved).not.toHaveBeenCalled();

    const current = profile('current-user');
    response.next(current);
    expect(received.at(-1)).toBe(current);
    expect(resolved).toHaveBeenCalledExactlyOnceWith(current);
    expect(order).toEqual(['notifier', 'resolver']);
    subscription.unsubscribe();
    notifications.unsubscribe();
  });

  it('propagates a failed resolution without announcing a replacement for the retained profile', () => {
    const notifier = new ProfileNotifier();
    const retained = profile('retained-user');
    notifier.announceProfile(retained);
    const received: Profile[] = [];
    const notifications = notifier.profile.subscribe(value => received.push(value));
    const { resolver, response } = createResolver(notifier);
    const resolved = vi.fn();
    const rejected = vi.fn();
    resolver.resolve().subscribe({ next: resolved, error: rejected });
    const failure = new Error('Profile service unavailable');

    response.error(failure);
    expect(rejected).toHaveBeenCalledExactlyOnceWith(failure);
    expect(resolved).not.toHaveBeenCalled();
    expect(received).toEqual([retained]);
    expect(notifier.profileSource.value).toBe(retained);
    notifications.unsubscribe();
  });

  it('allows the route subscriber to cancel a pending resolution without announcing late data', () => {
    const { resolver, response, notifier } = createResolver();
    const initial = notifier.profileSource.value;
    const resolved = vi.fn();
    const subscription = resolver.resolve().subscribe(resolved);
    expect(response.observed).toBe(true);

    subscription.unsubscribe();
    expect(response.observed).toBe(false);
    response.next(profile('late-user'));
    expect(resolved).not.toHaveBeenCalled();
    expect(notifier.profileSource.value).toBe(initial);
  });

  it('clears the notified profile explicitly and exposes the cleared value to later subscribers', () => {
    const notifier = new ProfileNotifier();
    const previous = profile('signed-out-user');
    notifier.announceProfile(previous);
    const received: Profile[] = [];
    const subscription = notifier.profile.subscribe(value => received.push(value));

    notifier.clearProfile();
    const cleared = notifier.profileSource.value;
    expect(cleared).toBeInstanceOf(Profile);
    expect(cleared).not.toBe(previous);
    expect(cleared.user).toBeUndefined();
    expect(received).toEqual([previous, cleared]);
    const late = vi.fn();
    const lateSubscription = notifier.profile.subscribe(late);
    expect(late).toHaveBeenCalledExactlyOnceWith(cleared);
    subscription.unsubscribe();
    lateSubscription.unsubscribe();
  });
});
