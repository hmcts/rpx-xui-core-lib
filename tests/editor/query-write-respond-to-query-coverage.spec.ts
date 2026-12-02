import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services';
import { CaseQueriesCollection, QueryCreateContext, QueryListData } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models';
import { QueryManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services';
import { QueryWriteRespondToQueryComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-write/query-write-respond-to-query/query-write-respond-to-query.component';

export const registered = true;

describe('Query response component contracts', () => {
  it('loads the route case and logs a failed case lookup without breaking initialization', () => {
    const caseDetails = { case_id: 'case-1' };
    const fetchAndRefresh = vi.fn(() => of(caseDetails));
    const current = component({
      params: { qid: '3', cid: 'case-1', dataid: 'reply-1' },
      caseNotifier: { fetchAndRefresh }
    });

    current.ngOnInit();

    expect(fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('case-1');
    expect(current.caseId).toBe('case-1');
    expect(current.queryItemId).toBe('3');
    expect(current.caseDetails).toBe(caseDetails);

    const error = new Error('case lookup unavailable');
    const failed = component({
      params: { cid: 'case-2' },
      caseNotifier: { fetchAndRefresh: vi.fn(() => throwError(() => error)) }
    });
    failed.ngOnInit();
    expect(failed.logs.error).toHaveBeenCalledExactlyOnceWith('Error retrieving case details.', { error });
  });

  it('ignores empty collections and reports a missing first collection', () => {
    const empty = component();
    empty.caseQueriesCollections = [];
    empty.ngOnChanges();
    expect(empty.logs.warn).not.toHaveBeenCalled();

    const missing = component();
    missing.caseQueriesCollections = [undefined as never];
    missing.ngOnChanges();
    expect(missing.logs.error).toHaveBeenCalledExactlyOnceWith('Case queries collection is undefined.');
  });

  it('stops when the route has no message id or the id is absent from every collection', () => {
    const noId = component({ params: { qid: '3' } });
    noId.caseQueriesCollections = [collection()];
    noId.ngOnChanges();
    expect(noId.logs.warn).toHaveBeenCalledExactlyOnceWith('No messageId found in route params.', {
      routeParams: { qid: '3' }
    });
    expect(noId.service.setCaseQueriesCollectionData).not.toHaveBeenCalled();

    const missing = component({ params: { dataid: 'unknown' } });
    missing.caseQueriesCollections = [collection()];
    missing.ngOnChanges();
    expect(missing.logs.warn).toHaveBeenCalledExactlyOnceWith('No matching message found for ID.', { messageId: 'unknown' });
    expect(missing.service.setCaseQueriesCollectionData).not.toHaveBeenCalled();
  });

  it('resolves a response to its parent and emits the generated collection only when submission is requested', () => {
    const generated = { caseQueries: { caseMessages: [] as unknown[] } };
    const eventData = { event_token: 'event-1' };
    const current = component({ params: { qid: '3', cid: 'case-1', dataid: 'reply-1' } });
    current.caseDetails = { case_id: 'case-1' };
    current.caseQueriesCollections = [collection()];
    current.eventData = eventData as never;
    current.queryCreateContext = QueryCreateContext.RESPOND;
    current.queryItem = { id: 'root-1' } as never;
    current.formGroup = new FormGroup({ body: new FormControl('A response') });
    current.triggerSubmission = true;
    current.service.setCaseQueriesCollectionData.mockReturnValue(true);
    current.service.generateCaseQueriesCollectionData.mockReturnValue(generated as never);
    const emitted: unknown[] = [];
    current.queryDataCreated.subscribe(value => emitted.push(value));

    expect(new QueryListData(collection()).queries.map(query => query.id)).toEqual(['root-1']);
    current.ngOnInit();
    current.ngOnChanges();

    expect(current.messageId).toBe('reply-1');
    expect(current.queryItemId).toBe('3');
    expect(current.queryListData?.id).toBe('root-1');
    expect(current.queryResponseStatus).toBe('Responded');
    expect(current.service.setCaseQueriesCollectionData).toHaveBeenCalledExactlyOnceWith(
      eventData, QueryCreateContext.RESPOND, current.caseDetails, 'reply-1'
    );
    expect(current.service.generateCaseQueriesCollectionData).toHaveBeenCalledExactlyOnceWith(
      current.formGroup, QueryCreateContext.RESPOND, current.queryItem, 'reply-1'
    );
    expect(emitted).toEqual([generated]);

    const noSubmission = component({ params: { dataid: 'reply-1' } });
    noSubmission.caseQueriesCollections = [collection()];
    noSubmission.eventData = eventData as never;
    noSubmission.triggerSubmission = false;
    noSubmission.service.setCaseQueriesCollectionData.mockReturnValue(true);
    noSubmission.ngOnChanges();
    expect(noSubmission.service.generateCaseQueriesCollectionData).not.toHaveBeenCalled();
  });

  it('does not generate payloads when event data is unavailable and emits response-task state', () => {
    const current = component({ params: { dataid: 'reply-1' } });
    current.caseQueriesCollections = [collection()];
    current.triggerSubmission = true;
    current.ngOnChanges();
    expect(current.logs.warn).toHaveBeenCalledWith('Event data not available; skipping collection setup.');
    expect(current.service.setCaseQueriesCollectionData).not.toHaveBeenCalled();
    expect(current.service.generateCaseQueriesCollectionData).not.toHaveBeenCalled();

    const states: boolean[] = [];
    current.hasRespondedToQueryTask.subscribe(value => states.push(value));
    current.hasResponded(true);
    current.hasResponded(false);
    expect(current.hasRespondedToQuery).toBe(false);
    expect(states).toEqual([true, false]);
  });
});

function component(options: {
  params?: Record<string, string>;
  caseNotifier?: { fetchAndRefresh: ReturnType<typeof vi.fn> };
} = {}) {
  const caseNotifier = options.caseNotifier ?? { fetchAndRefresh: vi.fn(() => of({ case_id: 'case-1' })) };
  const service = {
    setCaseQueriesCollectionData: vi.fn(() => false),
    generateCaseQueriesCollectionData: vi.fn(() => ({}))
  };
  const logs = { error: vi.fn(), warn: vi.fn() };
  const route = { snapshot: { params: options.params ?? {} } } as unknown as ActivatedRoute;
  const instance = new QueryWriteRespondToQueryComponent(caseNotifier as unknown as CaseNotifier, route, service as unknown as QueryManagementService);
  Object.defineProperty(instance, 'logger', { value: logs });
  return Object.assign(instance, { service, logs });
}

function collection(): CaseQueriesCollection {
  return {
    partyName: 'Applicant Ada',
    roleOnCase: 'Applicant',
    caseMessages: [
      { id: 'root-row', value: { id: 'root-1', subject: 'Question', name: 'Applicant Ada', body: 'Question details', attachments: [], isHearingRelated: 'No', createdOn: new Date('2026-11-30'), createdBy: 'applicant' } },
      { id: 'reply-row', value: { id: 'reply-1', parentId: 'root-1', messageType: QueryCreateContext.RESPOND, subject: 'Question', name: 'Caseworker Rowan', body: 'Response details', attachments: [], isHearingRelated: 'No', createdOn: new Date('2026-12-01'), createdBy: 'caseworker' } }
    ]
  };
}
