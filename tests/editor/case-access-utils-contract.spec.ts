import { CaseAccessUtils, type RoleCategory } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';

export const registered = true;

describe('Case access public utility contract', () => {
  const utils = new CaseAccessUtils();

  it('maps every supported role keyword and returns no categories when roles are omitted', () => {
    expect(utils.getMappedRoleCategories()).toEqual([]);
    expect(utils.getMappedRoleCategories([
      'judge', 'solicitor', 'citizen', 'admin', 'ctsc', 'caseworker'
    ])).toEqual([
      'JUDICIAL', 'PROFESSIONAL', 'CITIZEN', 'ADMIN', 'CTSC', 'LEGAL_OPERATIONS'
    ]);
    expect(utils.getMappedRoleCategories(['caseworker-something', 'role22'])).toEqual(['LEGAL_OPERATIONS']);
    expect(utils.getMappedRoleCategories(['caseworker-admin', 'role22'])).toEqual(['ADMIN', 'LEGAL_OPERATIONS']);
  });

  it('maps the enforcement keyword to the enforcement role category', () => {
    expect(utils.getMappedRoleCategories(['enforcement', 'role22'])).toEqual(['ENFORCEMENT']);
  });

  it('builds the enforcement access-manager role name', () => {
    expect(utils.getAMRoleName('dummy', 'ENFORCEMENT')).toBe('dummy-access-enforcement');
  });

  it.each([
    [CaseAccessUtils.JUDGE_ROLE_CATEGORY, 'judiciary'],
    [CaseAccessUtils.PROFESSIONAL_ROLE_CATEGORY, 'professional'],
    [CaseAccessUtils.CITIZEN_ROLE_CATEGORY, 'citizen'],
    [CaseAccessUtils.ADMIN_ROLE_CATEGORY, 'admin'],
    [CaseAccessUtils.CTSC_ROLE_CATEGORY, 'ctsc'],
    [CaseAccessUtils.LEGAL_OPERATIONS_ROLE_CATEGORY, 'legal-ops']
  ] as const satisfies ReadonlyArray<readonly [RoleCategory, string]>)('builds the %s access-manager role name', (category, roleName) => {
    expect(utils.getAMRoleName('challenged', category)).toBe(`challenged-access-${roleName}`);
  });

  it('builds challenged and specific role-request payloads with the correct process and defaults', () => {
    const challengedDetails: { reason: number; caseReference: string | null; otherReason: string | null } = {
      reason: 2, caseReference: 'C-123', otherReason: null
    };
    const beginTime = new Date('2026-01-02T03:04:05.000Z');
    const endTime = new Date('2026-02-03T04:05:06.000Z');
    const challenged = utils.getAMPayload(
      'assigner-1', 'actor-1', 'challenged-access-legal-ops', 'LEGAL_OPERATIONS', 'CHALLENGED',
      'case-1', challengedDetails, beginTime, endTime, true
    );
    const specificDetails = { specificReason: 'case-related' };
    const specific = utils.getAMPayload(
      'assigner-2', 'actor-2', 'specific-access-judge', 'JUDICIAL', 'SPECIFIC', 'case-2', specificDetails
    );

    expect(challenged.roleRequest).toEqual({
      assignerId: 'assigner-1',
      process: 'challenged-access',
      reference: 'case-1/challenged-access-legal-ops/actor-1',
      replaceExisting: true
    });
    expect(challenged.requestedRoles[0]).toMatchObject({
      actorId: 'actor-1',
      roleName: 'challenged-access-legal-ops',
      roleCategory: 'LEGAL_OPERATIONS',
      grantType: 'CHALLENGED',
      beginTime,
      endTime,
      attributes: { caseId: 'case-1', isNew: true, accessReason: JSON.stringify(challengedDetails) }
    });
    expect(challenged.requestedRoles[0].notes[0]).toMatchObject({
      userId: 'assigner-1', comment: JSON.stringify(challengedDetails)
    });

    expect(specific.roleRequest.process).toBe('specific-access');
    expect(specific.roleRequest.reference).toBe('case-2/specific-access-judge/actor-2');
    expect(specific.requestedRoles[0]).toMatchObject({
      actorId: 'actor-2',
      roleCategory: 'JUDICIAL',
      grantType: 'SPECIFIC',
      beginTime: null,
      endTime: null,
      attributes: { caseId: 'case-2', isNew: false, accessReason: JSON.stringify(specificDetails) }
    });
  });
});
