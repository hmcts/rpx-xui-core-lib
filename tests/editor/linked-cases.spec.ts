import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { WriteLinkedCasesFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/write-linked-cases-field.component';
import { LinkedCasesPages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';

export const registered = true;

describe('LinkedCasesService migration contract', () => {
  const jurisdictions = [{
    id: 'J1', description: 'Civil service', caseTypes: [{
      id: 'T1', name: 'Civil', description: 'Civil cases', states: [{ id: 'OPEN', name: 'Open', description: 'Ongoing' }]
    }]
  }];
  const makeService = (getJurisdictions = () => of(jurisdictions), searchCasesByIds = vi.fn()) =>
    new LinkedCasesService({ getJurisdictions } as never, { searchCasesByIds } as never);

  it('uses the last case name found and retains the missing-name fallback', () => {
    const service = new LinkedCasesService({ getJurisdictions: () => of([]) } as unknown as ConstructorParameters<typeof LinkedCasesService>[0], {} as unknown as ConstructorParameters<typeof LinkedCasesService>[1]);
    const view = { tabs: [{ fields: [{ id: 'caseNameHmctsInternal', value: 'First' }] }, { fields: [{ id: 'caseNameHmctsInternal', value: 'Last' }] }] } as unknown as Parameters<typeof service.getCaseName>[0];
    expect(service.getCaseName(view)).toBe('Last');
    expect(service.getCaseName({ tabs: [] } as unknown as typeof view)).toBe('Case name missing');
  });
  it('groups case references and resets journey state', () => {
    const service = new LinkedCasesService({ getJurisdictions: () => of([]) } as unknown as ConstructorParameters<typeof LinkedCasesService>[0], {} as unknown as ConstructorParameters<typeof LinkedCasesService>[1]);
    service.caseFieldValue = [
      { id: '1', value: { CaseType: 'A', CaseReference: '123' } },
      { id: '2', value: { CaseType: 'A', CaseReference: '456' } },
      { id: '3', value: { CaseType: 'B', CaseReference: '789' } }
    ];
    expect(service.groupLinkedCasesByCaseType(service.caseFieldValue, 'CaseType')).toEqual({ A: ['123', '456'], B: ['789'] });
    service.casesToUnlink = ['123'];
    service.cachedFieldValues = service.caseFieldValue;
    service.linkedCases = [{
      caseReference: '123', reasons: [], createdDateTime: '', caseType: '', caseTypeDescription: '',
      caseState: '', caseStateDescription: '', caseService: '', caseName: ''
    }];
    service.storedCaseNumber = '12345';
    service.cameFromFinalStep = true;
    service.hasNavigatedInJourney = true;
    service.resetLinkedCaseData();
    expect(service.caseFieldValue).toEqual([]);
    expect(service.linkedCases).toEqual([]);
    expect(service.storedCaseNumber).toBe('');
    expect(service.cameFromFinalStep).toBe(false);
    expect(service.hasNavigatedInJourney).toBe(false);
    expect(service.casesToUnlink).toEqual([]);
    expect(service.cachedFieldValues).toBeNull();
  });

  it('builds the exact multi-case search query and maps jurisdiction, case type and state lookups', () => {
    const service = makeService();
    service.caseDetails = { case_type: { id: 'T1', jurisdiction: { id: 'J1' } } } as never;
    expect(service.constructElasticSearchQuery(['101', '202'], 100)).toEqual({
      query: { terms: { reference: ['101', '202'] } }, size: 100
    });
    expect(service.mapLookupIDToValueFromJurisdictions('JURISDICTION', 'J1')).toBe('Civil service');
    expect(service.mapLookupIDToValueFromJurisdictions('CASE_TYPE', 'T1')).toBe('Civil');
    expect(service.mapLookupIDToValueFromJurisdictions('CASE_TYPE_DESCRIPTION', 'T1')).toBe('Civil cases');
    expect(service.mapLookupIDToValueFromJurisdictions('STATE', 'OPEN')).toBe('Open');
    expect(service.mapLookupIDToValueFromJurisdictions('STATE_DESCRIPTION', 'OPEN')).toBe('Ongoing');
    expect(service.mapLookupIDToValueFromJurisdictions('STATE', 'UNKNOWN')).toBe('UNKNOWN');
    expect(service.mapLookupIDToValueFromJurisdictions('OTHER', 'UNKNOWN')).toBeUndefined();
  });

  it('maps a linked search result to domain values and ignores results without a linked reference', () => {
    const service = makeService();
    service.caseDetails = { case_type: { id: 'T1', jurisdiction: { id: 'J1' } } } as never;
    service.caseFieldValue = [{ id: 'row-1', value: {
      CaseReference: 'child-1', ReasonForLink: ['CLRC016']
    } }];
    const response = {
      case_id: 'child-1', case_fields: {
        caseNameHmctsInternal: 'Child case', '[CASE_TYPE]': 'T1', '[JURISDICTION]': 'J1', '[STATE]': 'OPEN'
      }
    };
    expect(service.mapResponse(response)).toEqual({
      caseReference: 'child-1', caseName: 'Child case', caseType: 'Civil', service: 'Civil service',
      state: 'Open', reasons: ['CLRC016']
    });
    expect(service.mapResponse({ ...response, case_id: 'unlinked' })).toBeUndefined();
    expect(service.mapResponse({ ...response, case_fields: { ...response.case_fields, caseNameHmctsInternal: '' } }).caseName)
      .toBe('Case name missing');
  });

  it('loads grouped search results into linked and initial values and records API failure', () => {
    const searchCalls: unknown[][] = [];
    const search = vi.fn((...args: unknown[]) => {
      searchCalls.push(args);
      return of({ results: [{
        case_id: 'child-1', case_fields: {
          caseNameHmctsInternal: 'Child case', '[CASE_TYPE]': 'T1', '[JURISDICTION]': 'J1', '[STATE]': 'OPEN'
        }
      }] });
    });
    const service = makeService(() => of(jurisdictions), search);
    service.caseDetails = { case_type: { id: 'T1', jurisdiction: { id: 'J1' } } } as never;
    service.caseFieldValue = [{ id: 'row-1', value: { CaseType: 'T1', CaseReference: 'child-1', ReasonForLink: ['CLRC015'] } }];
    service.serverLinkedApiError = { id: 'old', message: 'old failure' };

    service.getAllLinkedCaseInformation();

    expect(search).toHaveBeenCalledOnce();
    expect(searchCalls[0][0]).toBe('T1');
    expect(searchCalls[0][1]).toEqual({ query: { terms: { reference: ['child-1'] } }, size: 100 });
    expect(service.linkedCases).toEqual([{
      caseReference: 'child-1', caseName: 'Child case', caseService: 'Civil service', caseType: 'Civil',
      unlink: false, reasons: [{ Reason: 'CLRC015' }]
    }]);
    expect(service.initialCaseLinks).toBe(service.linkedCases);
    expect(service.serverLinkedApiError).toBeNull();

    const failed = makeService(() => of(jurisdictions), vi.fn(() => throwError(() => new Error('offline'))));
    failed.caseDetails = service.caseDetails;
    failed.caseFieldValue = service.caseFieldValue;
    failed.getAllLinkedCaseInformation();
    expect(failed.serverLinkedApiError).toEqual({
      id: 'backendError', message: 'Some case information is not available at the moment'
    });
  });

  it('records jurisdiction-load failure and does not send searches when no cases are linked', () => {
    const failedJurisdictions = makeService(() => throwError(() => new Error('offline')));
    expect(failedJurisdictions.serverJurisdictionError).toBe(true);
    const search = vi.fn();
    const service = makeService(() => of(jurisdictions), search);
    service.caseDetails = { case_type: { id: 'T1', jurisdiction: { id: 'J1' } } } as never;
    service.caseFieldValue = [];
    service.getAllLinkedCaseInformation();
    expect(search).not.toHaveBeenCalled();
  });
});

describe('Linked cases writer migration contract', () => {
  const makeWriter = (isLinkEvent = true) => {
    const editForm = new FormGroup({ data: new FormGroup({ caseLinks: new FormControl([]) }) });
    const formGroup = new FormGroup({ caseLinks: new FormControl([]) });
    const linkedCasesService = {
      isLinkedCasesEventTrigger: isLinkEvent,
      linkedCases: [] as { caseReference: string; unlink: boolean }[],
      caseFieldValue: [] as { id: string; value: unknown }[],
      cachedFieldValues: null as { id: string; value: unknown }[] | null,
      linkCaseReasons: [] as { value_en: string }[], caseId: 'case-1', caseName: 'Example', cameFromFinalStep: false,
      serverLinkedApiError: false, getAllLinkedCaseInformation: vi.fn()
    };
    const caseEditDataService = {
      clearFormValidationErrors: vi.fn(), addFormValidationError: vi.fn(),
      setLinkedCasesJourneyAtFinalStep: vi.fn(), setCaseEditForm: vi.fn()
    };
    const journeyState = { journeyPageNumber: 3 };
    const multipageComponentStateService = {
      isAtStart: false, addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => journeyState
    };
    const component = new WriteLinkedCasesFieldComponent(
      {} as never, {} as never, {} as never, linkedCasesService as never,
      caseEditDataService as never, { url: '/cases/case-1/trigger', navigate: vi.fn() } as never,
      multipageComponentStateService as never
    );
    Object.assign(component, {
      formGroup, caseEditForm: editForm, linkedCasesService, caseEditDataService,
      multipageComponentStateService, linkedCasesPages: LinkedCasesPages,
      linkedCasesPage: LinkedCasesPages.BEFORE_YOU_START,
      journeyPageNumber: LinkedCasesPages.BEFORE_YOU_START,
      journeyStartPageNumber: LinkedCasesPages.BEFORE_YOU_START,
      journeyEndPageNumber: LinkedCasesPages.CHECK_YOUR_ANSWERS
    });
    return { component, formGroup, editForm, linkedCasesService, caseEditDataService, multipageComponentStateService };
  };

  it('selects link or unlink page after the intro and when returning from answers', () => {
    const { component, linkedCasesService } = makeWriter();
    expect(component.getNextPage({ currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START } as never)).toBe(LinkedCasesPages.LINK_CASE);
    expect(component.getNextPage({
      currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS, navigateToPreviousPage: true
    } as never)).toBe(LinkedCasesPages.LINK_CASE);
    linkedCasesService.isLinkedCasesEventTrigger = false;
    expect(component.getNextPage({ currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START } as never)).toBe(LinkedCasesPages.UNLINK_CASE);
    component.linkedCasesPage = LinkedCasesPages.LINK_CASE;
    expect(component.getNextPage({ currentLinkedCasesPage: LinkedCasesPages.LINK_CASE } as never)).toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
  });

  it('tracks the start page and reports validation errors without advancing', () => {
    const { component, caseEditDataService, multipageComponentStateService } = makeWriter();
    component.onPageChange();
    expect(multipageComponentStateService.isAtStart).toBe(true);
    component.onLinkedCasesStateEmitted({ navigateToNextPage: false, errorMessages: [
      { fieldId: 'caseReference', description: 'Enter a case reference' }
    ] } as never);
    expect(caseEditDataService.clearFormValidationErrors).toHaveBeenCalledOnce();
    expect(caseEditDataService.addFormValidationError).toHaveBeenCalledWith({
      id: 'caseReference', message: 'Enter a case reference'
    });
  });

  it('moves to the requested next page and keeps multipage progress in sync', () => {
    const { component, multipageComponentStateService } = makeWriter();
    const state = multipageComponentStateService.getJourneyCollectionMainObject();
    state.journeyPageNumber = 4;
    const proceed = vi.fn();
    component.proceedToNextPage = proceed;
    component.addState = vi.fn();
    component.onLinkedCasesStateEmitted({
      navigateToNextPage: true, currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START
    } as never);
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.LINK_CASE);
    expect(state.journeyPageNumber).toBe(LinkedCasesPages.LINK_CASE);
    expect(component.addState).toHaveBeenCalledWith(LinkedCasesPages.LINK_CASE);
    expect(proceed).toHaveBeenCalledOnce();
  });

  it('sets the linked-case reason list in alphabetical order with Other last', () => {
    const { component, linkedCasesService } = makeWriter();
    Object.assign(component, {
      appConfig: { getRDCommonDataApiUrl: () => 'https://reference-data' },
      commonDataService: { getRefData: vi.fn(() => of({ list_of_values: [
        { value_en: 'Other' }, { value_en: 'Zulu' }, { value_en: 'Alpha' }
      ] })) }
    });

    component.getLinkedCaseReasons('DIV');

    expect(linkedCasesService.linkCaseReasons.map((reason) => reason.value_en)).toEqual(['Alpha', 'Zulu', 'Other']);
  });

  it('submits unlink changes while preserving the original values for a retry', () => {
    const { component, formGroup, editForm, linkedCasesService, caseEditDataService } = makeWriter(false);
    linkedCasesService.caseFieldValue = [{ id: 'keep', value: 'A' }, { id: 'remove', value: 'B' }];
    linkedCasesService.linkedCases = [{ caseReference: 'remove', unlink: true }];
    component.submitLinkedCases();

    expect(linkedCasesService.cachedFieldValues).toEqual([
      { id: 'keep', value: 'A' }, { id: 'remove', value: 'B' }
    ]);
    expect(linkedCasesService.caseFieldValue).toEqual([{ id: 'keep', value: 'A' }]);
    expect(formGroup.get('caseLinks')?.value).toEqual([{ id: 'keep', value: 'A' }]);
    expect((editForm.get('data') as FormGroup).get('caseLinks')?.value).toEqual([{ id: 'keep', value: 'A' }]);
    expect(caseEditDataService.setCaseEditForm).toHaveBeenCalledWith(editForm);
  });

  it('submits at the final page and validates the complete linked-case form', () => {
    const { component, formGroup, caseEditDataService } = makeWriter();
    component.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    const nextPage = vi.fn();
    (component as unknown as { nextPage: () => void }).nextPage = nextPage;
    component.submitLinkedCases = vi.fn();
    const validate = vi.spyOn(formGroup, 'updateValueAndValidity');
    component.proceedToNextPage();
    expect(component.journeyPageNumber).toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
    expect(caseEditDataService.setLinkedCasesJourneyAtFinalStep).toHaveBeenCalledWith(true);
    expect(validate).toHaveBeenCalledOnce();
    expect(component.submitLinkedCases).toHaveBeenCalledOnce();
    expect(nextPage).toHaveBeenCalledOnce();
  });

  it('uses the linked case field from the case view and chooses the no-links page when empty', () => {
    const { component, linkedCasesService } = makeWriter(false);
    Object.assign(component, {
      casesService: { getCaseViewV2: () => of({ tabs: [{ fields: [
        { id: 'caseLinks', value: [{ id: 'linked-1', value: { CaseReference: '123' } }, { id: 'linked-2', value: { CaseReference: '456' } }],
          field_type: { collection_field_type: { id: 'CaseLink' } } }
      ] }] }) }
    });
    linkedCasesService.caseFieldValue = [];

    component.getLinkedCases();

    expect(linkedCasesService.caseFieldValue).toHaveLength(2);
    expect(linkedCasesService.getAllLinkedCaseInformation).toHaveBeenCalledOnce();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);
  });

  it('disables Continue when a non-trigger unlink journey is not at its final page', () => {
    const { component, caseEditDataService } = makeWriter(false);
    component.linkedCasesPage = LinkedCasesPages.UNLINK_CASE;
    const nextPage = vi.fn();
    (component as unknown as { nextPage: () => void }).nextPage = nextPage;
    component.proceedToNextPage();
    expect(caseEditDataService.setLinkedCasesJourneyAtFinalStep).toHaveBeenCalledWith(false);
    expect(nextPage).toHaveBeenCalledOnce();
  });

  it('keeps loaded case links and selects the no-links page when no link field exists', () => {
    const { component, linkedCasesService } = makeWriter(false);
    const existingLinks = [{ id: 'existing', value: { CaseReference: '123' } }];
    linkedCasesService.caseFieldValue = existingLinks;
    Object.assign(component, {
      casesService: { getCaseViewV2: () => of({ tabs: [{ fields: [{ id: 'summary', value: 'Case' }] }] }) }
    });

    component.getLinkedCases();

    expect(linkedCasesService.caseFieldValue).toBe(existingLinks);
    expect(linkedCasesService.getAllLinkedCaseInformation).not.toHaveBeenCalled();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);

    linkedCasesService.caseFieldValue = [];
    component.getLinkedCases();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.NO_LINKED_CASES);
  });

  it('uses browser back to return from the journey or leave its first page', () => {
    const navigate = vi.fn();
    const { component, linkedCasesService } = makeWriter();
    Object.assign(component, { router: { url: '/cases/case-1/trigger/link', navigate } });
    const event = { preventDefault: vi.fn() } as unknown as Event;

    component.linkedCasesPage = LinkedCasesPages.BEFORE_YOU_START;
    component.handleBackButton(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/cases/case-1']);

    linkedCasesService.isLinkedCasesEventTrigger = true;
    component.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    component.journeyPageNumber = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    component.handleBackButton(event);
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.LINK_CASE);
  });

  it('submits linked event values and retrieves reasons for each organisation service', () => {
    const { component, formGroup, editForm, linkedCasesService, caseEditDataService } = makeWriter();
    const links = [{ id: 'linked', value: 'case-2' }];
    linkedCasesService.caseFieldValue = links;
    const getRefData = vi.fn(() => of({ list_of_values: [{ value_en: 'Other' }] }));
    Object.assign(component, {
      appConfig: { getRDCommonDataApiUrl: () => 'https://reference-data' },
      commonDataService: {
        getServiceOrgData: () => of([{ service_code: 'DIV' }, { service_code: 'FAM' }]), getRefData
      }
    });

    component.submitLinkedCases();
    component.getOrgService();

    expect(formGroup.get('caseLinks')?.value).toEqual(links);
    expect((editForm.get('data') as FormGroup).get('caseLinks')?.value).toEqual(links);
    expect(caseEditDataService.setCaseEditForm).toHaveBeenCalledWith(editForm);
    expect(getRefData).toHaveBeenCalledTimes(2);
    expect(linkedCasesService.linkCaseReasons).toEqual([{ value_en: 'Other' }, { value_en: 'Other' }]);
  });
});
