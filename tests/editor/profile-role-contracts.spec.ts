import { describe, expect, it } from 'vitest';
import { Profile } from '../../projects/core-lib/case/editor-source/lib/shared/domain/profile/profile.model';

function profileWithRoles(roles: unknown): Profile {
  return Object.assign(new Profile(), { user: { idam: { roles } } }) as Profile;
}

describe('Profile role predicates', () => {
  it('returns false when user, IDAM data or roles are absent or empty', () => {
    const profiles = [
      new Profile(),
      Object.assign(new Profile(), { user: {} }),
      Object.assign(new Profile(), { user: { idam: {} } }),
      profileWithRoles('not-an-array'),
      profileWithRoles([])
    ];

    for (const profile of profiles) {
      expect(profile.isSolicitor()).toBe(false);
      expect(profile.isCourtAdmin()).toBe(false);
    }
  });

  it('recognises only role names ending in the solicitor or court-admin suffix', () => {
    const solicitor = profileWithRoles(['caseworker', 'pui-solicitor']);
    const courtAdmin = profileWithRoles(['pui-courtadmin']);
    const unrelated = profileWithRoles(['solicitor-assistant', 'courtadmin-assistant']);

    expect(solicitor.isSolicitor()).toBe(true);
    expect(solicitor.isCourtAdmin()).toBe(false);
    expect(courtAdmin.isSolicitor()).toBe(false);
    expect(courtAdmin.isCourtAdmin()).toBe(true);
    expect(unrelated.isSolicitor()).toBe(false);
    expect(unrelated.isCourtAdmin()).toBe(false);
  });
});
