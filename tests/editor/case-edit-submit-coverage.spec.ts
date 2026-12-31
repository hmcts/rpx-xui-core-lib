import { FormControl, FormGroup } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEventTrigger, CaseField, CaseView, HttpError } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseEditPageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-page/case-edit-page.component';
import { CaseEditSubmitComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-submit/case-edit-submit.component';

export const registered = true;

const invalidFieldStates: Array<{ field: string; summaryValid: boolean; descriptionValid: boolean }> = [
  { field: 'summary', summaryValid: false, descriptionValid: true },
  { field: 'description', summaryValid: true, descriptionValid: false }
];

function createComponent(options: { summaryValid?: boolean; descriptionValid?: boolean; canSaveDraft?: boolean; origin?: string } = {}) {
  const eventTrigger = Object.assign(new CaseEventTrigger(), { case_fields: [], can_save_draft: options.canSaveDraft ?? false });
  const form = new FormGroup({ data: new FormGroup({ answer: new FormControl('confirmed') }) });
  const caseDetails = { case_id: 'case-123' } as CaseView;
  const caseEdit = {
    eventTrigger,
    form,
    caseDetails,
    isCaseFlagSubmission: false,
    isLinkedCasesSubmission: false,
    submit: vi.fn(),
    submitForm: vi.fn(),
    cancelled: { emit: vi.fn() }
  };
  const linkedCasesService = { resetLinkedCaseData: vi.fn() };
  const caseFlagStateService = { resetInitialCaseFlags: vi.fn() };
  const component = Object.assign(Object.create(CaseEditSubmitComponent.prototype), {
    caseEdit,
    eventTrigger,
    editForm: form,
    summary: { valid: options.summaryValid ?? true },
    description: { valid: options.descriptionValid ?? true },
    linkedCasesService,
    caseFlagStateService,
    route: { snapshot: { queryParamMap: { get: vi.fn(() => options.origin ?? null) } } }
  }) as CaseEditSubmitComponent;

  return { component, caseEdit, eventTrigger, form, caseDetails, linkedCasesService, caseFlagStateService };
}

describe('CaseEditSubmitComponent public behavior', () => {
  it('submits the current event, form and case details after valid summary fields', () => {
    const { component, caseEdit, eventTrigger, form, caseDetails, linkedCasesService } = createComponent();

    component.submit();

    expect(linkedCasesService.resetLinkedCaseData).toHaveBeenCalledOnce();
    expect(caseEdit.submitForm).toHaveBeenCalledExactlyOnceWith({
      eventTrigger,
      form,
      submit: caseEdit.submit,
      caseDetails
    });
  });

  it('initializes summary metadata, flag submission state and unresolved button placeholders', () => {
    const { component, caseEdit, eventTrigger, form } = createComponent();
    const profile = { roles: ['caseworker'] };
    const profileSubscription = { unsubscribe: vi.fn() };
    const validators = { addMarkDownValidators: vi.fn(() => ({ valid: true })) };
    const caseFlagStateService: { initialCaseFlags: unknown } = { initialCaseFlags: null };
    Object.assign(component, {
      profileNotifier: { profile: { subscribe: (next: (value: typeof profile) => void) => {
        next(profile);
        return profileSubscription;
      } } },
      orderService: { sort: (fields: unknown[]) => fields },
      formValidatorsService: validators,
      placeholderService: { resolvePlaceholders: vi.fn((_fields: object, text: string) => text.replace('${answer}', 'confirmed')) },
      PLACEHOLDER_PATTERN: /\$\{[a-zA-Z0-9_.\][]+\}/,
      caseFlagStateService
    });
    const flagField = { id: 'flags', field_type: { id: 'FlagLauncher' }, show_summary_content_option: 1 };
    const launcherField = { id: 'links', field_type: { id: 'ComponentLauncher' }, show_summary_content_option: 0 };
    Object.assign(eventTrigger, {
      case_fields: [flagField, launcherField], end_button_label: 'Review ${answer}'
    });
    Object.assign(caseEdit, { caseDetails: null, wizard: { pages: [] } });

    component.ngOnInit();

    expect(component.profile).toBe(profile);
    expect(component.contextFields).toBe(eventTrigger.case_fields);
    expect(component.triggerText).toBe('Review confirmed');
    expect(component.pageTitle).toBeTruthy();
    expect(caseEdit.isCaseFlagSubmission).toBe(true);
    expect(caseEdit.isLinkedCasesSubmission).toBe(true);
    expect(component.showSummaryFields).toHaveLength(1);
    expect(component.allFieldsValues).toEqual({ answer: 'confirmed' });
    expect(caseFlagStateService.initialCaseFlags).toEqual(form.value);
    expect(validators.addMarkDownValidators).toHaveBeenCalledTimes(2);
    component.ngOnDestroy();
    expect(profileSubscription.unsubscribe).toHaveBeenCalledOnce();
  });

  it('marks the submit view for message-only failures and stops on destroy', () => {
    const { component, caseEdit } = createComponent();
    const callbackErrorsSubject = new Subject<HttpError>();
    const markForCheck = vi.fn();
    Object.assign(caseEdit, { callbackErrorsSubject, caseDetails: null });
    Object.assign(component, {
      changeDetectorRef: { markForCheck },
      PLACEHOLDER_PATTERN: /\$\{[^}]+\}/,
      profileNotifier: { profile: of(null) },
      orderService: { sort: (fields: CaseField[]) => fields },
      formValidatorsService: { addMarkDownValidators: () => ({ valid: true }) }
    });
    const rejection = Object.assign(new HttpError(), { message: 'A case cannot be linked to itself' });

    component.ngOnInit();
    try {
      expect(markForCheck).not.toHaveBeenCalled();
      callbackErrorsSubject.next(rejection);
      expect(markForCheck).toHaveBeenCalledOnce();
    } finally {
      component.ngOnDestroy();
    }

    callbackErrorsSubject.next(rejection);
    expect(markForCheck).toHaveBeenCalledOnce();
  });

  it('passes merged current form and metadata values to the placeholder service', () => {
    const { component, caseEdit, eventTrigger } = createComponent();
    const profile = { roles: ['caseworker'] };
    const profileSubscription = { unsubscribe: vi.fn() };
    const resolvePlaceholders = vi.fn(() => 'Complete CASE-42 for Current answer');
    const placeholderText = 'Complete ${caseReference} for ${answer}';
    const metadataField = Object.assign(new CaseField(), { id: 'caseReference', value: 'CASE-42' });
    Object.assign(eventTrigger, { end_button_label: placeholderText });
    Object.assign(caseEdit, {
      caseDetails: { case_id: 'case-123', metadataFields: [metadataField], tabs: [] }
    });
    Object.assign(component, {
      profileNotifier: { profile: { subscribe: (next: (value: typeof profile) => void) => {
        next(profile);
        return profileSubscription;
      } } },
      orderService: { sort: (fields: unknown[]) => fields },
      formValidatorsService: { addMarkDownValidators: vi.fn(() => ({ valid: true })) },
      placeholderService: { resolvePlaceholders },
      caseFlagStateService: { initialCaseFlags: null },
      PLACEHOLDER_PATTERN: /\$\{[a-zA-Z0-9_.\]\[]+\}/
    });

    component.ngOnInit();

    expect(resolvePlaceholders).toHaveBeenCalledExactlyOnceWith(
      { caseReference: 'CASE-42', answer: 'confirmed' },
      placeholderText
    );
    expect(component.triggerText).toBe('Complete CASE-42 for Current answer');
    component.ngOnDestroy();
    expect(profileSubscription.unsubscribe).toHaveBeenCalledOnce();
  });

  it.each(invalidFieldStates)('does not submit when the $field control is invalid', ({ summaryValid, descriptionValid }) => {
    const { component, caseEdit, linkedCasesService } = createComponent({ summaryValid, descriptionValid });

    component.submit();

    expect(caseEdit.submitForm).not.toHaveBeenCalled();
    expect(linkedCasesService.resetLinkedCaseData).not.toHaveBeenCalled();
  });

  it('cancels a saved draft with the resumed-form discard status and resets flag state', () => {
    const { component, caseEdit, caseFlagStateService } = createComponent({ canSaveDraft: true, origin: 'viewDraft' });

    component.cancel();

    expect(caseFlagStateService.resetInitialCaseFlags).toHaveBeenCalledOnce();
    expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith({
      status: CaseEditPageComponent.RESUMED_FORM_DISCARD
    });
  });

  it('cancels a new saved form with the new-form discard status', () => {
    for (const origin of ['createCase', '']) {
      const { component, caseEdit } = createComponent({ canSaveDraft: true, origin });

      component.cancel();

      expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith({
        status: CaseEditPageComponent.NEW_FORM_DISCARD
      });
    }
  });

  it('emits a plain cancel event when draft saving is disabled', () => {
    const { component, caseEdit } = createComponent();

    component.cancel();

    expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith();
  });

  it('disables submission only while submitting or while callback errors exist', () => {
    const { component, caseEdit } = createComponent();
    const submitState = Object.assign(caseEdit, { isSubmitting: false, error: null as { callbackErrors?: unknown[] } | null });
    expect(component.isDisabled).toBe(false);
    submitState.isSubmitting = true;
    expect(component.isDisabled).toBe(true);
    submitState.isSubmitting = false;
    submitState.error = { callbackErrors: [{}] };
    expect(component.isDisabled).toBe(true);
    submitState.error = { callbackErrors: [] };
    expect(component.isDisabled).toBe(false);
  });

  it('sets the review title according to flag launcher mode', () => {
    const { component, eventTrigger } = createComponent();
    const flag = { field_type: { type: 'FlagLauncher' }, display_context_parameter: '#ARGUMENT(UPDATE,EXTERNAL)' };
    component.eventTrigger = Object.assign(eventTrigger, { case_fields: [flag] });
    expect(component['getPageTitle']()).toBe('Review support request');
    for (const displayContextParameter of [
      '#ARGUMENT(CREATE,EXTERNAL)',
      '#ARGUMENT(CREATE)',
      '#ARGUMENT(UPDATE)',
      '#ARGUMENT(CREATE,VERSION2.1)',
      '#ARGUMENT(UPDATE,VERSION2.1)'
    ]) {
      flag.display_context_parameter = displayContextParameter;
      expect(component['getPageTitle']()).toBe(
        displayContextParameter.includes('EXTERNAL') ? 'Review support request' : 'Review flag details'
      );
    }
    component.eventTrigger.case_fields = [];
    expect(component['getPageTitle']()).toBe('Check your answers');
  });

  it('detects unresolved placeholder text only when a string contains a placeholder', () => {
    const { component } = createComponent();
    component.PLACEHOLDER_PATTERN = /\$\{[a-zA-Z0-9_.\][]+\}/;

    expect(component['hasUnresolvedPlaceholder']('${completionNextStep}')).toBe(true);
    expect(component['hasUnresolvedPlaceholder']('Submit')).toBeFalsy();
    expect(component['hasUnresolvedPlaceholder'](null as never)).toBeFalsy();
  });

  it('compares summary fields by configured order, including zero and missing order', () => {
    const compare = CaseEditSubmitComponent.SHOW_SUMMARY_CONTENT_COMPARE_FUNCTION;
    expect(compare({ show_summary_content_option: 0 } as never, {} as never)).toBeLessThan(0);
    expect(compare({} as never, { show_summary_content_option: 1 } as never)).toBeGreaterThan(0);
    expect(compare({} as never, {} as never)).toBe(0);
    expect(compare({ show_summary_content_option: 2 } as never, { show_summary_content_option: 1 } as never)).toBe(1);
  });

  it('shows event notes only for enabled non-solicitor non-flag journeys', () => {
    const { component, eventTrigger, caseEdit } = createComponent();
    component.eventTrigger = Object.assign(eventTrigger, { show_event_notes: false });
    expect(component.showEventNotes()).toBe(false);
    component.eventTrigger.show_event_notes = null;
    expect(component.showEventNotes()).toBe(false);
    component.eventTrigger.show_event_notes = undefined;
    expect(component.showEventNotes()).toBe(false);
    component.eventTrigger.show_event_notes = true;
    component.profile = { isSolicitor: () => false } as never;
    expect(component.showEventNotes()).toBe(true);
    component.profile = { isSolicitor: () => true } as never;
    expect(component.showEventNotes()).toBe(false);
    component.profile = undefined;
    caseEdit.isCaseFlagSubmission = true;
    expect(component.showEventNotes()).toBe(false);
  });

  it('returns summary visibility from the configured flag and visible page fields', () => {
    const { component, eventTrigger } = createComponent();
    component.eventTrigger = Object.assign(eventTrigger, { show_summary: false });
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(false);

    vi.spyOn(component, 'isShown').mockReturnValue(true);
    component.eventTrigger.show_summary = true;
    component.wizard = { pages: [{ case_fields: [] }] } as never;
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(false);
    component.wizard.pages[0].case_fields = [{ id: 'hidden', show_summary_change_option: false }] as never;
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(false);
    component.wizard.pages[0].case_fields = [{ id: 'shown', show_summary_change_option: true }] as never;
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(true);

    component.eventTrigger.show_summary = null;
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(true);
  });

  it('reports read-only summary fields and delegates label and editability checks', () => {
    const { component, eventTrigger } = createComponent();
    component.eventTrigger = Object.assign(eventTrigger, { case_fields: [{ show_summary_content_option: -1 }, { show_summary_content_option: 0 }] });
    expect(component.readOnlySummaryFieldsToDisplayExists()).toBe(true);
    component.eventTrigger.case_fields = [Object.assign(new CaseField(), { show_summary_content_option: 3 })];
    expect(component.readOnlySummaryFieldsToDisplayExists()).toBe(true);
    component.eventTrigger.case_fields = [];
    expect(component.readOnlySummaryFieldsToDisplayExists()).toBe(false);
    const field = {} as never;
    const caseFieldService = {
      isLabel: vi.fn(() => true),
      isReadOnly: vi.fn((candidate: { display_context?: string }) => candidate.display_context === 'READONLY')
    };
    Object.assign(component, { caseFieldService });
    const readOnlyField = { display_context: 'READONLY' } as never;
    const editableField = { display_context: 'OPTIONAL' } as never;
    expect(component.isLabel(field)).toBe(true);
    expect(component.isChangeAllowed(readOnlyField)).toBe(false);
    expect(component.isChangeAllowed(editableField)).toBe(true);
    expect(caseFieldService.isLabel).toHaveBeenCalledExactlyOnceWith(field);
    expect(caseFieldService.isReadOnly.mock.calls).toEqual([[readOnlyField], [editableField]]);
  });

  it('uses case details for fields and title, with safe empty title and cancel labels', () => {
    const { component, caseEdit, eventTrigger } = createComponent();
    component.eventTrigger = eventTrigger;
    const caseEditDetails = Object.assign(caseEdit, {
      caseDetails: { state: { title_display: 'Case title' }, metadataFields: [], tabs: [] },
      getCaseId: vi.fn(() => 'case-123')
    });
    Object.assign(component, { caseEdit: caseEditDetails });
    expect(component['getCaseFields']()).toEqual([]);
    expect(component.getCaseId()).toBe('case-123');
    expect(component.getCaseTitle()).toBe('Case title');
    expect(component.getCancelText()).toBe('Cancel');
    component.caseEdit.caseDetails.state.title_display = '';
    expect(component.getCaseTitle()).toBe('');
    component.eventTrigger.can_save_draft = true;
    expect(component.getCancelText()).toBe('Return to case list');
  });

  it('navigates back to the last visible wizard page and records the active journey state', () => {
    const { component, caseEdit, caseFlagStateService, linkedCasesService } = createComponent();
    const navigateToPage = vi.fn(() => Promise.resolve());
    Object.assign(caseEdit, { navigateToPage });
    caseEdit.isCaseFlagSubmission = true;
    caseEdit.isLinkedCasesSubmission = true;
    const flagState = Object.assign(caseFlagStateService, { lastPageFieldState: 4, fieldStateToNavigate: 0 });
    const linksState = Object.assign(linkedCasesService, { cameFromFinalStep: false });
    Object.assign(component, { caseFlagStateService: flagState, linkedCasesService: linksState });
    component.wizard = { pages: [{ id: 'hidden' }, { id: 'last-visible' }], reverse: () => [{ id: 'last-visible' }, { id: 'hidden' }] } as never;
    vi.spyOn(component, 'isShown').mockImplementation((page) => (page as { id: string }).id === 'last-visible');
    component.previous();
    expect(flagState.fieldStateToNavigate).toBe(4);
    expect(linksState.cameFromFinalStep).toBe(true);
    expect(navigateToPage).toHaveBeenCalledExactlyOnceWith('last-visible');
    component.wizard = { pages: [{ id: 'hidden' }], reverse: () => [{ id: 'hidden' }] } as never;
    navigateToPage.mockClear();
    expect(component.hasPrevious()).toBe(false);
    component.previous();
    expect(navigateToPage).not.toHaveBeenCalled();

    component.navigateToPage('somePage');
    expect(navigateToPage).toHaveBeenCalledExactlyOnceWith('somePage');
  });

  it('selects the matching case-links field and restores only the original references on cancel', () => {
    const { component, caseEdit } = createComponent();
    const links = { id: 'caseLinks', value: [
      { value: { CaseReference: 'keep' } }, { value: { CaseReference: 'remove' } }
    ] };
    caseEdit.caseDetails = { tabs: [{ fields: [links, { id: 'other' }] }] } as never;
    caseEdit.isLinkedCasesSubmission = true;
    const linksState = { resetLinkedCaseData: vi.fn(), initialCaseLinkRefs: ['keep'] as string[] };
    Object.assign(component, { linkedCasesService: linksState });
    component.cancel();
    expect(links.value).toEqual([{ value: { CaseReference: 'keep' } }]);
    expect(linksState.resetLinkedCaseData).toHaveBeenCalledOnce();
    expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith();
  });

  it('copies an existing case flag into a resubmission without retaining null identifiers', () => {
    const { component, caseEdit, form } = createComponent();
    const field = {
      id: 'flags',
      _value: { details: [{ id: 'new' }, { id: null }] },
      formatted_value: { groupId: 'group-1', visibility: 'EXTERNAL', details: [] } as Record<string, unknown>
    };
    form.setValue({ data: { answer: 'confirmed' } });
    const flagForm = new FormGroup({ data: new FormGroup({ flags: new FormControl({ details: [{ id: 'new' }, { id: null }] }) }) });
    component.editForm = flagForm;
    caseEdit.isCaseFlagSubmission = true;
    component.eventTrigger.case_fields = [field] as never;
    Object.assign(component, { caseFlagStateService: { initialCaseFlags: { data: { flags: { details: [{ id: 'old' }] } } } } });
    component.checkExistingDataInSubmission();
    expect(field._value).toEqual({ details: [{ id: 'new' }, { id: 'old' }], groupId: 'group-1', visibility: 'EXTERNAL' });
    expect(field.formatted_value.details).toBe(field._value.details);
    expect(flagForm.value.data.flags.details).toEqual([{ id: 'new' }]);
  });
});
