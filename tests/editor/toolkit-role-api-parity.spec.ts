import { describe, expect, it } from 'vitest';
import { RoleCategory as CurrentUserRoleCategory } from '@hmcts/rpx-xui-core-lib/case/current-user';
import { AMRoleSuffix, RoleCategory, RoleKeyword } from '@hmcts/rpx-xui-core-lib/case/editor-source';

describe('Toolkit role runtime API', () => {
  it('exposes the pinned values from the editor-source entry and shares RoleCategory identity', () => {
    expect(RoleCategory).toEqual({
      JUDICIAL: 'JUDICIAL',
      LEGAL_OPERATIONS: 'LEGAL_OPERATIONS',
      ADMIN: 'ADMIN',
      CTSC: 'CTSC',
      PROFESSIONAL: 'PROFESSIONAL',
      CITIZEN: 'CITIZEN',
      ENFORCEMENT: 'ENFORCEMENT'
    });
    expect(AMRoleSuffix).toEqual({
      JUDICIARY: 'judiciary',
      ADMIN: 'admin',
      PROFESSIONAL: 'professional',
      LEGAL_OPERATIONS: 'legal-ops',
      CITIZEN: 'citizen',
      CTSC: 'ctsc',
      ENFORCEMENT: 'enforcement'
    });
    expect(RoleKeyword).toEqual({
      JUDGE: 'judge',
      ADMIN: 'admin',
      SOLICITOR: 'solicitor',
      CITIZEN: 'citizen',
      CTSC: 'ctsc',
      CASEWORKER: 'caseworker',
      ENFORCEMENT: 'enforcement'
    });
    expect(RoleCategory).toBe(CurrentUserRoleCategory);
  });
});
