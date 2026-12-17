import { describe, expect, it } from 'vitest';
import { isWorkAllocationUser } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

const storage = (roles?: string[]) => ({
  getItem: () => roles === undefined ? null : JSON.stringify({ roles })
}) as unknown as Parameters<typeof isWorkAllocationUser>[0];

describe('Toolkit work-allocation user parity', () => {
  it('rejects missing user details', () => {
    expect(isWorkAllocationUser(storage())).toBe(false);
  });

  it('rejects a user with no roles', () => {
    expect(isWorkAllocationUser(storage([]))).toBe(false);
  });

  it('rejects case managers even when they also have an eligible role', () => {
    expect(isWorkAllocationUser(storage(['pui-case-manager', 'caseworker-civil']))).toBe(false);
  });

  it('rejects an unrelated caseworker role', () => {
    expect(isWorkAllocationUser(storage(['caseworker']))).toBe(false);
  });

  it('accepts each of the five Toolkit work-allocation roles', () => {
    for (const role of ['caseworker-ia-iacjudge', 'caseworker-ia-caseofficer',
      'caseworker-ia-admofficer', 'caseworker-civil', 'caseworker-privatelaw']) {
      expect(isWorkAllocationUser(storage([role]))).toBe(true);
    }
  });
});
