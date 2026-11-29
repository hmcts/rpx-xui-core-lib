import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { HEADER_PROFILE_CACHE, HEADER_PROFILE_NOTIFIER, HeaderBarComponent } from '@hmcts/rpx-xui-core-lib/case/editor-header';
import { headerProfileProviders } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-editor.module';
import { ProfileNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.notifier';
import { ProfileService } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.service';

describe('Editor Header profile integration', () => {
  it('keeps the editor cleanup tokens bound to its existing service instances', () => {
    const profileService = { clearProfileCache: vi.fn() } as unknown as ProfileService;
    const profileNotifier = { clearProfile: vi.fn() } as unknown as ProfileNotifier;
    TestBed.configureTestingModule({ providers: [
      { provide: ProfileService, useValue: profileService },
      { provide: ProfileNotifier, useValue: profileNotifier },
      ...headerProfileProviders,
    ] });

    expect(TestBed.inject(HEADER_PROFILE_CACHE)).toBe(profileService);
    expect(TestBed.inject(HEADER_PROFILE_NOTIFIER)).toBe(profileNotifier);
  });

  it('clears cache then profile state when sign-out is requested', () => {
    const calls: string[] = [];
    const component = new HeaderBarComponent(
      { clearProfileCache: () => calls.push('cache') },
      { clearProfile: () => calls.push('profile') }
    );

    component.signOut();

    expect(calls).toEqual(['cache', 'profile']);
  });

  it('still handles sign-out when the optional profile providers are absent', () => {
    expect(() => new HeaderBarComponent(null, null).signOut()).not.toThrow();
  });

  it('preserves cleanup failure order by stopping when cache cleanup throws', () => {
    const notifier = { clearProfile: vi.fn() };
    const failure = new Error('cache cleanup failed');
    const component = new HeaderBarComponent({ clearProfileCache: () => { throw failure; } }, notifier);

    expect(() => component.signOut()).toThrow(failure);
    expect(notifier.clearProfile).not.toHaveBeenCalled();
  });
});
