import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { of } from 'rxjs';
import { WriteLinkedCasesFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/write-linked-cases-field.component';
import { BeforeYouStartComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/before-you-start/before-you-start.component';
import { LinkedCasesPages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';
import { MultipageComponentStateService } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

describe('Linked cases navigation migration contract', () => {
  it('forwards validation errors without advancing the journey', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.caseEditDataService = { clearFormValidationErrors: vi.fn(), addFormValidationError: vi.fn() };
    component.proceedToNextPage = vi.fn();
    component.onLinkedCasesStateEmitted({ navigateToNextPage: false, errorMessages: [{ fieldId: 'case', description: 'Invalid reference' }] });
    expect(component.caseEditDataService.clearFormValidationErrors).toHaveBeenCalled();
    expect(component.caseEditDataService.addFormValidationError).toHaveBeenCalledWith({ id: 'case', message: 'Invalid reference' });
    expect(component.proceedToNextPage).not.toHaveBeenCalled();
  });

  it('returns to the linked-cases tab using the case type identifier', () => {
    const router = { navigate: vi.fn() };
    const component = Object.create(BeforeYouStartComponent.prototype);
    component.router = router;
    component.linkedCasesService = {
      caseDetails: { case_type: { id: 'type', jurisdiction: { id: 'jurisdiction' } } },
      caseId: '123'
    };
    component.onBack();
    expect(router.navigate).toHaveBeenCalledWith(['cases', 'case-details', 'jurisdiction', 'type', '123'], { fragment: 'Linked cases' });
  });

  it('advances from before-you-start only when the error list is empty', () => {
    const component = Object.create(BeforeYouStartComponent.prototype);
    const continueJourney = vi.fn();
    component.linkedCasesStateEmitter = new EventEmitter();
    const emit = vi.spyOn(component.linkedCasesStateEmitter, 'emit');
    component.linkedCasesService = { hasContinuedFromStart: false };
    component.errorMessages = [{ fieldId: 'case', description: 'Cannot continue' }];
    component.journeyPageNumber = 0;
    component.journeyEndPageNumber = 1;
    component.childJourney = { next: continueJourney };

    component.next();

    expect(component.linkedCasesService.hasContinuedFromStart).toBe(true);
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START,
      navigateToNextPage: true
    }));
    expect(continueJourney).not.toHaveBeenCalled();

    component.errorMessages = [];
    component.next();
    expect(continueJourney).toHaveBeenCalledOnce();
  });

  it('routes from the introduction to link or unlink and returns to the matching action from answers', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.linkedCasesService = { isLinkedCasesEventTrigger: true };
    component.linkedCasesPage = LinkedCasesPages.BEFORE_YOU_START;
    expect(component.getNextPage({})).toBe(LinkedCasesPages.LINK_CASE);

    component.linkedCasesService.isLinkedCasesEventTrigger = false;
    expect(component.getNextPage({})).toBe(LinkedCasesPages.UNLINK_CASE);
    component.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    expect(component.getNextPage({ currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS, navigateToPreviousPage: true }))
      .toBe(LinkedCasesPages.UNLINK_CASE);
    expect(component.getNextPage({ currentLinkedCasesPage: LinkedCasesPages.LINK_CASE, navigateToPreviousPage: false }))
      .toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
  });

  it('clears validation and clamps the saved journey page when advancing from an earlier step', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    const journey = { journeyPageNumber: LinkedCasesPages.CHECK_YOUR_ANSWERS };
    component.caseEditDataService = { clearFormValidationErrors: vi.fn() };
    component.linkedCasesService = { isLinkedCasesEventTrigger: true };
    component.linkedCasesPage = LinkedCasesPages.BEFORE_YOU_START;
    component.multipageComponentStateService = { getJourneyCollectionMainObject: () => journey };
    component.addState = vi.fn();
    component.proceedToNextPage = vi.fn();

    component.onLinkedCasesStateEmitted({ navigateToNextPage: true, currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START });

    expect(component.caseEditDataService.clearFormValidationErrors).toHaveBeenCalledOnce();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.LINK_CASE);
    expect(journey.journeyPageNumber).toBe(LinkedCasesPages.LINK_CASE);
    expect(component.addState).toHaveBeenCalledWith(LinkedCasesPages.LINK_CASE);
    expect(component.proceedToNextPage).toHaveBeenCalledOnce();
  });

  it('hydrates linked case values from the case view and selects the appropriate first page', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    const values = [{ id: '123', value: { CaseReference: '123' } }];
    const getAllLinkedCaseInformation = vi.fn();
    component.casesService = { getCaseViewV2: vi.fn(() => of({ tabs: [{ fields: [
      { id: 'caseLinks', field_type: { collection_field_type: { id: 'CaseLink' } }, value: values }
    ] }] })) };
    component.linkedCasesService = {
      caseId: 'current-case', caseFieldValue: [], getAllLinkedCaseInformation,
      isLinkedCasesEventTrigger: false, cameFromFinalStep: false, serverLinkedApiError: false
    };

    component.getLinkedCases();

    expect(component.casesService.getCaseViewV2).toHaveBeenCalledWith('current-case');
    expect(component.linkedCasesService.caseFieldValue).toBe(values);
    expect(getAllLinkedCaseInformation).toHaveBeenCalledOnce();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);
  });

  it('removes selected unlinks from both form values and retains the original values for cancel', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    const initial = [{ id: 'remove', value: {} }, { id: 'keep', value: {} }];
    const setCaseEditForm = vi.fn();
    component.linkedCasesService = {
      caseFieldValue: initial, linkedCases: [{ caseReference: 'remove', unlink: true }],
      isLinkedCasesEventTrigger: false, cachedFieldValues: null
    };
    component.formGroup = new FormGroup({ caseLinks: new FormControl([]) });
    component.caseEditForm = new FormGroup({ data: new FormGroup({}) });
    component.caseEditDataService = { setCaseEditForm };

    component.submitLinkedCases();

    expect(component.linkedCasesService.cachedFieldValues).toBe(initial);
    expect(component.linkedCasesService.caseFieldValue).toEqual([initial[1]]);
    expect(component.formGroup.get('caseLinks')?.value).toEqual([initial[1]]);
    expect(component.caseEditForm.get('data.caseLinks')?.value).toEqual([initial[1]]);
    expect(setCaseEditForm).toHaveBeenCalledWith(component.caseEditForm);
  });

  it('orders refdata reasons and appends Other after the selectable reasons', () => {
    const getRefData = vi.fn(() => of({ list_of_values: [
      { value_en: 'Other' }, { value_en: 'Zulu' }, { value_en: 'Alpha' }
    ] }));
    const linkedCasesService = { linkCaseReasons: [] as { value_en: string }[] };
    const component = new WriteLinkedCasesFieldComponent(
      { getRDCommonDataApiUrl: () => 'https://refdata.test' } as never,
      { getRefData } as never,
      {} as never,
      linkedCasesService as never,
      {} as never,
      {} as never,
      new MultipageComponentStateService()
    );

    component.getLinkedCaseReasons('service');

    expect(getRefData).toHaveBeenCalledWith('https://refdata.test/lov/categories/CaseLinkingReasonCode?serviceId=service');
    expect(linkedCasesService.linkCaseReasons.map(reason => reason.value_en)).toEqual(['Alpha', 'Zulu', 'Other']);
    component.ngOnDestroy();
  });

  it('keeps server values and shows the empty state when the case view has no links after a server lookup error', () => {
    const getAllLinkedCaseInformation = vi.fn();
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.casesService = { getCaseViewV2: vi.fn(() => of({ tabs: [{ fields: [] }] })) };
    component.linkedCasesService = {
      caseId: 'case-id', caseFieldValue: [{ id: 'existing' }], getAllLinkedCaseInformation,
      isLinkedCasesEventTrigger: false, cameFromFinalStep: false, serverLinkedApiError: true
    };

    component.getLinkedCases();

    expect(component.linkedCasesService.caseFieldValue).toEqual([{ id: 'existing' }]);
    expect(getAllLinkedCaseInformation).not.toHaveBeenCalled();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.NO_LINKED_CASES);
  });

  it('starts a new event-trigger journey when the case view contains an empty CaseLink field', () => {
    const getAllLinkedCaseInformation = vi.fn();
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.casesService = { getCaseViewV2: vi.fn(() => of({ tabs: [{ fields: [
      { id: 'caseLinks', field_type: { collection_field_type: { id: 'CaseLink' } }, value: [] }
    ] }] })) };
    component.linkedCasesService = {
      caseId: 'case-id', caseFieldValue: [], getAllLinkedCaseInformation,
      isLinkedCasesEventTrigger: true, cameFromFinalStep: false, serverLinkedApiError: false
    };

    component.getLinkedCases();

    expect(getAllLinkedCaseInformation).toHaveBeenCalledOnce();
    expect(component.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);
  });

  it('does not replace the check-answers page when resuming from the final step', () => {
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    component.casesService = { getCaseViewV2: vi.fn(() => of({ tabs: [] })) };
    component.linkedCasesService = {
      caseId: 'case-id', caseFieldValue: [], getAllLinkedCaseInformation: vi.fn(),
      isLinkedCasesEventTrigger: false, cameFromFinalStep: true, serverLinkedApiError: false
    };

    component.getLinkedCases();

    expect(component.linkedCasesPage).toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
  });

  it('submits event-trigger links without changing service state and replaces the existing form control', () => {
    const retained = { id: 'retain' };
    const removed = { id: 'remove' };
    const setCaseEditForm = vi.fn();
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.linkedCasesService = {
      caseFieldValue: [retained, removed], linkedCases: [{ caseReference: 'remove', unlink: true }],
      isLinkedCasesEventTrigger: true, cachedFieldValues: null
    };
    component.formGroup = new FormGroup({ caseLinks: new FormControl([]) });
    component.caseEditForm = new FormGroup({ data: new FormGroup({ caseLinks: new FormControl(['stale']) }) });
    component.caseEditDataService = { setCaseEditForm };

    component.submitLinkedCases();

    expect(component.linkedCasesService.caseFieldValue).toEqual([retained, removed]);
    expect(component.linkedCasesService.cachedFieldValues).toBeNull();
    expect(component.formGroup.get('caseLinks')?.value).toEqual([retained]);
    expect(component.caseEditForm.get('data.caseLinks')?.value).toEqual([retained]);
    expect(setCaseEditForm).toHaveBeenCalledWith(component.caseEditForm);
  });

  it('sets final-step validation before submitting and advancing from check answers', () => {
    const updateValueAndValidity = vi.fn();
    const submitLinkedCases = vi.fn();
    const nextPage = vi.fn();
    const setFinalStep = vi.fn();
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    component.linkedCasesPages = LinkedCasesPages;
    component.journeyEndPageNumber = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    component.caseEditDataService = { setLinkedCasesJourneyAtFinalStep: setFinalStep };
    component.formGroup = { updateValueAndValidity };
    component.submitLinkedCases = submitLinkedCases;
    component.nextPage = nextPage;

    component.proceedToNextPage();

    expect(component.journeyPageNumber).toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
    expect(setFinalStep).toHaveBeenCalledWith(true);
    expect(updateValueAndValidity).toHaveBeenCalledOnce();
    expect(submitLinkedCases).toHaveBeenCalledOnce();
    expect(nextPage).toHaveBeenCalledOnce();
  });

  it('keeps final-step validation disabled while advancing from a non-final page', () => {
    const nextPage = vi.fn();
    const setFinalStep = vi.fn();
    const submitLinkedCases = vi.fn();
    const component = Object.create(WriteLinkedCasesFieldComponent.prototype);
    component.linkedCasesPage = LinkedCasesPages.LINK_CASE;
    component.linkedCasesPages = LinkedCasesPages;
    component.caseEditDataService = { setLinkedCasesJourneyAtFinalStep: setFinalStep };
    component.submitLinkedCases = submitLinkedCases;
    component.nextPage = nextPage;

    component.proceedToNextPage();

    expect(setFinalStep).toHaveBeenCalledWith(false);
    expect(submitLinkedCases).not.toHaveBeenCalled();
    expect(nextPage).toHaveBeenCalledOnce();
  });
});
