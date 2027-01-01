import { HttpClient } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AbstractAppConfig, CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CommonDataService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import {
  LinkedCasesFromTableComponent as CoreLinkedCasesFromTableComponent,
  LinkedCasesToTableComponent as CoreLinkedCasesToTableComponent,
  LinkedCasesService as CoreLinkedCasesService,
  ReadLinkedCasesFieldComponent as CoreReadLinkedCasesFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { LinkedCasesToTableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-to-table.component';

export const registered = true;

describe('Linked cases table migration contract', () => {
  const makeTable = (caseField: { id: string; value: unknown[] } = { id: 'caseLinks', value: [] }) => {
    const caseDetails: { case_id: string; tabs: unknown[]; case_type: { id: string } } = {
      case_id: 'case-1', tabs: [], case_type: { id: 'CIVIL' }
    };
    const linkedCasesService = {
      caseDetails: undefined as typeof caseDetails | undefined, isServerReasonCodeError: false,
      caseFieldValue: caseField.value, initialCaseLinks: [] as unknown[], linkedCases: [] as unknown[],
      getCaseName: vi.fn((view: { case_type?: { name?: string } }) => view.case_type?.name ?? 'Case name missing'),
      refreshRequests: new Subject<void>()
    };
    const casesService = { getCaseViewV2: vi.fn() };
    const component = new LinkedCasesToTableComponent(
      { snapshot: { data: { case: caseDetails } } } as never,
      linkedCasesService as never,
      casesService as never
    );
    component.caseField = caseField as unknown as CaseField;
    return { component, caseDetails, linkedCasesService, casesService };
  };

  it('orders reason codes and cases without dropping their values', () => {
    const component = new LinkedCasesToTableComponent({} as unknown as ConstructorParameters<typeof LinkedCasesToTableComponent>[0], {} as unknown as ConstructorParameters<typeof LinkedCasesToTableComponent>[1], {} as unknown as ConstructorParameters<typeof LinkedCasesToTableComponent>[2]);
    const cases = [
      { id: 'ordinary', reasons: [{ value: { Reason: 'OTHER' } }] },
      { id: 'progressed', reasons: [{ value: { Reason: 'CLRC015' } }, { value: { Reason: 'CLRC016' } }] }
    ];
    const sorted = component.sortReasonCodes(cases);
    expect(sorted.map(item => (item as unknown as typeof cases[number]).id)).toEqual(['progressed', 'ordinary']);
    expect((sorted[0].reasons[0] as unknown as typeof cases[number]['reasons'][number]).value.Reason).toBe('CLRC016');
    expect((sorted[0].reasons[1] as unknown as typeof cases[number]['reasons'][number]).value.Reason).toBe('CLRC015');
  });

  it('prioritises progressed cases, reverses consolidated cases and preserves ordinary ordering', () => {
    const { component } = makeTable();
    const cases = [
      { id: 'ordinary-first', reasons: [] },
      { id: 'consolidated-first', reasons: ['CLRC015'] },
      { id: 'ordinary-second' },
      { id: 'progressed-first', reasons: ['CLRC016'] },
      { id: 'consolidated-second', reasons: ['CLRC015'] }
    ];
    expect((component.sortLinkedCasesByReasonCode(cases) as unknown as { id: string }[]).map((item) => item.id)).toEqual([
      'progressed-first', 'consolidated-second', 'consolidated-first', 'ordinary-first', 'ordinary-second'
    ]);
  });

  it('maps linked case fields to short references, names, service and state details', () => {
    const caseField = { id: 'caseLinks', value: [{ id: 'child-case', value: {
      CaseReference: 'child-case', ReasonForLink: [{ value: { Reason: 'CLRC015' } }]
    } }] };
    const { component, linkedCasesService } = makeTable(caseField);
    component.caseId = '1234567890123456';

    expect(component.getCaseRefereneLink('1234567890123456')).toBe('3456');
    expect(component.mapResponse({
      case_id: 'child-case', case_type: { name: 'Civil', description: 'Civil cases', jurisdiction: { description: 'Civil service' } },
      state: { name: 'Open', description: 'In progress' }
    })).toEqual({
      caseReference: 'child-case', caseName: 'Civil', caseType: 'Civil',
      caseTypeDescription: 'Civil cases', service: 'Civil service', state: 'Open',
      stateDescription: 'In progress', reasons: [{ value: { Reason: 'CLRC015' } }]
    });
    expect(linkedCasesService.getCaseName).toHaveBeenCalledOnce();
    expect(component.mapResponse({ case_id: 'not-linked', case_type: {}, state: {} })).toBeUndefined();

    linkedCasesService.getCaseName.mockReturnValue('case name');
    component.caseField = { id: 'caseLinks', value: [{ id: 'source-case', value: {
      CaseReference: '1682374819203471',
      ReasonForLink: [{ id: 'ffea83f4-3ec1-4be6-b530-e0b0b2a239aa', value: {
        Reason: 'CLRC001', OtherDescription: 'testing'
      } }]
    } }] } as unknown as CaseField;
    expect(component.mapResponse({
      case_id: '1682374819203471',
      case_type: { name: 'Benefit_Xui', description: 'some case_type description', jurisdiction: {
        description: 'some jurisdiction description'
      } },
      state: { name: 'state name' }
    })).toEqual({
      caseReference: '1682374819203471', caseName: 'case name', caseType: 'Benefit_Xui',
      caseTypeDescription: 'some case_type description', service: 'some jurisdiction description',
      state: 'state name', stateDescription: '',
      reasons: [{ id: 'ffea83f4-3ec1-4be6-b530-e0b0b2a239aa', value: {
        Reason: 'CLRC001', OtherDescription: 'testing'
      } }]
    });
  });

  it('sorts known reason codes and classifies unknown reasons as ordinary links', () => {
    const { component } = makeTable();
    expect(component.getReasonSortOrder('CLRC016')).toBe(1);
    expect(component.getReasonSortOrder('CLRC015')).toBe(2);
    expect(component.getReasonSortOrder('UNKNOWN')).toBe(3);
    expect(component.hasLeadCaseOrConsolidated('CLRC016')).toBe(true);
    expect(component.hasLeadCaseOrConsolidated('CLRC015')).toBe(true);
    expect(component.hasLeadCaseOrConsolidated('UNKNOWN')).toBe(false);
  });

  it('loads case links from the case view and emits the mapped links to the shared service', () => {
    const { component, linkedCasesService, casesService } = makeTable({
      id: 'caseLinks', value: [{ id: 'child', value: {
        CaseReference: 'child', ReasonForLink: [{ value: { Reason: 'CLRC016' } }]
      } }]
    });
    casesService.getCaseViewV2.mockReturnValue(of({
      case_id: 'child', case_type: { name: 'Civil', description: 'Civil cases', jurisdiction: { description: 'Civil' } },
      state: { name: 'Open', description: 'In progress' }
    }));
    component.getAllLinkedCaseInformation();

    expect(component.isLoaded).toBe(true);
    expect(component.isServerError).toBe(false);
    expect(component.linkedCasesFromResponse[0].caseReference).toBe('child');
    expect(linkedCasesService.initialCaseLinks).toEqual([{
      caseReference: 'child', caseName: 'Civil', caseService: 'Civil', caseType: 'Civil', unlink: false,
      reasons: [{ Reason: { value: { Reason: 'CLRC016' }, sortOrder: 1 } }]
    }]);
    expect(linkedCasesService.linkedCases).toEqual(linkedCasesService.initialCaseLinks);
  });

  it('loads each outgoing case reference and retains both rendered rows', () => {
    const { component, casesService } = makeTable({ id: 'caseLinks', value: [
      { id: 'first', value: { CaseReference: 'first' } },
      { id: 'second', value: { CaseReference: 'second' } }
    ] });
    casesService.getCaseViewV2.mockImplementation((reference: string) => of({
      case_id: reference, case_type: { name: `${reference} case`, description: 'Civil cases', jurisdiction: { description: 'Civil' } },
      state: { name: 'Open', description: 'In progress' }
    }));

    component.getAllLinkedCaseInformation();

    expect(casesService.getCaseViewV2.mock.calls.map(([reference]) => reference)).toEqual(['first', 'second']);
    expect(component.linkedCasesFromResponse.map(link => link.caseReference)).toEqual(['first', 'second']);
    expect(component.linkedCasesFromResponse.map(link => link.caseName)).toEqual(['first case', 'second case']);
  });

  it('keeps newer outgoing linked cases and cancels an unfinished case lookup on destroy', () => {
    const { component, linkedCasesService, casesService } = makeTable({
      id: 'caseLinks', value: [{ id: 'child', value: { CaseReference: 'child' } }]
    });
    const older = new Subject<unknown>();
    const newer = new Subject<unknown>();
    const unopened = new Subject<unknown>();
    casesService.getCaseViewV2.mockReturnValueOnce(older).mockReturnValueOnce(newer).mockReturnValueOnce(unopened);
    const caseView = (name: string) => ({
      case_id: 'child', case_type: { name, jurisdiction: { description: 'Civil' } },
      state: { name: 'Open' }
    });

    component.ngOnInit();
    linkedCasesService.refreshRequests.next();
    newer.next(caseView('Newest case'));
    newer.complete();
    older.next(caseView('Obsolete case'));
    older.complete();

    expect(component.linkedCasesFromResponse[0].caseName).toBe('Newest case');
    expect(linkedCasesService.linkedCases).toEqual([expect.objectContaining({ caseName: 'Newest case' })]);
    linkedCasesService.refreshRequests.next();
    component.ngOnDestroy();
    expect(unopened.observed).toBe(false);
    unopened.next(caseView('Closed case'));
    unopened.complete();
    expect(component.linkedCasesFromResponse[0].caseName).toBe('Newest case');
  });

  it('signals a failed linked-case request and skips empty or unrelated case fields', () => {
    const { component, casesService } = makeTable({
      id: 'caseLinks', value: [{ id: 'child', value: { CaseReference: 'child' } }]
    });
    casesService.getCaseViewV2.mockReturnValue(throwError(() => new Error('offline')));
    const failure = vi.fn();
    component.notifyAPIFailure.subscribe(failure);
    component.getAllLinkedCaseInformation();
    expect(component.isServerError).toBe(true);
    expect(failure).toHaveBeenCalledWith(true);

    const empty = makeTable({ id: 'caseLinks', value: [] });
    empty.component.getAllLinkedCaseInformation();
    expect(empty.casesService.getCaseViewV2).not.toHaveBeenCalled();
    const unrelated = makeTable({ id: 'otherField', value: [{ id: 'child' }] });
    unrelated.component.getAllLinkedCaseInformation();
    expect(unrelated.casesService.getCaseViewV2).not.toHaveBeenCalled();
    expect(unrelated.linkedCasesService.caseFieldValue).toEqual([{ id: 'child' }]);
    const draft = makeTable({ id: 'caseLinks', value: [{ value: { CaseReference: 'draft' } }] });
    draft.component.getAllLinkedCaseInformation();
    expect(draft.casesService.getCaseViewV2).not.toHaveBeenCalled();
    expect(draft.linkedCasesService.caseFieldValue).toEqual([{ value: { CaseReference: 'draft' } }]);

    const emptyValues: (unknown[] | null)[] = [[], null];
    for (const emptyValue of emptyValues) {
      const previouslyLinked = makeTable({ id: 'caseLinks', value: [{ id: 'child', value: { CaseReference: 'child' } }] });
      const pendingRefresh = new Subject<unknown>();
      previouslyLinked.casesService.getCaseViewV2.mockReturnValueOnce(of({
        case_id: 'child', case_type: { name: 'Civil', jurisdiction: { description: 'Civil' } },
        state: { name: 'Open' }
      })).mockReturnValueOnce(pendingRefresh);
      previouslyLinked.component.ngOnInit();
      expect(previouslyLinked.component.linkedCasesFromResponse).toHaveLength(1);
      previouslyLinked.linkedCasesService.refreshRequests.next();
      expect(pendingRefresh.observed).toBe(true);
      previouslyLinked.component.caseField.value = emptyValue;
      previouslyLinked.linkedCasesService.refreshRequests.next();

      expect(pendingRefresh.observed).toBe(false);
      expect(previouslyLinked.casesService.getCaseViewV2).toHaveBeenCalledTimes(2);
      expect(previouslyLinked.component.linkedCasesFromResponse).toEqual([]);
      expect(previouslyLinked.component.isLoaded).toBe(true);
      expect(previouslyLinked.linkedCasesService.caseFieldValue).toEqual([]);
      expect(previouslyLinked.linkedCasesService.initialCaseLinks).toEqual([]);
      expect(previouslyLinked.linkedCasesService.linkedCases).toEqual([]);
      previouslyLinked.component.ngOnDestroy();
    }
  });

  it('initializes the case identity, reason-code error and case details from the route', () => {
    const { component, caseDetails, linkedCasesService } = makeTable({ id: 'otherField', value: [] });
    linkedCasesService.isServerReasonCodeError = true;
    const load = vi.spyOn(component, 'getAllLinkedCaseInformation');

    component.ngOnInit();

    expect(component.caseId).toBe('case-1');
    expect(component.isServerReasonCodeError).toBe(true);
    expect(linkedCasesService.caseDetails).toBe(caseDetails);
    expect(load).toHaveBeenCalledOnce();
  });
});

describe('Linked cases from read table migration contract', () => {
  function makeReadTable(response: Observable<unknown>, caseData: unknown = { case_id: 'case-1' }) {
    const route = { snapshot: { data: { case: caseData } } };
    const casesService = { getLinkedCases: vi.fn(() => response) };
    const linkedCasesService = {
      caseDetails: undefined as unknown,
      isServerReasonCodeError: true,
      mapLookupIDToValueFromJurisdictions: vi.fn((field: string, value: string) => `${field}:${value}`),
      refreshRequests: new Subject<void>()
    };
    const component = new CoreLinkedCasesFromTableComponent(route as never, casesService as never, linkedCasesService as never);
    return { component, casesService, linkedCasesService, caseData };
  }

  it('maps server fields and supplies the missing case-name fallback', () => {
    const item = { ccdCaseType: 'TYPE', state: 'OPEN', ccdJurisdiction: 'JUR', caseNameHmctsInternal: '', caseReference: '123456789012' };
    const { component, casesService, linkedCasesService, caseData } = makeReadTable(of({ linkedCases: [item] }));

    component.ngOnInit();

    expect(component.caseId).toBe('case-1');
    expect(casesService.getLinkedCases).toHaveBeenCalledWith('case-1');
    expect(linkedCasesService.caseDetails).toBe(caseData);
    expect(component.isServerReasonCodeError).toBe(true);
    expect(component.noLinkedCases).toBe(false);
    expect(component.getLinkedCasesResponse).toEqual([{
      ...item,
      ccdCaseType: 'CASE_TYPE:TYPE', ccdCaseTypeDescription: 'CASE_TYPE_DESCRIPTION:TYPE',
      ccdJurisdiction: 'JURISDICTION:JUR', state: 'STATE:OPEN', stateDescription: 'STATE_DESCRIPTION:OPEN',
      caseNameHmctsInternal: 'Case name missing', linkDetails: undefined
    }]);
  });

  it('marks absent or empty link lists and notifies the host on API failure', () => {
    const absent = makeReadTable(of({}));
    absent.component.ngOnInit();
    expect(absent.component.noLinkedCases).toBe(true);

    const empty = makeReadTable(of({ linkedCases: [] }));
    empty.component.ngOnInit();
    expect(empty.component.noLinkedCases).toBe(true);
    expect(empty.component.getLinkedCasesResponse).toEqual([]);

    const failed = makeReadTable(throwError(() => new Error('offline')));
    const notified = vi.fn();
    failed.component.notifyAPIFailure.subscribe(notified);
    failed.component.ngOnInit();
    expect(failed.component.isServerError).toBe(true);
    expect(notified).toHaveBeenCalledWith(true);
  });

  it('retries linked-case data through the current component after the refresh request', () => {
    const { component, casesService, linkedCasesService } = makeReadTable(throwError(() => new Error('offline')));
    const retryResponse = { linkedCases: [{
      ccdCaseType: 'TYPE', state: 'OPEN', ccdJurisdiction: 'JUR', caseNameHmctsInternal: 'Recovered', caseReference: 'child'
    }] };
    casesService.getLinkedCases.mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of(retryResponse));

    component.ngOnInit();
    expect(component.isServerError).toBe(true);
    expect(casesService.getLinkedCases).toHaveBeenCalledTimes(1);

    linkedCasesService.isServerReasonCodeError = false;
    linkedCasesService.refreshRequests.next();

    expect(casesService.getLinkedCases).toHaveBeenCalledTimes(2);
    expect(casesService.getLinkedCases).toHaveBeenLastCalledWith('case-1');
    expect(component.isServerError).toBe(false);
    expect(component.getLinkedCasesResponse[0].caseNameHmctsInternal).toBe('Recovered');
    component.ngOnDestroy();
  });

  it('keeps newer incoming linked cases and cancels an unfinished list request on destroy', () => {
    const older = new Subject<unknown>();
    const newer = new Subject<unknown>();
    const unopened = new Subject<unknown>();
    const { component, casesService, linkedCasesService } = makeReadTable(older);
    casesService.getLinkedCases.mockReturnValueOnce(older).mockReturnValueOnce(newer).mockReturnValueOnce(unopened);
    const failure = vi.fn();
    component.notifyAPIFailure.subscribe(failure);

    component.ngOnInit();
    linkedCasesService.refreshRequests.next();
    newer.next({ linkedCases: [{ caseReference: 'new', caseNameHmctsInternal: 'Newest case' }] });
    newer.complete();
    older.error(new Error('Obsolete request failed'));

    expect(component.getLinkedCasesResponse[0].caseReference).toBe('new');
    expect(component.isServerError).toBe(false);
    expect(failure).not.toHaveBeenCalled();
    linkedCasesService.refreshRequests.next();
    component.ngOnDestroy();
    expect(unopened.observed).toBe(false);
    unopened.next({ linkedCases: [] });
    unopened.complete();
    expect(component.getLinkedCasesResponse[0].caseReference).toBe('new');
  });

  it('exposes the short case reference, lead reasons, and show-hide toggle', () => {
    const { component } = makeReadTable(of({ linkedCases: [] }));
    component.caseId = '123456789012';

    expect(component.getCaseReferenceLink('123456789012')).toBe('9012');
    expect(component.hasLeadCaseOrConsolidated('CLRC015')).toBe(true);
    expect(component.hasLeadCaseOrConsolidated('CLRC016')).toBe(true);
    expect(component.hasLeadCaseOrConsolidated('OTHER')).toBe(false);
    component.onClick();
    expect(component.showHideLinkText).toBe('Hide');
    component.onClick();
    expect(component.showHideLinkText).toBe('Show');
  });

  it('retries outgoing case-view lookups on the mounted table after a refresh request', () => {
    const refreshRequests = new Subject<void>();
    const caseDetails = { case_id: 'case-1' };
    const linkedCasesService = {
      caseDetails: undefined as unknown,
      isServerReasonCodeError: false,
      refreshRequests,
      getCaseName: vi.fn(() => 'Recovered case')
    };
    const casesService = {
      getCaseViewV2: vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('offline')))
        .mockReturnValueOnce(of({
          case_id: 'child', case_type: { name: 'Civil', description: 'Civil cases', jurisdiction: { description: 'Civil' } },
          state: { name: 'Open', description: 'In progress' }
        }))
    };
    const component = new CoreLinkedCasesToTableComponent(
      { snapshot: { data: { case: caseDetails } } } as never,
      linkedCasesService as never,
      casesService as never
    );
    component.caseField = { id: 'caseLinks', value: [{ id: 'child', value: { CaseReference: 'child' } }] } as never;

    component.ngOnInit();
    expect(component.isServerError).toBe(true);
    expect(casesService.getCaseViewV2).toHaveBeenCalledTimes(1);

    refreshRequests.next();

    expect(casesService.getCaseViewV2).toHaveBeenCalledTimes(2);
    expect(casesService.getCaseViewV2).toHaveBeenLastCalledWith('child');
    expect(component.isServerError).toBe(false);
    expect(component.linkedCasesFromResponse[0].caseName).toBe('Recovered case');
    component.ngOnDestroy();
  });

  it('keeps newer read reason labels and cancels an unfinished label request on destroy', () => {
    const caseDetails = { case_id: 'case-2', tabs: [] as unknown[] };
    const service = new CoreLinkedCasesService({ getJurisdictions: () => of([]) } as never, {} as never);
    const older = new Subject<unknown>();
    const newer = new Subject<unknown>();
    const unopened = new Subject<unknown>();
    const getRefData = vi.fn().mockReturnValueOnce(older).mockReturnValueOnce(newer).mockReturnValueOnce(unopened);
    const component = new CoreReadLinkedCasesFieldComponent(
      { snapshot: { data: { case: caseDetails } } } as never,
      service,
      { getRDCommonDataApiUrl: () => '/refdata' } as AbstractAppConfig,
      { getRefData } as never
    );

    component.ngOnInit();
    component.reloadCurrentRoute();
    newer.next({ list_of_values: [{ key: 'REASON', value_en: 'Newest reason' }] });
    newer.complete();
    older.next({ list_of_values: [{ key: 'REASON', value_en: 'Obsolete reason' }] });
    older.complete();

    expect(service.linkCaseReasons.map(reason => reason.value_en)).toEqual(['Newest reason']);
    component.reloadCurrentRoute();
    component.ngOnDestroy();
    expect(unopened.observed).toBe(false);
    unopened.next({ list_of_values: [] });
    unopened.complete();
    expect(service.linkCaseReasons.map(reason => reason.value_en)).toEqual(['Newest reason']);
  });

  it('retries linked-case and reason-code requests without navigating to the same URL', () => {
    const caseDetails = { case_id: 'case-1', tabs: [] as unknown[], case_type: { id: 'type', jurisdiction: { id: 'jurisdiction' } } };
    const service = new CoreLinkedCasesService(
      { getJurisdictions: () => of([]) } as never,
      {} as never
    );
    service.caseDetails = caseDetails as never;
    const reason = {
      category_key: 'CaseLinkingReasonCode', key: 'CLRC015', value_en: 'Reason', value_cy: 'Rheswm',
      hint_text_en: '', hint_text_cy: '', lov_order: 0, parent_category: '', parent_key: '', active_flag: 'Y'
    };
    const commonDataService = new CommonDataService(new HttpClient({
      handle: () => throwError(() => new Error('Unexpected reference-data request'))
    }));
    const getRefData = vi.spyOn(commonDataService, 'getRefData')
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of({ list_of_values: [reason] }));
    const component = new CoreReadLinkedCasesFieldComponent(
      { snapshot: { data: { case: caseDetails } } } as never,
      service,
      { getRDCommonDataApiUrl: () => '/refdata' } as unknown as AbstractAppConfig,
      commonDataService
    );
    const refresh = vi.fn();
    service.refreshRequests.subscribe(refresh);

    component.ngOnInit();
    component.getFailureLinkedToNotification(true);
    component.getFailureLinkedFromNotification(true);
    expect(component.isServerReasonCodeError).toBe(true);
    expect(component.serverError.id).toBe('backendError');
    expect(component.serverLinkedApiError.id).toBe('backendError');
    expect(component.isServerLinkedToError).toBe(true);
    expect(component.isServerLinkedFromError).toBe(true);
    expect(getRefData).toHaveBeenCalledTimes(1);

    component.reloadCurrentRoute();

    expect(refresh).toHaveBeenCalledOnce();
    expect(getRefData).toHaveBeenCalledTimes(2);
    expect(component.isServerLinkedToError).toBe(false);
    expect(component.isServerLinkedFromError).toBe(false);
    expect(component.isServerReasonCodeError).toBe(false);
    expect(service.isServerReasonCodeError).toBe(false);
    expect(service.linkCaseReasons).toEqual([reason]);
  });
});
