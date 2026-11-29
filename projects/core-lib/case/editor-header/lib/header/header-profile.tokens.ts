import { InjectionToken } from '@angular/core';

export interface HeaderProfileCache {
  clearProfileCache(): void;
}

export interface HeaderProfileNotifier {
  clearProfile(): void;
}

export const HEADER_PROFILE_CACHE = new InjectionToken<HeaderProfileCache>('HEADER_PROFILE_CACHE');
export const HEADER_PROFILE_NOTIFIER = new InjectionToken<HeaderProfileNotifier>('HEADER_PROFILE_NOTIFIER');
