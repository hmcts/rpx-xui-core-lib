import { describe, expect, it } from 'vitest';
import { CaseFlagStatus, CaseField, FlagDetail, FlagsWithFormGroupPath } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  hasActivePvpFlag,
  hasActivePvpFlagInCaseFields,
  hasPvpFlag,
  isActivePvpFlag,
  isPvpFlag,
  prioritisePvpFlags,
  prioritisePvpParties,
  PVP_FLAG_CODE
} from '../../projects/core-lib/case/flags-read/lib/case-flag/utils/case-flag-priority.utils';

export const registered = true;

function flag(overrides: Partial<FlagDetail> = {}): FlagDetail {
  return { flagCode: PVP_FLAG_CODE, status: CaseFlagStatus.ACTIVE, dateTimeCreated: '2026-01-01T00:00:00Z', ...overrides } as FlagDetail;
}

function field(type: Record<string, unknown>, value: unknown, id = 'field'): CaseField {
  return { id, field_type: type, value } as unknown as CaseField;
}

function flagValue(details: unknown[]): FlagsWithFormGroupPath {
  return { flags: { details } } as unknown as FlagsWithFormGroupPath;
}

function partyFlags(name: string, details?: FlagDetail[]): FlagsWithFormGroupPath {
  return { flags: { partyName: name, details } } as unknown as FlagsWithFormGroupPath;
}

