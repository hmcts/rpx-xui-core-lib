import { describe, expect, it } from 'vitest';
import { isInternalUser } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

const storage = (roles?: string[]) => ({
  getItem: () => roles === undefined ? null : JSON.stringify({ roles })
}) as unknown as Parameters<typeof isInternalUser>[0];

describe('Toolkit internal-user parity', () => {
  it('rejects missing user details', () => {
    expect(isInternalUser(storage())).toBe(false);
  });

  it('accepts a user with no roles', () => {
    expect(isInternalUser(storage([]))).toBe(true);
  });

  it('rejects a case manager', () => {
    expect(isInternalUser(storage(['pui-case-manager']))).toBe(false);
  });

  it('rejects a judge role', () => {
    expect(isInternalUser(storage(['some-judge-role']))).toBe(false);
  });

  it('accepts an unrelated role', () => {
    expect(isInternalUser(storage(['some-other-role']))).toBe(true);
  });

  it('follows the source assertion for an enforcement-named role', () => {
    expect(isInternalUser(storage(['some-enforcement-role']))).toBe(true);
  });
});
