import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseEventTrigger, CaseView } from '../../projects/core-lib/case/editor-source/lib/shared/domain';
import { CASE_QUERIES_COLLECTION_ID, FIELD_TYPE_COMPLEX } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/constants/query-management.constants';
import { QueryCreateContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models';
import { QueryManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/query-management.service';

export const registered = true;

function createService(user?: object) {
  const values = new Map<string, string>();
  if (user) values.set('userDetails', JSON.stringify(user));
  const router = { navigate: vi.fn() };
  const storage = { getItem: (key: string) => values.get(key) ?? null };
  const service = new QueryManagementService(router as never, storage as never);
  Object.defineProperty(service, 'logger', { value: { error: vi.fn(), warn: vi.fn() } });
  return { service, router };
}

function queryField(id: string, value: object | null = { partyName: 'Case party', caseMessages: [] }) {
  return {
    id,
    field_type: { id: CASE_QUERIES_COLLECTION_ID, type: FIELD_TYPE_COMPLEX },
    display_context: 'OPTIONAL',
    value,
  };
}

function event(fields: unknown[], wizardPages?: unknown[]): CaseEventTrigger {
  return { case_fields: fields, wizard_pages: wizardPages } as unknown as CaseEventTrigger;
}

function details(jurisdiction?: string): CaseView {
  return { case_type: { jurisdiction: jurisdiction ? { id: jurisdiction } : undefined } } as unknown as CaseView;
}

function newQueryForm(): FormGroup {
  return new FormGroup({
    subject: new FormControl('A new question'),
    body: new FormControl('Please review this point'),
    attachments: new FormControl([]),
    isHearingRelated: new FormControl(false),
    hearingDate: new FormControl(null),
  });
}

describe('Query-management service boundary coverage', () => {
  it('rejects events without an editable query collection and clears stale case state', () => {
    const { service } = createService();
    service.fieldId = 'previous-case-field';
    service.caseQueriesCollections = [{ partyName: 'Prior party', roleOnCase: '', caseMessages: [] }];

    const result = service.setCaseQueriesCollectionData(
      event([{ ...queryField('readonly', { partyName: 'Hidden', caseMessages: [] }), display_context: 'READONLY' }]),
      QueryCreateContext.NEW_QUERY,
      details('CIVIL'),
    );

    expect(result).toBe(false);
    expect(service.fieldId).toBe('');
    expect(service.caseQueriesCollections).toEqual([]);
  });

  it('falls back safely when a civil event has multiple query collections but no first-page fields', () => {
    const { service } = createService();

    expect(service.setCaseQueriesCollectionData(
      event([queryField('first'), queryField('second')]),
      QueryCreateContext.NEW_QUERY,
      details('CIVIL'),
    )).toBe(false);
    expect(service.fieldId).toBe('');
  });

  it('extracts the selected collection and its existing message data', () => {
    const { service } = createService();
    const collection = {
      partyName: 'Applicant',
      roleOnCase: 'Claimant',
      caseMessages: [{ id: 'message-1', value: { id: 'message-1', subject: 'Existing query' } }],
    };

    expect(service.setCaseQueriesCollectionData(
      event([queryField('first', collection)]),
      QueryCreateContext.NEW_QUERY,
      details('CIVIL'),
    )).toBe(true);
    expect(service.fieldId).toBe('first');
    expect(service.caseQueriesCollections).toEqual([collection]);
  });

  it('uses the explicit first-page order ahead of a collection omitted from that page', () => {
    const { service } = createService();
    const ordered = event(
      [queryField('not-on-page'), queryField('on-page')],
      [{ wizard_page_fields: [{ case_field_id: 'on-page', order: 4 }] }],
    );

    expect(service.setCaseQueriesCollectionData(ordered, QueryCreateContext.NEW_QUERY, details('CIVIL'))).toBe(true);
    expect(service.fieldId).toBe('on-page');
  });

  it('returns undefined when the first wizard page omits its field list', () => {
    const { service } = createService();
    const eventData = event([queryField('field1')], [{}]);
    const getFieldOrder = Reflect.get(service, 'getCaseQueriesCollectionFieldOrderFromWizardPages') as
      (data: CaseEventTrigger) => unknown;

    expect(getFieldOrder.call(service, eventData)).toBeUndefined();
  });

  it('does not select an unrelated collection when jurisdiction information is absent', () => {
    const { service } = createService();

    expect(service.setCaseQueriesCollectionData(
      event([queryField('first'), queryField('second')]),
      QueryCreateContext.NEW_QUERY,
      details(),
    )).toBe(false);
    expect(service.fieldId).toBe('');
  });

  it('logs the jurisdiction context and fails closed for unsupported multiple collections', () => {
    const { service } = createService();
    const logError = vi.spyOn(service['logger'], 'error');

    expect(service.setCaseQueriesCollectionData(
      event([queryField('first'), queryField('second')]),
      QueryCreateContext.NEW_QUERY,
      details('PUBLICLAW'),
    )).toBe(false);

    expect(service.fieldId).toBe('');
    expect(service.caseQueriesCollections).toEqual([]);
    expect(logError).toHaveBeenCalledWith(
      'Multiple CaseQueriesCollections are not supported yet for this jurisdiction.',
      { jurisdictionId: 'PUBLICLAW' },
    );
  });

  it('accepts the single eligible field but leaves its collection empty when the value is not a collection object', () => {
    const { service } = createService();

    expect(service.setCaseQueriesCollectionData(
      event([queryField('empty-value', null)]),
      QueryCreateContext.NEW_QUERY,
      details('FAMILY'),
    )).toBe(true);
    expect(service.fieldId).toBe('empty-value');
    expect(service.caseQueriesCollections).toEqual([]);
  });

  it('uses the supplied author name when creating a collection without existing messages', () => {
    const { service } = createService({
      name: 'Morgan Citizen', roles: ['pui-case-manager'], id: 'citizen-1',
    });
    service.fieldId = 'queries';

    const collection = service.generateCaseQueriesCollectionData(newQueryForm(), QueryCreateContext.NEW_QUERY, {} as never).queries;

    expect(collection.partyName).toBe('Morgan Citizen');
    expect(collection.caseMessages[0].value).toMatchObject({ name: 'Morgan Citizen', createdBy: 'citizen-1' });
    expect(collection.caseMessages[0].value).not.toHaveProperty('isHmctsStaff');
  });

  it('uses the forename and surname when a new user has no display name', () => {
    const { service } = createService({ forename: 'Morgan', surname: 'Citizen', roles: ['pui-case-manager'] });
    service.fieldId = 'queries';

    const collection = service.generateCaseQueriesCollectionData(newQueryForm(), QueryCreateContext.NEW_QUERY, {} as never).queries;

    expect(collection.partyName).toBe('Morgan Citizen');
    expect(collection.caseMessages[0].value.name).toBe('Morgan Citizen');
  });

  it('rejects payload generation when no field was resolved and routes to service down', () => {
    const { service, router } = createService({ roles: ['pui-case-manager'] });

    expect(() => service.generateCaseQueriesCollectionData(
      newQueryForm(), QueryCreateContext.NEW_QUERY, {} as never,
    )).toThrow('Field ID for CaseQueriesCollection not found. Aborting query data generation.');
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/', 'service-down']);
  });
});