describe('Case flag priority migration contract', () => {
  it('recognises only the configured PVP code and active status', () => {
    expect(isPvpFlag(flag())).toBe(true);
    expect(isPvpFlag(flag({ flagCode: 'OTHER' }))).toBe(false);
    expect(isPvpFlag(undefined as unknown as FlagDetail)).toBe(false);
    expect(isActivePvpFlag(flag())).toBe(true);
    expect(isActivePvpFlag(flag({ status: CaseFlagStatus.INACTIVE }))).toBe(false);
    expect(isActivePvpFlag(flag({ flagCode: 'OTHER' }))).toBe(false);
  });

  it('handles absent flag collections and detects active PVP details', () => {
    expect(hasPvpFlag(undefined as unknown as FlagsWithFormGroupPath)).toBe(false);
    expect(hasPvpFlag({} as FlagsWithFormGroupPath)).toBe(false);
    expect(hasPvpFlag(flagValue([flag({ flagCode: 'OTHER' })]))).toBe(false);
    expect(hasPvpFlag(flagValue([flag({ flagCode: 'OTHER' }), flag()]))).toBe(true);
    expect(hasActivePvpFlag(flagValue([flag({ status: CaseFlagStatus.INACTIVE })]))).toBe(false);
    expect(hasActivePvpFlag(flagValue([flag()]))).toBe(true);
  });

  it('puts active PVP flags first and sorts all remaining flags newest first', () => {
    const oldest = flag({ flagCode: 'OTHER', dateTimeCreated: '2025-01-01T00:00:00Z' });
    const inactivePvp = flag({ status: CaseFlagStatus.INACTIVE, dateTimeCreated: '2026-03-01T00:00:00Z' });
    const newestOther = flag({ flagCode: 'OTHER', dateTimeCreated: new Date('2026-04-01T00:00:00Z') });
    const activePvp = flag({ dateTimeCreated: '2020-01-01T00:00:00Z' });

    expect(prioritisePvpFlags([oldest, inactivePvp, newestOther, activePvp])).toEqual([activePvp, newestOther, inactivePvp, oldest]);
    expect(prioritisePvpFlags()).toEqual([]);
  });

  it('prioritises parties with active PVP flags and retains their original flag list', () => {
    const activeParty = flagValue([flag()]);
    const inactiveParty = flagValue([flag({ status: CaseFlagStatus.INACTIVE })]);
    const noDetails = { flags: {} } as FlagsWithFormGroupPath;
    const originalDetails = activeParty.flags.details;

    const result = prioritisePvpParties([inactiveParty, noDetails, activeParty]);

    expect(result[0].flags.details).toEqual(originalDetails);
    expect(result[1].flags.details).toEqual(inactiveParty.flags.details);
    expect(result[2].flags.details).toBeUndefined();
    expect(activeParty.flags.details).toBe(originalDetails);
    expect(prioritisePvpParties()).toEqual([]);
  });

  it('keeps stable order within the active-PVP and non-PVP party groups', () => {
    const result = prioritisePvpParties([
      partyFlags('PartyA', [flag()]),
      partyFlags('PartyB', [flag({ flagCode: 'OTHER' })]),
      partyFlags('PartyC', [flag()]),
      partyFlags('PartyD', [flag({ flagCode: 'OTHER' })])
    ]);
    expect(result.map(party => party.flags.partyName)).toEqual(['PartyA', 'PartyC', 'PartyB', 'PartyD']);
  });

  it('preserves a single party when it has no flags', () => {
    const input = [partyFlags('PartyA', [])];
    const result = prioritisePvpParties(input);
    expect(result.map(party => party.flags.partyName)).toEqual(['PartyA']);
    expect(result[0].flags.details).toEqual([]);
  });

  it('preserves party order when multiple parties have no flags', () => {
    const result = prioritisePvpParties([
      partyFlags('PartyA', []), partyFlags('PartyB'), partyFlags('PartyC', [])
    ]);
    expect(result.map(party => party.flags.partyName)).toEqual(['PartyA', 'PartyB', 'PartyC']);
    expect(result.map(party => party.flags.details)).toEqual([[], undefined, []]);
  });

  it('sorts each party flags by date without changing party order', () => {
    const result = prioritisePvpParties([
      partyFlags('PartyA', [
        flag({ flagCode: 'OTHER', dateTimeCreated: '2022-01-01T00:00:00Z' }),
        flag({ flagCode: 'OTHER', dateTimeCreated: '2024-01-01T00:00:00Z' })
      ]),
      partyFlags('PartyB', [flag({ flagCode: 'OTHER' })]),
      partyFlags('PartyC', [
        flag({ flagCode: 'OTHER', dateTimeCreated: '2021-01-01T00:00:00Z' }),
        flag({ flagCode: 'OTHER', dateTimeCreated: '2023-01-01T00:00:00Z' })
      ])
    ]);
    expect(result.map(party => party.flags.partyName)).toEqual(['PartyA', 'PartyB', 'PartyC']);
    expect(result[0].flags.details?.map(item => item.dateTimeCreated)).toEqual([
      '2024-01-01T00:00:00Z', '2022-01-01T00:00:00Z'
    ]);
    expect(result[2].flags.details?.map(item => item.dateTimeCreated)).toEqual([
      '2023-01-01T00:00:00Z', '2021-01-01T00:00:00Z'
    ]);
  });

  it('finds direct flags fields and excludes flag launchers and empty fields', () => {
    const directFlag = field({ id: 'Flags', type: 'Complex' }, { details: [flag()] });
    const flagLauncher = field({ type: 'FlagLauncher' }, { details: [flag()] });
    const empty = field({ type: 'Complex', id: 'Flags' }, undefined);
    const simple = field({ type: 'Text' }, 'not a flag');

    expect(hasActivePvpFlagInCaseFields([flagLauncher, empty, simple, directFlag])).toBe(true);
    expect(hasActivePvpFlagInCaseFields([flagLauncher, empty, simple])).toBe(false);
    expect(hasActivePvpFlagInCaseFields()).toBe(false);
  });

  it('recurses into nested complex values and safely rejects empty or malformed complex data', () => {
    const nestedFlags = field({ id: 'Flags', type: 'Complex' }, { details: [flag()] }, 'nestedFlags');
    const complex = field({ type: 'Complex', complex_fields: [{ id: 'nestedFlags', ...nestedFlags }] }, { nestedFlags: { details: [flag()] } });
    const emptyComplex = field({ type: 'Complex', complex_fields: [{ id: 'missing' }] }, {});
    const noDefinition = field({ type: 'Complex' }, { nestedFlags: { details: [flag()] } });

    expect(hasActivePvpFlagInCaseFields([complex])).toBe(true);
    expect(hasActivePvpFlagInCaseFields([emptyComplex, noDefinition])).toBe(false);
  });

  it('checks flags collections and ignores invalid collection values', () => {
    const flagsCollection = field({ type: 'Collection', collection_field_type: { id: 'Flags', type: 'Complex' } }, [
      { value: { details: [flag({ status: CaseFlagStatus.INACTIVE })] } },
      { value: { details: [flag()] } }
    ]);
    const emptyCollection = field({ type: 'Collection', collection_field_type: { id: 'Flags', type: 'Complex' } }, []);
    const malformedCollection = field({ type: 'Collection', collection_field_type: { id: 'Flags', type: 'Complex' } }, {});

    expect(hasActivePvpFlagInCaseFields([flagsCollection])).toBe(true);
    expect(hasActivePvpFlagInCaseFields([emptyCollection, malformedCollection])).toBe(false);
  });

  it('recurses through collections of complex rows and ignores unsupported collection types', () => {
    const rows = field({ type: 'Collection', collection_field_type: {
      type: 'Complex', complex_fields: [{ id: 'caseFlags', field_type: { type: 'Complex', id: 'Flags' } }]
    } }, [
      { value: { caseFlags: { details: [flag()] } } }
    ]);
    const unsupported = field({ type: 'Collection', collection_field_type: { type: 'Text' } }, [{ value: { details: [flag()] } }]);

    expect(hasActivePvpFlagInCaseFields([rows])).toBe(true);
    expect(hasActivePvpFlagInCaseFields([unsupported])).toBe(false);
  });
});
