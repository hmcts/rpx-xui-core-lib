import { describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LinkedCasesToTableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-to-table.component';

export const registered = true;

describe('Linked cases table migration contract', () => {
  const makeTable = (caseField: { id: string; value: unknown[] } = { id: 'caseLinks', value: [] }) => {
    const caseDetails: { case_id: string; tabs: unknown[]; case_type: { id: string } } = {
      case_id: 'case-1', tabs: [], case_type: { id: 'CIVIL' }
    };
    const linkedCasesService = {
      caseDetails: undefined as typeof caseDetails | undefined, isServerReasonCodeError: false,
      initialCaseLinks: [] as unknown[], linkedCases: [] as unknown[],
      getCaseName: vi.fn((view: { case_type?: { name?: string } }) => view.case_type?.name ?? 'Case name missing')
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
