import { describe, expect, it } from 'vitest';
import { QueryListData } from '@hmcts/rpx-xui-core-lib/case/query-read';
import type { CaseQueriesCollection, QueryMessage } from '@hmcts/rpx-xui-core-lib/case/query-read';

export const registered = true;

const messageRelationships = [
  { id: '111-111' },
  { id: '222-222', parentId: '111-111' },
  { id: '333-333', parentId: '222-222' },
  { id: '444-444', parentId: '333-333' },
  { id: '555-555', parentId: '444-444' }
];

const caseMessages: QueryMessage[] = messageRelationships.map((relationship, index) => ({
  id: `ccd-case-message-id-00${index + 1}`,
  value: {
    ...relationship,
    name: `Name ${index + 1}`,
    body: `Body ${index + 1}`,
    isHearingRelated: 'No',
    createdOn: new Date('2024-03-01T10:00:00Z'),
    createdBy: 'Person A'
  }
}));

const threadedCollection: CaseQueriesCollection = {
  partyName: 'Applicant Ada',
  roleOnCase: 'Respondent',
  caseMessages
};

describe('Toolkit QueryListData parity', () => {
  it('preserves the collection roleOnCase through the public model', () => {
    const collection: CaseQueriesCollection = {
      partyName: 'Applicant Ada',
      roleOnCase: 'Respondent',
      caseMessages: []
    };

    expect(new QueryListData(collection).roleOnCase).toBe('Respondent');
  });

  it('retains the collection party and exposes only the root query', () => {
    const queryList = new QueryListData(threadedCollection);

    expect(queryList.partyName).toBe('Applicant Ada');
    expect(queryList.roleOnCase).toBe('Respondent');
    expect(queryList.queries.map(query => query.id)).toEqual(['111-111']);
  });

  it('links nested replies by domain message IDs across CCD collection items', () => {
    const [rootQuery] = new QueryListData(threadedCollection).queries;

    expect(rootQuery.children.map(query => query.id)).toEqual(['222-222']);
    expect(rootQuery.children[0]).toMatchObject({
      children: [{
        id: '333-333',
        children: [{
          id: '444-444',
          children: [{ id: '555-555', children: [] }]
        }]
      }]
    });
  });
});
