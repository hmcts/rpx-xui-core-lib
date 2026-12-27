import { SessionStorageService } from './services/session/session-storage.service';
import { safeJsonParse } from './json-utils';
import type { UserInfo } from '@hmcts/rpx-xui-core-lib/case/current-user';

export const USER_DETAILS = 'userDetails';
export const PUI_CASE_MANAGER = 'pui-case-manager';
export const JUDGE = 'judge';


export function getUserDetails(sessionStorageService: SessionStorageService): UserInfo | null {
  const item = sessionStorageService?.getItem(USER_DETAILS);
  return safeJsonParse(item, null);
}

export function isInternalUser(sessionStorageService: SessionStorageService): boolean {
  const userDetails = getUserDetails(sessionStorageService);
  return !!userDetails?.roles
    && !(userDetails.roles.includes(PUI_CASE_MANAGER)
      || userDetails.roles.some((role: string) => role.toLowerCase().includes(JUDGE)));
}

export function isJudiciaryUser(sessionStorageService: SessionStorageService): boolean {
  const userDetails = getUserDetails(sessionStorageService);
  return !!userDetails?.roles
    && (userDetails.roles.some((role: string) => role.toLowerCase().includes(JUDGE)));
}

export function isWorkAllocationUser(sessionStorageService: SessionStorageService): boolean {
  const roles = getUserDetails(sessionStorageService)?.roles;
  return !!roles
    && !roles.includes(PUI_CASE_MANAGER)
    && ['caseworker-ia-iacjudge', 'caseworker-ia-caseofficer', 'caseworker-ia-admofficer',
      'caseworker-civil', 'caseworker-privatelaw'].some(role => roles.includes(role));
}
