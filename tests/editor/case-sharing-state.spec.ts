import { describe, expect, it } from 'vitest';
import { CaseSharingStateService } from '../../projects/core-lib/case/sharing-state/case-sharing-state.service';
import { SharedCase, UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';

export const registered = true;

const user = (email: string, idamId = email): UserDetails => ({
  email, idamId, firstName: email.split('@')[0], lastName: 'User'
});

describe('CaseSharingStateService state contract', () => {
  it('keeps read state and observable state synchronized for share, unshare and cancel', () => {
    const service = new CaseSharingStateService();
    const existing = user('existing@example.test');
    const added = user('added@example.test');
    service.setCases([{
      caseId: 'case-1', caseTitle: 'Case', sharedWith: [existing], pendingShares: [], pendingUnshares: []
    }]);
    const emissions: SharedCase[][] = [];
    service.state.subscribe(value => emissions.push(value));

    const shared = service.requestShare(added);
    expect(service.getCases()).toBe(shared);
    expect(service.getCases()[0].pendingShares).toEqual([added]);

    const unshared = service.requestUnshare(added);
    expect(service.getCases()).toBe(unshared);
    expect(service.getCases()[0].pendingShares).toEqual([]);

    service.requestUnshare(existing);
    expect(service.getCases()[0].pendingUnshares).toEqual([existing]);
    service.requestCancel('case-1', existing);
    expect(service.getCases()[0].pendingUnshares).toEqual([]);
    expect(emissions).toHaveLength(5);
  });

  it('emits immutable removals while preserving the final case and ignoring missing ids', () => {
    const service = new CaseSharingStateService();
    service.setCases([{ caseId: 'first-case', caseTitle: 'First case' }, { caseId: 'last-case', caseTitle: 'Last case' }]);
    const emissions: SharedCase[][] = [];
    const subscription = service.state.subscribe(value => emissions.push(value));
    const original = service.getCases();
    try {
      service.removeCase('missing');
      expect(service.getCases()).toBe(original);
      expect(emissions).toHaveLength(1);

      service.removeCase('first-case');
      const remaining = service.getCases();
      expect(remaining.map(item => item.caseId)).toEqual(['last-case']);
      expect(remaining).not.toBe(original);
      expect(original.map(item => item.caseId)).toEqual(['first-case', 'last-case']);
      expect(emissions).toHaveLength(2);
      expect(emissions[1]).toBe(remaining);

      service.removeCase('last-case');
      expect(service.getCases()).toBe(remaining);
      expect(emissions).toHaveLength(2);
    } finally { subscription.unsubscribe(); }
  });
});
