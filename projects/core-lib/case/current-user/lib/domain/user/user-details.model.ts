import type { UserInfo } from './user-info.model';
import type { RoleAssignmentInfo } from './role-assignment-info.model';

export interface UserDetails {
  sessionTimeout: { idleModalDisplayTime: number; totalIdleTime: number };
  canShareCases: boolean;
  userInfo: UserInfo | null;
  roleAssignmentInfo?: RoleAssignmentInfo[];
}
