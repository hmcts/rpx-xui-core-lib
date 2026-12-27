import type { UserAccessType } from '@hmcts/rpx-xui-core-lib/case/models';

export interface UserDetails {
  caseRoles?: string;
  email: string;
  firstName: string;
  idamId: string;
  lastName: string;
  userAccessTypes?: UserAccessType[];
}
