import { describe, expect, it } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { QueryManagementUtils } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/utils/query-management.utils';
import { QueryListItem } from '../../projects/core-lib/case/query-read/lib/query-management/models/query-list/query-list-item/query-list-item.model';
import { QueryCreateContext } from '../../projects/core-lib/case/query-read/lib/query-management/models/query-create-context.enum';

export const registered = true;

describe('Query management utility migration contract', () => {
  const form = () => new FormGroup({
    subject: new FormControl(' Subject '),
    body: new FormControl(' Body '),
    isHearingRelated: new FormControl(false),
    hearingDate: new FormControl(null),
    attachments: new FormControl([]),
  });

  it('prefers uid over id when both user identifiers are present', () => {
    const message = QueryManagementUtils.getNewQueryData(form(), {
      uid: 'preferred-uid', id: 'fallback-id', name: 'Morgan Lee',
    }, 'No');

    expect(message.createdBy).toBe('preferred-uid');
    expect(message.name).toBe('Morgan Lee');
  });

  it('uses the forename and surname when display name is missing', () => {
    const message = QueryManagementUtils.getNewQueryData(form(), {
      uid: 'preferred-uid', forename: 'Morgan', surname: 'Lee',
    }, 'No');

    expect(message.createdBy).toBe('preferred-uid');
    expect(message.name).toBe('Morgan Lee');
  });

  it('preserves the author fallback in a FOLLOWUP payload', () => {
    const query = new QueryListItem();
    query.subject = 'Follow up';
    query.id = 'query-001';
    query.isHearingRelated = 'No';
    query.hearingDate = '';

    const followupForm = new FormGroup({
      body: new FormControl('Follow-up body'),
      attachments: new FormControl([]),
      closeQuery: new FormControl(false),
    });

    const message = QueryManagementUtils.getRespondOrFollowupQueryData(
      followupForm,
      query,
      { uid: 'followup-author-id', forename: 'Charlie', surname: 'Doe' },
      QueryCreateContext.FOLLOWUP,
      'No',
    );

    expect(message).toMatchObject({
      name: 'Charlie Doe',
      createdBy: 'followup-author-id',
      messageType: QueryCreateContext.FOLLOWUP,
    });
  });

  it('falls back to id when uid is missing and display name is unavailable', () => {
    const message = QueryManagementUtils.getNewQueryData(form(), {
      id: 'fallback-id', forename: 'Morgan', surname: 'Lee',
    }, 'No');

    expect(message.createdBy).toBe('fallback-id');
    expect(message.name).toBe('Morgan Lee');
  });

  it('leaves messageType undefined when an unknown response type is supplied', () => {
    const queryItem = new QueryListItem();
    queryItem.subject = 'Sub';
    queryItem.id = 'q1';
    queryItem.isHearingRelated = 'No';
    queryItem.hearingDate = '';

    const queryForm = new FormGroup({
      body: new FormControl('Some body'),
      attachments: new FormControl([]),
      closeQuery: new FormControl(false),
    });

    const message = QueryManagementUtils.getRespondOrFollowupQueryData(
      queryForm,
      queryItem,
      { uid: 'abc123', name: 'Test User' },
      'INVALID_TYPE',
      'No',
    );

    expect(message.messageType).toBeUndefined();
  });

  it('rejects empty objects and non-object values as non-empty query collections', () => {
    for (const value of [{}, null, undefined, 'collection', 123, []]) {
      expect(QueryManagementUtils.isNonEmptyObject(value)).toBe(false);
    }
    expect(QueryManagementUtils.isNonEmptyObject({ caseMessages: [] })).toBe(true);
  });

  it('extracts only a populated editable case-level Complex query collection', () => {
    const field = {
      field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
      display_context: 'MANDATORY',
      value: { caseMessages: [] as unknown[], partyName: '', roleOnCase: '' },
    };

    type QueryField = Parameters<typeof QueryManagementUtils.extractCaseQueriesFromCaseField>[0];
    expect(QueryManagementUtils.extractCaseQueriesFromCaseField(field as unknown as QueryField)).toBe(field.value);
    expect(QueryManagementUtils.extractCaseQueriesFromCaseField({
      ...field, value: {},
    } as unknown as QueryField)).toBeNull();
    expect(QueryManagementUtils.extractCaseQueriesFromCaseField({
      ...field, value: null,
    } as unknown as QueryField)).toBeNull();
    expect(QueryManagementUtils.extractCaseQueriesFromCaseField({
      ...field, display_context: 'READONLY',
    } as unknown as QueryField)).toBeNull();
  });
});
