import { describe, expect, it } from 'vitest';
import { CaseQueriesCollection, QueryListData } from '@hmcts/rpx-xui-core-lib/case/query-read';

export const registered = true;

describe('Toolkit QueryListData parity', () => {
  it('preserves the collection roleOnCase through the public model', () => {
    const collection: CaseQueriesCollection = {
      partyName: 'Applicant Ada',
      roleOnCase: 'Respondent',
      caseMessages: []
    };

    expect(new QueryListData(collection).roleOnCase).toBe('Respondent');
  });
});
