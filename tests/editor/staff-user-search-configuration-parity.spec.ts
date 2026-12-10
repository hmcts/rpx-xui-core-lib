import { describe, expect, it } from 'vitest';
import { parseStaffUserSearchConfiguration } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

describe('Staff-user search configuration parity', () => {
  it.each([
    ['a single staff category', '#ARGUMENT(CATEGORY-ADMIN)', {
      valid: true,
      configuration: { roleCategories: ['ADMIN'], staffRoleCategories: ['ADMIN'], includesJudicial: false }
    }],
    ['trimmed multiple staff categories', '#ARGUMENT(CATEGORY-ADMIN, CATEGORY-CTSC)', {
      valid: true,
      configuration: { roleCategories: ['ADMIN', 'CTSC'], staffRoleCategories: ['ADMIN', 'CTSC'], includesJudicial: false }
    }],
    ['the LEGAL-OPS alias', '#ARGUMENT(CATEGORY-LEGAL-OPS)', {
      valid: true,
      configuration: { roleCategories: ['LEGAL_OPERATIONS'], staffRoleCategories: ['LEGAL_OPERATIONS'], includesJudicial: false }
    }],
    ['an ignored region token', '#ARGUMENT(CATEGORY-LEGAL-OPS,CATEGORY-ADMIN,REGION-1235)', {
      valid: true,
      configuration: { roleCategories: ['LEGAL_OPERATIONS', 'ADMIN'], staffRoleCategories: ['LEGAL_OPERATIONS', 'ADMIN'], includesJudicial: false }
    }],
    ['deduplicated categories in their original order', '#ARGUMENT(CATEGORY-CTSC,CATEGORY-ADMIN,CATEGORY-CTSC,REGION-1,REGION-1)', {
      valid: true,
      configuration: { roleCategories: ['CTSC', 'ADMIN'], staffRoleCategories: ['CTSC', 'ADMIN'], includesJudicial: false }
    }],
    ['a judicial category', '#ARGUMENT(CATEGORY-JUDICIAL)', {
      valid: true,
      configuration: { roleCategories: ['JUDICIAL'], staffRoleCategories: [], includesJudicial: true }
    }],
    ['mixed staff and judicial categories', '#ARGUMENT(CATEGORY-ADMIN,CATEGORY-JUDICIAL,REGION-3)', {
      valid: true,
      configuration: { roleCategories: ['ADMIN', 'JUDICIAL'], staffRoleCategories: ['ADMIN'], includesJudicial: true }
    }]
  ] as const)('parses %s', (_scenario, parameter, expected) => {
    expect(parseStaffUserSearchConfiguration(parameter)).toEqual(expected);
  });

  it.each([
    ['missing input', undefined],
    ['empty input', ''],
    ['whitespace-only input', ' '],
    ['missing argument wrapper', 'CATEGORY-ADMIN'],
    ['empty argument wrapper', '#ARGUMENT()'],
    ['missing closing parenthesis', '#ARGUMENT(CATEGORY-ADMIN'],
    ['a leading empty category', '#ARGUMENT(,CATEGORY-ADMIN)'],
    ['a trailing empty category', '#ARGUMENT(CATEGORY-ADMIN,)'],
    ['an empty category between values', '#ARGUMENT(CATEGORY-ADMIN,,CATEGORY-CTSC)'],
    ['a region-only configuration', '#ARGUMENT(REGION-1235)'],
    ['a region token without a value', '#ARGUMENT(REGION-)'],
    ['a category token without a value', '#ARGUMENT(CATEGORY-)'],
    ['an unprefixed role category', '#ARGUMENT(ADMIN)'],
    ['the unsupported ALL category', '#ARGUMENT(CATEGORY-ALL)'],
    ['the unsupported PROFESSIONAL category', '#ARGUMENT(CATEGORY-PROFESSIONAL)'],
    ['the unsupported CITIZEN category', '#ARGUMENT(CATEGORY-CITIZEN)'],
    ['a lower-case category', '#ARGUMENT(CATEGORY-admin)'],
    ['an unknown category', '#ARGUMENT(CATEGORY-UNKNOWN)'],
    ['a mixed known and unknown category list', '#ARGUMENT(CATEGORY-ADMIN,CATEGORY-UNKNOWN)']
  ] as const)('rejects %s', (_scenario, parameter) => {
    expect(parseStaffUserSearchConfiguration(parameter)).toEqual({ valid: false, error: 'INVALID_ROLE_CATEGORIES' });
  });
});
