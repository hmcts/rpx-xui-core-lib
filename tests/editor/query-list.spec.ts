import { describe, expect, it } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { QueryCreateContext, QueryListItem } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models';
import { QueryManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/query-management.service';
import { QueryListComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-list/query-list.component';

export const registered = true;

describe('Query list migration contract', () => {
  it('sorts text and dates in both directions', () => {
    const component = new QueryListComponent();
    component.queryListData = { queries: [{ subject: 'B', lastSubmittedDate: new Date('2024-01-02') }, { subject: 'A', lastSubmittedDate: new Date('2024-01-01') }] } as unknown as typeof component.queryListData;
    const subject = component.displayedColumns.find(column => column.name === 'subject');
    const date = component.displayedColumns.find(column => column.name === 'lastSubmittedDate');
    component.sortTable(subject);
    expect(component.queryListData.queries.map(query => query.subject)).toEqual(['A', 'B']);
    component.sortTable(subject);
    expect(component.queryListData.queries.map(query => query.subject)).toEqual(['B', 'A']);
    component.sortTable(date);
    expect(component.queryListData.queries.map(query => query.subject)).toEqual(['A', 'B']);
    component.sortTable(date);
    expect(component.queryListData.queries.map(query => query.subject)).toEqual(['B', 'A']);
  });
  it.each([
    { label: 'a new query', context: QueryCreateContext.NEW_QUERY, messageType: QueryCreateContext.FOLLOWUP, closeQuery: false },
    { label: 'a response', context: QueryCreateContext.RESPOND, messageType: QueryCreateContext.RESPOND, closeQuery: true },
    { label: 'a response with closeQuery false', context: QueryCreateContext.RESPOND, messageType: QueryCreateContext.RESPOND, closeQuery: false },
    { label: 'a followup', context: QueryCreateContext.FOLLOWUP, messageType: QueryCreateContext.FOLLOWUP, closeQuery: false },
  ])('writes the supported collection payload for $label and retains the historical staff marker', ({ context, messageType, closeQuery }) => {
    const isNew = context === QueryCreateContext.NEW_QUERY;
    const user: Record<string, unknown> = { id: 'staff-user', name: 'Staff author', roles: ['caseworker-example'] };
    const session = { getItem: (key: string) => key === 'userDetails' ? JSON.stringify(user) : null };
    const service = new QueryManagementService(...[{}, session] as unknown as ConstructorParameters<typeof QueryManagementService>);
    expect(service.isInternalUser()).toBe(true);
    const original = Object.assign(new QueryListItem(), {
      id: 'existing-message', subject: 'Original subject', body: 'Original body', isHmctsStaff: 'Yes', name: 'Original author',
      isHearingRelated: 'Yes', hearingDate: '2026-12-02', createdBy: 'original-user', createdOn: new Date('2026-11-28T00:00:00Z'),
    });
    const previous = { id: 'existing-collection-item', value: original };
    service.fieldId = 'caseQueries';
    service.caseQueriesCollections = [{ partyName: 'Original party', roleOnCase: 'Applicant', caseMessages: [previous] }];
    const form = new FormGroup({
      subject: new FormControl(' New subject '), body: new FormControl(' New body '),
      isHearingRelated: new FormControl(true), hearingDate: new FormControl('2026-12-03'),
      closeQuery: new FormControl(closeQuery),
      attachments: new FormControl([{
        originalDocumentName: 'attachment.txt',
        _links: { self: { href: 'https://example.invalid/document' }, binary: { href: 'https://example.invalid/document/binary' } },
      }]),
    });

    const payload = service.generateCaseQueriesCollectionData(form, context, original, original.id);
    expect(Object.keys(payload)).toEqual(['caseQueries']);
    const collection = payload.caseQueries;
    expect(collection.partyName).toBe('Original party');
    expect(collection.roleOnCase).toBe(isNew ? '' : 'Applicant');
    const [submitted, retained] = isNew ? collection.caseMessages : [...collection.caseMessages].reverse();
    expect(collection.caseMessages).toHaveLength(2);
    expect(retained).toBe(previous);
    expect(retained.value.isHmctsStaff).toBe('Yes');
    expect(QueryListItem.isHmctsStaffUser(original)).toBe(true);
    expect(submitted.id).toBeNull();
    expect(submitted.value.id).not.toBe(original.id);
    expect(Object.hasOwn(submitted.value, 'isHmctsStaff')).toBe(false);
    expect(submitted.value).toEqual({
      id: expect.stringMatching(/^[a-f0-9-]{36}$/i),
      subject: isNew ? 'New subject' : 'Original subject',
      name: 'Staff author',
      body: 'New body',
      attachments: [{ id: null, value: {
        document_filename: 'attachment.txt', document_url: 'https://example.invalid/document',
        document_binary_url: 'https://example.invalid/document/binary',
      } }],
      isHearingRelated: 'Yes',
      hearingDate: isNew ? '2026-12-03' : '2026-12-02',
      createdOn: expect.any(Date),
      createdBy: 'staff-user',
      messageType,
      ...(isNew ? {} : { parentId: original.id, isClosed: closeQuery ? 'Yes' : 'No' }),
    });

    if (context === QueryCreateContext.RESPOND) {
      Object.assign(user, { uid: 'response-author-id', name: undefined, forename: 'Response', surname: 'Author' });
      const fallbackCollection = service.generateCaseQueriesCollectionData(form, context, original, original.id).caseQueries;
      const fallbackMessage = fallbackCollection.caseMessages.at(-1)?.value;

      expect(fallbackMessage).toMatchObject({ name: 'Response Author', createdBy: 'response-author-id' });
    }
  });
});
