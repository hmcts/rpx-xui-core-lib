import { describe, expect, it } from 'vitest';
import { FlagType } from '../../projects/core-lib/case/read-fields/lib/shared/domain/case-flag/flag-type.model';

export const registered = true;

function flag(flagCode: string, path: string[], childFlags: FlagType[] = []): FlagType {
  return Object.assign(new FlagType(), {
    name: `Flag ${flagCode}`,
    name_cy: `Fflag ${flagCode}`,
    hearingRelevant: false,
    flagComment: false,
    defaultStatus: 'Active',
    externallyAvailable: false,
    flagCode,
    isParent: true,
    Path: path,
    childFlags,
    listOfValuesLength: 0,
    listOfValues: []
  });
}

describe('FlagType Toolkit source parity', () => {
  it('returns a matching nested flag and its parent path', () => {
    const child = flag('A1', ['Party, A']);
    const parent = flag('A', ['Party'], [child]);
    const requested = flag('A1', ['Party, A']);
    const otherChild = flag('B1', ['Party, B']);
    const otherParent = flag('B', ['Party'], [otherChild]);

    const [result, path] = FlagType.searchPathByFlagTypeObject(requested, [parent, otherParent]);

    expect(result).toEqual(child);
    expect(path).toEqual([parent]);
  });

  it('returns false and an empty path when the flag cannot be found', () => {
    const requested = flag('A1', ['Party, A']);
    const existing = [
      flag('A', ['Party']),
      flag('B', ['Party'], [flag('B1', ['Party, B'])])
    ];

    const [result, path] = FlagType.searchPathByFlagTypeObject(requested, existing);

    expect(result).toBe(false);
    expect(path).toEqual([]);
  });
});
