import { Inject, Injectable, InjectionToken, Optional } from '@angular/core';
import { Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import type { UserDetails } from './domain/user/user-details.model';
import type { UserInfo } from './domain/user/user-info.model';
import { safeJsonParse } from '@hmcts/rpx-xui-core-lib/util/json';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { scrubStoredCredentials } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

type SelectorBackedStore<State> = {
  select<Selection>(selector: (state: State) => Selection): Observable<Selection>;
};

type ObservableBackedStore<State> = Pick<Observable<State>, 'pipe'>;

function isSelectorBackedStore<State>(store: ObservableBackedStore<State> | SelectorBackedStore<State>): store is SelectorBackedStore<State> {
  return 'select' in store && typeof store.select === 'function';
}

/** The session holds UserInfo and non-sensitive UserDetails fields under the legacy key. */
export const USER_INFO_SESSION_KEY = 'userDetails';
export const CURRENT_USER_DETAILS = new InjectionToken<Observable<UserDetails>>('CURRENT_USER_DETAILS');

interface SessionState {
  transientToken: string | null;
  transientUserId: string | null;
  detailsLoaded: boolean;
  revision: number;
}

interface StoredCurrentUser extends UserInfo {
  canShareCases?: UserDetails['canShareCases'];
  sessionTimeout?: UserDetails['sessionTimeout'];
  roleAssignmentInfo?: UserDetails['roleAssignmentInfo'];
}

@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  private static sessionStates = new WeakMap<object, SessionState>();
  private static nextSessionRevision = 0;
  private static noStateRevision = 0;

  constructor(
    private readonly sessionStorage: SessionStorageService,
    @Optional() @Inject(CURRENT_USER_DETAILS) private readonly details$?: Observable<UserDetails>
  ) {}

  /** Synchronous identity data, available before the application store has loaded. */
  public getUserInfo(): UserInfo | null {
    return CurrentUserService.readUserInfo(this.sessionStorage);
  }

  public setUserInfo(userInfo: UserInfo): void {
    CurrentUserService.writeUserInfo(this.sessionStorage, userInfo);
  }

  /** Session identity together with API-only permissions and assignments. */
  public getUserDetails(): Observable<UserDetails> {
    if (!this.details$) {
      throw new Error('CURRENT_USER_DETAILS has not been provided');
    }
    return this.details$;
  }

  public getUserInfo$(): Observable<UserInfo | null> {
    return this.getUserDetails().pipe(map((details) => details?.userInfo ?? null));
  }

  public static parseUserInfo(value: string | null): UserInfo | null {
    const stored = CurrentUserService.parseStoredCurrentUser(value);
    return CurrentUserService.userInfoFromStored(stored);
  }

  public static readUserInfo(storage: Pick<Storage, 'getItem'>): UserInfo | null {
    return CurrentUserService.parseUserInfo(storage?.getItem(USER_INFO_SESSION_KEY));
  }

  public static readUserId(storage: Pick<Storage, 'getItem'>): string | null {
    const userInfo = CurrentUserService.readUserInfo(storage);
    return userInfo?.id || userInfo?.uid || null;
  }

  public static writeUserInfo(storage: Pick<Storage, 'setItem'>, userInfo: UserInfo): void {
    const state = CurrentUserService.stateFor(storage);
    state.transientToken = null;
    state.transientUserId = null;
    storage.setItem(USER_INFO_SESSION_KEY, JSON.stringify(CurrentUserService.toSessionUserInfo(userInfo)));
    state.transientToken = userInfo.token ?? null;
    state.transientUserId = userInfo.id || userInfo.uid || null;
    state.revision = ++CurrentUserService.nextSessionRevision;
  }

  /** Remove sensitive fields left by an older app version without changing the user record. */
  public static scrubStoredUserInfo(storage: Pick<Storage, 'getItem' | 'setItem'>): void {
    const stored = CurrentUserService.parseStoredCurrentUser(storage.getItem(USER_INFO_SESSION_KEY));
    if (stored) scrubStoredCredentials(storage, USER_INFO_SESSION_KEY, stored);
  }

  /** Persist identity, permissions, assignments, and timeout in one session record. */
  public static setUserDetails(storage: Pick<Storage, 'setItem'>, details: UserDetails): void {
    if (!details.userInfo) {
      throw new Error('UserDetails.userInfo is required when storing a session');
    }
    const state = CurrentUserService.stateFor(storage);
    state.transientToken = null;
    state.transientUserId = null;
    const stored: StoredCurrentUser = {
      ...CurrentUserService.toSessionUserInfo(details.userInfo),
      canShareCases: details.canShareCases,
      sessionTimeout: details.sessionTimeout,
      roleAssignmentInfo: details.roleAssignmentInfo
    };
    storage.setItem(USER_INFO_SESSION_KEY, JSON.stringify(stored));
    state.transientToken = details.userInfo.token ?? null;
    state.transientUserId = details.userInfo.id || details.userInfo.uid || null;
    state.detailsLoaded = true;
    state.revision = ++CurrentUserService.nextSessionRevision;
  }

  public static readUserDetails(storage: Pick<Storage, 'getItem'>): UserDetails {
    if (!CurrentUserService.sessionStates.get(storage)?.detailsLoaded) {
      return {
        canShareCases: false,
        sessionTimeout: { idleModalDisplayTime: 0, totalIdleTime: 0 },
        userInfo: null
      };
    }
    const stored = CurrentUserService.parseStoredCurrentUser(storage.getItem(USER_INFO_SESSION_KEY));
    return {
      canShareCases: stored?.canShareCases ?? false,
      sessionTimeout: stored?.sessionTimeout ?? { idleModalDisplayTime: 0, totalIdleTime: 0 },
      roleAssignmentInfo: stored?.roleAssignmentInfo,
      userInfo: CurrentUserService.userInfoFromStored(stored)
    };
  }

  public static resetUserDetails(storage?: object): void {
    if (storage) {
      CurrentUserService.sessionStates.set(storage, {
        transientToken: null, transientUserId: null, detailsLoaded: false,
        revision: ++CurrentUserService.nextSessionRevision
      });
    } else {
      CurrentUserService.sessionStates = new WeakMap<object, SessionState>();
      CurrentUserService.noStateRevision = ++CurrentUserService.nextSessionRevision;
    }
  }

  /** The bearer token stays in memory and is only available for the current session user. */
  public static getTransientToken(storage: Pick<Storage, 'getItem'>): string | null {
    const userId = CurrentUserService.readUserId(storage);
    const state = CurrentUserService.sessionStates.get(storage);
    return userId && userId === state?.transientUserId ? state.transientToken : null;
  }

  /** Opaque revision of this storage object's in-memory session, including credential refreshes. */
  public static getSessionRevision(storage: object): number {
    return CurrentUserService.sessionStates.get(storage)?.revision ?? CurrentUserService.noStateRevision;
  }

  /** Non-secret revision of the current in-memory token and identity. */
  public static getTransientGeneration(storage: Pick<Storage, 'getItem'>): number | null {
    const userId = CurrentUserService.readUserId(storage);
    const state = CurrentUserService.sessionStates.get(storage);
    return userId && userId === state?.transientUserId && state.transientToken ? state.revision : null;
  }

  /** An absent session is valid; a present but malformed value is not. */
  public static isStoredUserInfoValid(storage: Pick<Storage, 'getItem'>): boolean {
    const value = storage.getItem(USER_INFO_SESSION_KEY);
    return !value || CurrentUserService.parseUserInfo(value) !== null;
  }

  /**
   * Adapter for selector-backed applications. It preserves the selector's exact consumer-owned result
   * without importing NgRx or imposing a Core-owned application-state type.
   */
  public static selectUserDetails<State, SelectedDetails = UserDetails>(
    store: ObservableBackedStore<State> | SelectorBackedStore<State>,
    selector: (state: State) => SelectedDetails
  ): Observable<SelectedDetails> {
    if (isSelectorBackedStore(store)) {
      return store.select(selector);
    }
    return store.pipe(map(selector), distinctUntilChanged());
  }

  private static stateFor(storage: object): SessionState {
    let state = CurrentUserService.sessionStates.get(storage);
    if (!state) {
      state = { transientToken: null, transientUserId: null, detailsLoaded: false, revision: 0 };
      CurrentUserService.sessionStates.set(storage, state);
    }
    return state;
  }

  private static toSessionUserInfo(userInfo: UserInfo): UserInfo {
    const sessionUserInfo = { ...userInfo };
    delete sessionUserInfo.token;
    delete sessionUserInfo.iss;
    delete sessionUserInfo.ssoProvider;
    delete sessionUserInfo.sub;
    delete sessionUserInfo.subname;
    return sessionUserInfo;
  }

  private static parseStoredCurrentUser(value: string | null): StoredCurrentUser | null {
    const parsed = safeJsonParse<unknown>(value, null);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as StoredCurrentUser;
  }

  private static userInfoFromStored(stored: StoredCurrentUser | null): UserInfo | null {
    if (!stored) return null;
    const userInfo = { ...stored };
    delete userInfo.canShareCases;
    delete userInfo.sessionTimeout;
    delete userInfo.roleAssignmentInfo;
    delete userInfo.token;
    delete userInfo.iss;
    delete userInfo.ssoProvider;
    delete userInfo.sub;
    delete userInfo.subname;
    return userInfo;
  }
}
