import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { FieldTypeSanitiser, FormValueService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditPageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-page/case-edit-page.component';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';

export const registered = true;

function createPage(invalidFields: unknown[] = [], linkedCasesAtFinalStep = false) {
  const pageValidationService = { getInvalidFields: vi.fn(() => invalidFields) };
  const page = Object.assign(Object.create(CaseEditPageComponent.prototype), {
    currentPage: {
      id: 'linked-cases',
      case_fields: [{ id: 'LinkedCasesComponentLauncher', field_type: { type: 'ComponentLauncher' } }]
    },
    editForm: new FormGroup({ data: new FormGroup({}) }),
    pageValidationService,
    isLinkedCasesJourneyAtFinalStep: linkedCasesAtFinalStep
  });
  return { page: page as CaseEditPageComponent, pageValidationService };
}

function createErrorPage(field: Record<string, unknown>, errors: Record<string, boolean>) {
  const control = new FormControl('');
  control.setErrors(errors);
  const addFormValidationError = vi.fn();
  const setMandatoryError = vi.fn();
  const page = Object.assign(Object.create(CaseEditPageComponent.prototype), {
    editForm: new FormGroup({ data: new FormGroup({ [field.id as string]: control }) }),
    validationErrors: [],
    caseFieldService: { isReadOnly: vi.fn(() => false) },
    pageValidationService: { isHidden: vi.fn(() => false) },
    caseEditDataService: { addFormValidationError },
    addressService: { setMandatoryError },
    getAutocompleteUserControlName: vi.fn((caseField: { id: string }) => caseField.id),
    getInterpolatedFieldLabel: vi.fn(() => 'Field label'),
    isAutocompleteUserField: vi.fn(() => false)
  });
  return { page: page as CaseEditPageComponent, control, addFormValidationError, setMandatoryError };
}

describe('Case edit page user-facing validation and error navigation', () => {
  it('blocks page transition while a linked-cases journey is unfinished', () => {
    const { page, pageValidationService } = createPage();

    expect(page.currentPageIsNotValid()).toBe(true);
    expect(pageValidationService.getInvalidFields).toHaveBeenCalledWith(page.currentPage, page.editForm);
  });

  it('allows the linked-cases page when it is complete and has no invalid fields', () => {
    const { page } = createPage([], true);

    expect(page.currentPageIsNotValid()).toBe(false);
  });

  it('continues to block page transition when ordinary field validation fails', () => {
    const invalidField = { id: 'required-field' };
    const { page } = createPage([invalidField], true);

    expect(page.currentPageIsNotValid()).toBe(true);
  });

  it('scrolls to and focuses the field selected from the error summary', () => {
    const element = {
      scrollIntoView: vi.fn(),
      focus: vi.fn()
    } as unknown as HTMLElement;
    const findElement = vi.spyOn(document, 'getElementById').mockReturnValue(element);
    const { page } = createPage();

    page.navigateToErrorElement('required-field');

    expect(findElement).toHaveBeenCalledWith('required-field');
    expect(element.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(element.focus).toHaveBeenCalledOnce();
  });

  it('does nothing when an error-summary target is empty or no longer exists', () => {
    const findElement = vi.spyOn(document, 'getElementById').mockReturnValue(null);
    const { page } = createPage();

    page.navigateToErrorElement('missing-field');
    page.navigateToErrorElement('');

    expect(findElement).toHaveBeenCalledOnce();
  });

  it('uses the linked-case page number when available and delegates page navigation', () => {
    const state = {
      getJourneyCollection: vi.fn(() => [{ linkedCasesPage: 2, fieldState: 1, journeyStartPageNumber: 1, journeyEndPageNumber: 3 }]),
      next: vi.fn(),
      previous: vi.fn()
    };
    const page = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: state,
      hasPreviousPage$: new BehaviorSubject(false)
    }) as CaseEditPageComponent;

    expect(page.getPageNumber()).toBe(2);
    expect(page.isAtStart()).toBe(false);
    expect(page.isAtEnd()).toBe(false);
    expect(page.isDisabled()).toBe(false);
    page.nextStep();
    page.previousStep();
    expect(state.next).toHaveBeenCalledOnce();
    expect(state.previous).toHaveBeenCalledOnce();
  });

  it('uses ordinary field state and previous-page availability when no linked-case page exists', () => {
    let journey: { fieldState?: number; linkedCasesPage?: number; journeyStartPageNumber?: number; journeyEndPageNumber?: number } = {
      fieldState: 1, journeyStartPageNumber: 1, journeyEndPageNumber: 1
    };
    const state = { getJourneyCollection: vi.fn(() => [journey]) };
    const page = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: state,
      hasPreviousPage$: new BehaviorSubject(false)
    }) as CaseEditPageComponent;

    expect(page.getPageNumber()).toBe(1);
    expect(page.isAtStart()).toBe(true);
    expect(page.isAtEnd()).toBe(true);
    expect(page.isDisabled()).toBe(true);
    page.hasPreviousPage$.next(true);
    journey = {};
    expect(page.isAtStart()).toBe(false);
    expect(page.isDisabled()).toBe(false);
  });

  it.each([
    ['required', 'field-1', '%FIELDLABEL% is required'],
    ['pattern', 'field-1', '%FIELDLABEL% is not valid'],
    ['minlength', 'field-1', '%FIELDLABEL% is below the minimum length'],
    ['maxlength', 'field-1', '%FIELDLABEL% exceeds the maximum length'],
    ['markDownPattern', 'field-1', 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field.'],
    ['unsafeRichText', 'field-1', 'The data entered is not valid for %FIELDLABEL%. Potentially unsafe HTML content is not allowed in this field.']
  ])('adds the existing %s validation message and marks its control dirty', (error, id, message) => {
    const field = { id, isComplex: () => false, isCollection: () => false, field_type: { type: 'Text' } };
    const h = createErrorPage(field, { [error]: true });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(h.page.generateErrorMessage([field] as never)).toBe(true);
    expect(h.addFormValidationError).toHaveBeenCalledWith({ id, message, label: 'Field label' });
    expect(h.control.dirty).toBe(!['markDownPattern', 'unsafeRichText'].includes(error));
  });

  it('uses the address-specific required message and sets the address error state', () => {
    const field = { id: 'AddressLine1', isComplex: () => false, isCollection: () => false, field_type: { type: 'Text' } };
    const h = createErrorPage(field, { required: true });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    h.page.generateErrorMessage([field] as never);

    expect(h.setMandatoryError).toHaveBeenCalledWith(true);
    expect(h.addFormValidationError).toHaveBeenCalledWith({ id: 'AddressLine1', message: 'An address is required' });
  });

  it('reports an indeterminate error when invalid fields are hidden, read-only or missing controls', () => {
    const field = { id: 'missing', isComplex: () => false, isCollection: () => false };
    const h = createErrorPage(field, {});
    h.page['caseFieldService'].isReadOnly = vi.fn(() => true);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(h.page.generateErrorMessage([field] as never)).toBe(true);
    expect(h.page.validationErrors[0]).toEqual({ id: null, message: 'The field that is causing the error cannot be determined but there is an error present' });
    h.page.validationErrors.length = 0;
    h.page['caseFieldService'].isReadOnly = vi.fn(() => false);
    h.page['pageValidationService'].isHidden = vi.fn(() => true);
    h.page.generateErrorMessage([field] as never, undefined, 'complex-path');
    expect(h.page.validationErrors[0].id).toBe('complex-path');
  });
});

describe('Case edit page navigation state contract', () => {
  it('uses linked-case page state first and falls back to the field state when no link page exists', () => {
    const state: { linkedCasesPage?: number; fieldState: number; journeyStartPageNumber: number; journeyEndPageNumber: number } = {
      linkedCasesPage: 2, fieldState: 1, journeyStartPageNumber: 2, journeyEndPageNumber: 5
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: { getJourneyCollection: vi.fn(() => [state]) },
      hasPreviousPage$: new BehaviorSubject(false)
    }) as CaseEditPageComponent;

    expect(component.getPageNumber()).toBe(2);
    expect(component.isAtStart()).toBe(true);
    expect(component.isAtEnd()).toBe(false);
    expect(component.isDisabled()).toBe(true);

    state.linkedCasesPage = undefined;
    expect(component.getPageNumber()).toBe(1);
    expect(component.isAtStart()).toBe(false);
    expect(component.isDisabled()).toBe(false);
    state.fieldState = 5;
    expect(component.isAtEnd()).toBe(true);
  });

  it('delegates final actions and multipage step changes to their owners', async () => {
    const submit = vi.fn();
    const cancel = vi.fn();
    const next = vi.fn();
    const previous = vi.fn();
    const detectChanges = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      submit, cancel, multipageComponentStateService: { next, previous }, cdRef: { detectChanges }
    }) as CaseEditPageComponent;

    component.onFinalNext();
    component.onFinalPrevious();
    component.nextStep();
    component.previousStep();
    component.ngAfterViewChecked();

    expect(submit).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
    expect(previous).toHaveBeenCalledOnce();
    expect(detectChanges).toHaveBeenCalledOnce();
  });

  it('clears page state, publishes callback state and forwards event completion', async () => {
    const pageChanged = vi.fn();
    const resetErrors = vi.fn();
    const saveDraft = vi.fn();
    const next = vi.fn().mockResolvedValue(true);
    const previous = vi.fn().mockResolvedValue(true);
    const onEventCanBeCompleted = vi.fn();
    const caseEdit = {
      eventTrigger: { id: 'event' }, caseDetails: { case_id: 'CASE-10' }, submit: vi.fn(), ignoreWarning: false,
      isSubmitting: true, next, previous, hasPrevious: vi.fn(() => true), onEventCanBeCompleted
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit, eventTrigger: caseEdit.eventTrigger, editForm: new FormGroup({}), currentPage: { id: 'page-1' },
      isSubmitting: true, canNavigateToSummaryPage: vi.fn(() => true), resetErrors, saveDraft,
      formValuesChanged: true, pageChangeSubject: { next: pageChanged }
    }) as CaseEditPageComponent;

    component.callbackErrorsNotify({ ignoreWarning: true, triggerText: 'Continue' } as never);
    await component.next();
    await component.previous();
    expect(component.hasPrevious()).toBe(true);
    component.onEventCanBeCompleted(true);

    expect(caseEdit.ignoreWarning).toBe(true);
    expect(component.triggerText).toBe('Continue');
    expect(caseEdit.isSubmitting).toBe(false);
    expect(resetErrors).toHaveBeenCalledTimes(2);
    expect(saveDraft).toHaveBeenCalledOnce();
    expect(pageChanged).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenCalledExactlyOnceWith('page-1');
    expect(previous).toHaveBeenCalledExactlyOnceWith('page-1');
    expect(onEventCanBeCompleted).toHaveBeenCalledExactlyOnceWith({
      eventTrigger: caseEdit.eventTrigger, eventCanBeCompleted: true, caseDetails: caseEdit.caseDetails,
      form: component.editForm, submit: caseEdit.submit
    });
  });
});

describe('Case edit page cleanup and recovery contracts', () => {
  it('removes only unlinked case references and temporary unlink fields before submission', () => {
    const form = new FormGroup({ data: new FormGroup({
      caseLinks: new FormArray([new FormControl('one'), new FormControl('two')]), caseNameHmctsInternal: new FormControl('temporary'),
      maintainCaseLinksFlag: new FormControl(true)
    }) });
    const linkedCasesService = {
      isLinkedCasesEventTrigger: false, casesToUnlink: ['one'], caseFieldValue: [{ id: 'one' }, { id: 'two' }], linkedCases: [] as unknown[]
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { id: 'ordinary-event', case_fields: [] }, caseEdit: { isSubmitting: true }, editForm: form,
      linkedCasesService, caseFlagStateService: {}, multipageComponentStateService: { getJourneyCollection: (): unknown[] => [] },
      validationErrors: [], caseEditDataService: { clearFormValidationErrors: vi.fn() }, focusService: { focus: vi.fn() }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(false);

    component.submit();

    expect(linkedCasesService.caseFieldValue).toEqual([{ id: 'two' }]);
    expect(form.get('data.caseNameHmctsInternal')).toBeNull();
    expect(form.get('data.maintainCaseLinksFlag')).toBeNull();
  });

  it('removes null link-only fields when submitting the linked-cases journey', () => {
    const form = new FormGroup({ data: new FormGroup({
      caseNameHmctsInternal: new FormControl(null), caseLinksFlag: new FormControl(null), keep: new FormControl('value')
    }) });
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { id: 'linked-event', case_fields: [] }, caseEdit: { isSubmitting: true }, editForm: form,
      linkedCasesService: { isLinkedCasesEventTrigger: true, casesToUnlink: [], caseFieldValue: [], linkedCases: ['CASE-1'] },
      caseFlagStateService: {}, multipageComponentStateService: { getJourneyCollection: (): unknown[] => [] },
      validationErrors: [], caseEditDataService: { clearFormValidationErrors: vi.fn() }, focusService: { focus: vi.fn() }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(false);

    component.submit();

    expect(form.get('data.caseNameHmctsInternal')).toBeNull();
    expect(form.get('data.caseLinksFlag')).toBeNull();
    expect(form.get('data.keep')?.value).toBe('value');
  });

  it('resets an unfinished flag journey only at the final stage', () => {
    const flagLauncher = new FormControl('flag');
    const state = { getJourneyCollection: vi.fn(() => [{ fieldState: 3, journeyEndPageNumber: 3 }]) };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ flagLauncherInternal: flagLauncher }) }),
      multipageComponentStateService: state
    }) as CaseEditPageComponent;
    flagLauncher.setErrors({ notAllCaseFlagStagesCompleted: true });

    component.checkForStagesCompleted();
    expect(flagLauncher.errors).toBeNull();
    state.getJourneyCollection = vi.fn(() => [{ fieldState: 2, journeyEndPageNumber: 3 }]);
    flagLauncher.setErrors({ notAllCaseFlagStagesCompleted: true });
    component.checkForStagesCompleted();
    expect(flagLauncher.errors).toEqual({ notAllCaseFlagStagesCompleted: true });
  });

  it('always restores focus after previous-page callback errors', async () => {
    const error = new Error('previous failed');
    const focus = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      buildCaseEventData: vi.fn(() => ({ event_data: { prior: true } })), updateFormData: vi.fn(),
      previous: vi.fn(() => Promise.reject(error)), getPageNumber: vi.fn(() => 2), previousStep: vi.fn(),
      multipageComponentStateService: { getJourneyCollection: (): unknown[] => [{ fieldState: 2 }] },
      focusService: { focus }, clearValidationErrors: vi.fn(), handleError: vi.fn()
    }) as CaseEditPageComponent;

    await component.toPreviousPage();

    expect(component.buildCaseEventData).toHaveBeenCalledWith(true);
    expect(component.updateFormData).toHaveBeenCalledWith({ data: { prior: true }, event_data: { prior: true } });
    expect(component['handleError']).toHaveBeenCalledExactlyOnceWith(error);
    expect(focus).toHaveBeenCalledOnce();
  });

  it('updates matching non-object event-trigger values and ignores unknown fields', () => {
    const field = { id: 'field', value: 'old' };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {}) as CaseEditPageComponent;

    component.updateEventTriggerCaseFields('field', { data: { field: 'new' } } as never, { case_fields: [field] } as never);
    component.updateEventTriggerCaseFields('missing', { data: { missing: 'ignored' } } as never, { case_fields: [field] } as never);

    expect(field.value).toBe('new');
  });
});

describe('Case edit page migrated flow', () => {
  it('delegates navigation actions and records whether form values changed', async () => {
    const multipageComponentStateService = { next: vi.fn(), previous: vi.fn() };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: {
        first: vi.fn(() => Promise.resolve(true)),
        next: vi.fn(() => Promise.resolve(true)),
        previous: vi.fn(() => Promise.resolve(true)),
        hasPrevious: vi.fn(() => true),
        isSubmitting: true,
        getNextPage: vi.fn(() => undefined),
        callbackErrorsSubject: { next: vi.fn() },
        ignoreWarning: false
      },
      eventTrigger: { can_save_draft: false, show_summary: true },
      currentPage: { id: 'page-1' },
      multipageComponentStateService,
      pageChangeSubject: new Subject<boolean>(),
      formValuesChanged: false
    }) as CaseEditPageComponent;

    component.applyValuesChanged(true);
    expect(component.formValuesChanged).toBe(true);
    await expect(component.first()).resolves.toBe(true);
    component.nextStep();
    component.previousStep();
    expect(component.hasPrevious()).toBe(true);
    expect(component.submitting()).toBe(true);
    await component.next();
    await component.previous();
    expect(component.caseEdit.next).toHaveBeenCalledExactlyOnceWith('page-1');
    expect(component.caseEdit.previous).toHaveBeenCalledExactlyOnceWith('page-1');
    expect(multipageComponentStateService.next).toHaveBeenCalledOnce();
    expect(multipageComponentStateService.previous).toHaveBeenCalledOnce();
  });

  it('updates only fields in the wizard and merges object values without erasing null callback values', () => {
    const form = new FormGroup({ data: new FormGroup({
      field: new FormControl({ nested: { value: 'before' }, other: 'before' }),
      outside: new FormControl('unchanged')
    }) });
    const field = { id: 'field', value: { nested: { value: 'kept' }, other: 'old' } };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      wizard: { findWizardPage: (id: string) => id === 'field' ? { id: 'page-1' } : undefined },
      caseEdit: { eventTrigger: { case_fields: [field] } },
      editForm: form
    }) as CaseEditPageComponent;

    component.updateFormData({ data: { field: { nested: { value: null }, other: 'updated' }, outside: 'ignored' } } as never);

    expect(field.value).toEqual({ nested: { value: 'kept' }, other: 'updated' });
    expect(form.get('data.field')?.value).toEqual({ nested: { value: null }, other: 'updated' });
    expect(form.get('data.outside')?.value).toBe('unchanged');
    expect(component.pageWithFieldExists('outside')).toBeUndefined();
  });

  it('keeps flag-launcher trigger fields untouched by mid-event data', () => {
    const field = { id: 'flags', field_type: { type: 'FlagLauncher' }, value: { details: [{ id: 'before' }] } };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {}) as CaseEditPageComponent;

    component.updateEventTriggerCaseFields('flags', { data: { flags: { details: [{ id: 'after' }] } } } as never,
      { case_fields: [field] } as never);

    expect(field.value).toEqual({ details: [{ id: 'before' }] });
  });

  it('updates ordinary controls but preserves optional collections and disabled controls', () => {
    const optionalCollection = new FormControl([{ id: 'one' }, { id: 'two' }]);
    Object.assign(optionalCollection, { caseField: { display_context: 'OPTIONAL', field_type: { type: 'Collection' } } });
    const disabled = new FormControl({ value: 'disabled', disabled: true });
    const ordinary = new FormControl('before');
    const component = Object.create(CaseEditPageComponent.prototype) as CaseEditPageComponent;
    const form = new FormGroup({ data: new FormGroup({ optionalCollection, disabled, ordinary }) });

    component.updateFormControlsValue(form, 'optionalCollection', [{ id: 'one' }]);
    component.updateFormControlsValue(form, 'disabled', { value: 'changed' });
    component.updateFormControlsValue(form, 'ordinary', 'after');

    expect(optionalCollection.value).toHaveLength(2);
    expect(disabled.value).toBe('disabled');
    expect(ordinary.value).toBe('after');
  });

  it('builds event data from current and earlier pages with tokens, warning state and case identity', () => {
    const current = { id: 'current', order: 2, case_fields: [{ id: 'answer' }] };
    const earlier = { id: 'earlier', order: 1, case_fields: [{ id: 'previous' }] };
    const formValueService = {
      filterCurrentPageFields: vi.fn((_fields: unknown[], value: unknown) => value),
      sanitiseDynamicLists: vi.fn(),
      sanitise: vi.fn(() => ({ data: { answer: 'yes', previous: 'also-yes' } })),
      removeUnnecessaryFields: vi.fn()
    };
    const validPageListCaseFieldsService = { deleteNonValidatedFields: vi.fn() };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      currentPage: current,
      wizard: { pages: [earlier, current] },
      editForm: new FormGroup({ data: new FormGroup({ answer: new FormControl('yes') }) }),
      eventTrigger: { event_token: 'token-1', case_fields: [] },
      caseEdit: { ignoreWarning: true, validPageList: [], caseDetails: { case_id: 'CASE-1' } },
      formValueService,
      validPageListCaseFieldsService
    }) as CaseEditPageComponent;

    const data = component.buildCaseEventData(true) as unknown as Record<string, unknown>;

    expect(data).toMatchObject({ event_data: { answer: 'yes', previous: 'also-yes' }, event_token: 'token-1', ignore_warning: true, case_reference: 'CASE-1' });
    expect(formValueService.filterCurrentPageFields).toHaveBeenCalledTimes(2);
    expect(validPageListCaseFieldsService.deleteNonValidatedFields).toHaveBeenCalledTimes(2);
    expect(formValueService.removeUnnecessaryFields).toHaveBeenNthCalledWith(1, expect.any(Object), current.case_fields, true, true, false, current.case_fields);
  });

  it('handles trigger text and case labels with and without a summary destination', () => {
    const getNextPage = vi.fn(() => undefined);
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { can_save_draft: true, show_summary: false, end_button_label: 'Finish' },
      currentPage: { id: 'page-1' },
      wizard: {},
      editForm: new FormGroup({ data: new FormGroup({}) }),
      caseEdit: { getNextPage, caseDetails: { case_id: 'CASE-2', state: { title_display: 'Case title' } } }
    }) as CaseEditPageComponent;

    expect(component['getTriggerText']()).toBe('Finish');
    expect(component.getCancelText()).toBe('Return to case list');
    expect(component.getCaseId()).toBe('CASE-2');
    expect(component.getCaseTitle()).toBe('Case title');
    expect(component.demoteCaseTitleHeadingLevel('# Heading')).toBe('## Heading');
    expect(component.demoteCaseTitleHeadingLevel('## Heading')).toBe('## Heading');
    expect(component.demoteCaseTitleHeadingLevel('')).toBe('');
    component.eventTrigger.end_button_label = '';
    expect(component['getTriggerText']()).toBe('Submit');
    getNextPage.mockReturnValue({ id: 'next' });
    expect(component['getTriggerText']()).toBe(CaseEditPageComponent.TRIGGER_TEXT_SAVE);
  });

  it('returns translated label arguments only for non-empty labels and resolves field placeholders', () => {
    const placeholderService = { resolvePlaceholders: vi.fn((_fields: unknown, label: string) => label.replace('${name}', 'Ada')) };
    const fieldsUtils = { mergeLabelCaseFieldsAndFormFields: vi.fn(() => ({ name: 'Ada' })) };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ name: new FormControl('Ada') }) }),
      caseFields: [], eventTrigger: { case_fields: [] }, placeholderService, fieldsUtils
    }) as CaseEditPageComponent;

    expect(component.getRpxTranslatePipeArgs('Hello ${name}')).toEqual({ FIELDLABEL: 'Hello Ada' });
    expect(component.getRpxTranslatePipeArgs('')).toBeNull();
    expect(component['getInterpolatedFieldLabel']({ label: '' } as never)).toBe('Field');
    expect(placeholderService.resolvePlaceholders).toHaveBeenCalled();
  });

  it('uses the field type to create stable autocomplete control names', () => {
    const component = Object.create(CaseEditPageComponent.prototype) as CaseEditPageComponent;
    expect(component['getAutocompleteUserControlName']({ id: 'judge', field_type: { type: 'JudicialUser' } } as never)).toBe('judge_judicialUserControl');
    expect(component['getAutocompleteUserControlName']({ id: 'staff', field_type: { type: 'StaffUser' } } as never)).toBe('staff_staffUserControl');
    expect(component['getAutocompleteUserControlName']({ id: 'text', field_type: { type: 'Text' } } as never)).toBe('text');
    expect(component['isAutocompleteUserField']({ id: 'staff', field_type: { type: 'StaffUser' } } as never)).toBe(true);
  });

  it('blocks a linked-cases final step and publishes the visible next-page error', () => {
    const focusService = { focus: vi.fn() };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: { getJourneyCollection: (): unknown[] => [] },
      caseFlagStateService: { fieldStateToNavigate: undefined },
      eventTrigger: { id: 'event', case_fields: [] },
      linkedCasesService: { isLinkedCasesEventTrigger: false, casesToUnlink: [], caseFieldValue: [] },
      editForm: new FormGroup({ data: new FormGroup({}) }),
      currentPage: { id: 'page-1', case_fields: [] },
      caseEdit: { isSubmitting: false },
      validationErrors: [],
      addressService: { setMandatoryError: vi.fn() },
      focusService
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(true);
    vi.spyOn(component, 'isLinkedCasesJourney').mockReturnValue(true);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.submit();

    expect(component.validationErrors).toEqual([{ id: 'next-button', message: 'Please select Next to go to the next page' }]);
    expect(component.caseEdit.isSubmitting).toBe(false);
    expect(focusService.focus).toHaveBeenCalledOnce();
  });

  it('validates a page, releases its spinner and advances after a successful callback', () => {
    const form = new FormGroup({ data: new FormGroup({}) });
    const validate = vi.fn(() => of(undefined));
    const unregister = vi.fn();
    const addressService = { setMandatoryError: vi.fn() };
    const focusService = { focus: vi.fn() };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: { getJourneyCollection: (): unknown[] => [] },
      caseFlagStateService: { fieldStateToNavigate: undefined },
      eventTrigger: { id: 'event', case_fields: [], show_summary: true, can_save_draft: false },
      linkedCasesService: { isLinkedCasesEventTrigger: false, casesToUnlink: [], caseFieldValue: [], linkedCases: [] },
      editForm: form,
      currentPage: { id: 'page-1', case_fields: [] },
      caseEdit: { isSubmitting: false, validPageList: [], validate },
      addressService,
      loadingService: { register: vi.fn(() => 'spinner'), unregister },
      focusService,
      validationErrors: []
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(false);
    vi.spyOn(component, 'buildCaseEventData').mockReturnValue({} as never);
    const advance = vi.spyOn(component, 'next').mockResolvedValue(true);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.submit();

    expect(validate).toHaveBeenCalledExactlyOnceWith({}, 'page-1');
    expect(unregister).toHaveBeenCalledExactlyOnceWith('spinner');
    expect(component.caseEdit.isSubmitting).toBe(false);
    expect(advance).toHaveBeenCalledOnce();
    expect(addressService.setMandatoryError).toHaveBeenCalledExactlyOnceWith(false);
    expect(component.caseEdit.validPageList).toEqual([component.currentPage]);
  });

  it('keeps the submit state set when the validated final-page transition starts event submission', () => {
    const form = new FormGroup({ data: new FormGroup({}) });
    const validate = vi.fn(() => of(undefined));
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      multipageComponentStateService: { getJourneyCollection: (): unknown[] => [] },
      caseFlagStateService: { fieldStateToNavigate: undefined },
      eventTrigger: { id: 'event', case_fields: [], show_summary: false, show_event_notes: false, can_save_draft: false },
      linkedCasesService: { isLinkedCasesEventTrigger: false, casesToUnlink: [], caseFieldValue: [], linkedCases: [] },
      editForm: form,
      currentPage: { id: 'page-1', case_fields: [] },
      caseEdit: { isSubmitting: false, validPageList: [], validate },
      addressService: { setMandatoryError: vi.fn() },
      loadingService: { register: vi.fn(() => 'spinner'), unregister: vi.fn() },
      focusService: { focus: vi.fn() },
      validationErrors: []
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(false);
    vi.spyOn(component, 'buildCaseEventData').mockReturnValue({} as never);
    vi.spyOn(component, 'next').mockImplementation(() => {
      component.caseEdit.isSubmitting = true;
      return undefined as never;
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(() => component.submit()).not.toThrow();

    expect(component.caseEdit.isSubmitting).toBe(true);
  });

  it('routes callback details to field mapping and publishes the complete error to both listeners', () => {
    const error = { details: { field_errors: [{ id: 'name', message: 'invalid' }] } };
    const callbackErrorsSubject = { next: vi.fn() };
    const pageErrors = { next: vi.fn() };
    const mapFieldErrors = vi.fn();
    const logger = { error: vi.fn() };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: { isSubmitting: true, callbackErrorsSubject, error: null },
      callbackErrorsSubject: pageErrors,
      editForm: new FormGroup({ data: new FormGroup({}) }),
      formErrorService: { mapFieldErrors },
      logger
    }) as CaseEditPageComponent;

    component['handleError'](error as never);

    expect(component.caseEdit.isSubmitting).toBe(false);
    expect(component.caseEdit.error).toBe(error);
    expect(callbackErrorsSubject.next).toHaveBeenCalledExactlyOnceWith(error);
    expect(pageErrors.next).toHaveBeenCalledExactlyOnceWith(error);
    expect(mapFieldErrors).toHaveBeenCalledExactlyOnceWith(error.details.field_errors, component.editForm.controls.data, 'validation');
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('Case edit page handled an error.', { error });
  });

  it('clears a completed flag-stage error only at the final journey page', () => {
    const flagLauncher = new FormControl(null);
    flagLauncher.setErrors({ notAllCaseFlagStagesCompleted: true });
    const journeyState = { getJourneyCollection: () => [{ fieldState: 3, journeyEndPageNumber: 3 }] };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ flagLauncherInternal: flagLauncher }) }),
      multipageComponentStateService: journeyState
    }) as CaseEditPageComponent;

    component.checkForStagesCompleted();
    expect(flagLauncher.errors).toBeNull();
    flagLauncher.setErrors({ notAllCaseFlagStagesCompleted: true });
    journeyState.getJourneyCollection = () => [{ fieldState: 2, journeyEndPageNumber: 3 }];
    component.checkForStagesCompleted();
    expect(flagLauncher.errors).toEqual({ notAllCaseFlagStagesCompleted: true });
  });

  it('discards unchanged drafts with the right status and clears case, validation and journey state', () => {
    const emit = vi.fn();
    const removeCachedCase = vi.fn();
    const reset = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { can_save_draft: true }, formValuesChanged: false,
      route: { snapshot: { queryParamMap: { get: () => 'viewDraft' } } },
      caseEdit: { cancelled: { emit }, caseNotifier: { removeCachedCase } },
      multipageComponentStateService: { reset }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'isLinkedCasesJourney').mockReturnValue(false);

    component.cancel();

    expect(emit).toHaveBeenCalledExactlyOnceWith({ status: CaseEditPageComponent.RESUMED_FORM_DISCARD });
    expect(removeCachedCase).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });

  it.each([
    ['createCase', CaseEditPageComponent.NEW_FORM_SAVE],
    ['viewDraft', CaseEditPageComponent.RESUMED_FORM_SAVE]
  ])('sanitises and filters nested user helper controls before cancel-save for %s', (origin, status) => {
    const emit = vi.fn();
    const judicialField = { id: 'Judge', field_type: { type: 'JudicialUser' } };
    const staffField = { id: 'Staff', field_type: { type: 'StaffUser' } };
    const parentField = { id: 'Parent', field_type: { type: 'Complex', complex_fields: [judicialField, staffField] } };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { can_save_draft: true, case_fields: [parentField] }, formValuesChanged: true,
      route: { snapshot: { queryParamMap: { get: () => origin } } },
      editForm: new FormGroup({ data: new FormGroup({ Parent: new FormGroup({
        Judge: new FormGroup({ idamId: new FormControl('judge-id') }),
        Judge_judicialUserControl: new FormControl({ fullName: 'Judge Name' }),
        Staff: new FormGroup({ idamId: new FormControl('staff-id') }),
        Staff_staffUserControl: new FormControl({ fullName: 'Staff Name' })
      }) }) }),
      formValueService: new FormValueService(new FieldTypeSanitiser()),
      dialog: { open: () => ({ afterClosed: () => of('Save') }) },
      caseEdit: { cancelled: { emit }, caseNotifier: { removeCachedCase: vi.fn() } },
      multipageComponentStateService: { reset: vi.fn() }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'isLinkedCasesJourney').mockReturnValue(false);

    component.cancel();

    expect(emit).toHaveBeenCalledExactlyOnceWith({
      status,
      data: { data: { Parent: {
        Judge: { idamId: 'judge-id' }, Staff: { idamId: 'staff-id' }
      } } }
    });
  });

  it('restores original linked-case references and resets linked-case state', () => {
    const links = { id: 'caseLinks', value: [{ value: { CaseReference: 'new' } }, { value: { CaseReference: 'old' } }], formatted_value: [{ value: { CaseReference: 'old' } }] };
    const resetLinkedCaseData = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: { caseDetails: { tabs: [{ fields: [links] }] } },
      linkedCasesService: { initialCaseLinkRefs: ['old'], resetLinkedCaseData }
    }) as CaseEditPageComponent;

    component.resetLinkedCaseJourney();

    expect(links.value).toEqual([{ value: { CaseReference: 'old' } }]);
    expect(resetLinkedCaseData).toHaveBeenCalledOnce();
  });

  it('returns fallback case values and keeps disabled controls out of callback updates', () => {
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { case_fields: [{ id: 'from-trigger' }] },
      caseEdit: { caseDetails: null },
      editForm: new FormGroup({ data: new FormGroup({ field: new FormControl('old') }) })
    }) as CaseEditPageComponent;
    const fields = component['getCaseFields']();
    const disabled = component.editForm.get('data.field');
    disabled?.disable();
    component.updateFormControlsValue(component.editForm, 'field', 'new');

    expect(fields).toEqual([{ id: 'from-trigger' }]);
    expect(component.getCaseId()).toBe('');
    expect(component.getCaseTitle()).toBe('');
    expect(disabled?.value).toBe('old');
    expect(component.getCancelText()).toBe('Cancel');
  });

  it('initializes from route, wires edit data streams and releases them on destroy', () => {
    const page = { id: 'page-1', case_fields: [] as never[], order: 1 };
    const form = new FormGroup({ data: new FormGroup({}) });
    const validationErrors$ = new BehaviorSubject<never[]>([]);
    const caseEditForm$ = new Subject<typeof form>();
    const linkedJourney$ = new Subject<boolean>();
    const triggerSubmit$ = new Subject<boolean>();
    const reset = vi.fn();
    const clearFormValidationErrors = vi.fn();
    const setTriggerSubmitEvent = vi.fn();
    const caseEditDataService = {
      setCaseDetails: vi.fn(), setCaseEventTriggerName: vi.fn(), setCaseTitle: vi.fn(), setCaseEditForm: vi.fn(),
      caseFormValidationErrors$: validationErrors$, caseEditForm$, caseIsLinkedCasesJourneyAtFinalStep$: linkedJourney$,
      caseTriggerSubmitEvent$: triggerSubmit$, setTriggerSubmitEvent, clearFormValidationErrors
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: {
        eventTrigger: { id: 'event', name: 'Update', case_fields: [], can_save_draft: false, show_summary: true },
        form, wizard: { pages: [page] }, caseDetails: null,
        getPage: vi.fn(() => page), hasPrevious: vi.fn(() => false), getNextPage: vi.fn(() => undefined),
        isSubmitting: false, ignoreWarning: false
      },
      route: { params: of({ page: 'page-1' }) },
      caseEditDataService,
      multipageComponentStateService: { setInstigator: vi.fn(), reset },
      pageValidationService: { getInvalidFields: vi.fn(() => []) },
      focusService: { focus: vi.fn() }, callbackErrorsSubject: new Subject(), hasPreviousPage$: new BehaviorSubject(false),
      validationErrors: []
    }) as CaseEditPageComponent;
    const submit = vi.spyOn(component, 'submit').mockImplementation(() => undefined);

    component.ngOnInit();
    expect(component.currentPage).toBe(page);
    expect(component.triggerText).toBe(CaseEditPageComponent.TRIGGER_TEXT_START);
    expect(caseEditDataService.setCaseEventTriggerName).toHaveBeenCalledExactlyOnceWith('Update');
    const replacement = new FormGroup({ data: new FormGroup({ answer: new FormControl('from service') }) });
    caseEditForm$.next(replacement as unknown as typeof form);
    linkedJourney$.next(true);
    triggerSubmit$.next(true);
    expect(component.editForm).toBe(replacement);
    expect(component.isLinkedCasesJourneyAtFinalStep).toBe(true);
    expect(setTriggerSubmitEvent).toHaveBeenCalledExactlyOnceWith(false);
    expect(submit).toHaveBeenCalledOnce();
    component.ngOnDestroy();
    expect(reset).toHaveBeenCalledOnce();
    expect(clearFormValidationErrors).toHaveBeenCalled();
    expect(component.callbackErrorsSubject.observed).toBe(false);
  });

  it('builds a nested field error using the child identifier and label', () => {
    const childControl = new FormControl('');
    childControl.setErrors({ required: true });
    const childField = { id: 'child', label: 'Child', isComplex: () => false, isCollection: () => false };
    const parentField = {
      id: 'parent', label: 'Parent', isComplex: () => true, isCollection: () => false,
      field_type: { complex_fields: [childField] }
    };
    const addFormValidationError = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ parent: new FormGroup({ child: childControl }) }) }),
      validationErrors: [],
      caseFieldService: { isReadOnly: vi.fn(() => false) },
      pageValidationService: { isHidden: vi.fn(() => false) },
      caseEditDataService: { addFormValidationError },
      addressService: { setMandatoryError: vi.fn() },
      getAutocompleteUserControlName: (field: { id: string }) => field.id,
      getInterpolatedFieldLabel: (field: { label: string }) => field.label,
      isAutocompleteUserField: () => false
    }) as CaseEditPageComponent;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(component.generateErrorMessage([parentField] as never)).toBe(true);
    expect(addFormValidationError).toHaveBeenCalledExactlyOnceWith({ id: 'child', message: '%FIELDLABEL% is required', label: 'Child' });
    expect(childControl.dirty).toBe(true);
  });

  it('sets the inline required error for a judicial-user autocomplete field', () => {
    const control = new FormControl('');
    control.setErrors({ required: true });
    const autocompleteComponent = { parent: {}, idPrefix: 'case_judge', errors: {} as { required?: boolean } };
    Object.assign(control, { component: autocompleteComponent });
    const field = { id: 'judge', label: 'Judge', field_type: { type: 'JudicialUser' }, isComplex: () => false, isCollection: () => false };
    const addFormValidationError = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ judge_judicialUserControl: control }) }),
      validationErrors: [], caseFields: [field], eventTrigger: { case_fields: [field] },
      caseFieldService: { isReadOnly: vi.fn(() => false) }, pageValidationService: { isHidden: vi.fn(() => false) },
      caseEditDataService: { addFormValidationError }, addressService: { setMandatoryError: vi.fn() },
      getAutocompleteUserControlName: (caseField: { id: string }) => `${caseField.id}_judicialUserControl`,
      getInterpolatedFieldLabel: () => 'Judge', isAutocompleteUserField: () => true
    }) as CaseEditPageComponent;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.generateErrorMessage([field] as never);

    expect(addFormValidationError).toHaveBeenCalledExactlyOnceWith({ id: 'case_judgejudge', message: '%FIELDLABEL% is required', label: 'Judge' });
    expect(autocompleteComponent.errors).toEqual({ required: true });
  });
});

describe('Case edit page additional coverage contracts', () => {
  it('starts the wizard for an unknown initial route and advances from the active page for a later unknown route', () => {
    const routeParams = new Subject<{ page: string }>();
    const currentPage = { id: 'details', case_fields: [] as never[], order: 1 };
    const first = vi.fn().mockResolvedValue(true);
    const next = vi.fn().mockResolvedValue(true);
    const caseEdit = {
      first, next, hasPrevious: vi.fn(() => false),
      getNextPage: vi.fn(() => undefined),
      getPage: vi.fn((id: string) => id === currentPage.id ? currentPage : undefined),
      eventTrigger: { name: 'Update', can_save_draft: false, case_fields: [] as never[], show_summary: true },
      form: new FormGroup({ data: new FormGroup({ answer: new FormControl('Keep my answer') }) }),
      wizard: { pages: [currentPage] }
    };
    const pageChanges = new Subject<boolean>();
    const publishPageChange = vi.fn();
    pageChanges.subscribe(publishPageChange);
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit, route: { params: routeParams }, caseEditDataService: new CaseEditDataService(),
      multipageComponentStateService: { reset: vi.fn() }, focusService: { focus: vi.fn() },
      pageChangeSubject: pageChanges, hasPreviousPage$: new BehaviorSubject(false)
    }) as CaseEditPageComponent;

    component.ngOnInit();
    routeParams.next({ page: 'removed-first-page' });
    expect(first).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();

    routeParams.next({ page: 'details' });
    expect(component.currentPage).toBe(currentPage);
    routeParams.next({ page: 'removed-later-page' });

    expect(first).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledExactlyOnceWith('details');
    expect(publishPageChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(component.editForm.get('data.answer')?.value).toBe('Keep my answer');
    component.ngOnDestroy();
  });

  it('keeps the previous draft when saving fails and records the replacement only when a later save succeeds', async () => {
    const failedSave = new Subject<{ id: string }>();
    const successfulSave = new Subject<{ id: string }>();
    const saveDraft = vi.fn().mockReturnValueOnce(failedSave).mockReturnValueOnce(successfulSave);
    const previous = vi.fn().mockResolvedValue(true);
    const callbackErrorsSubject = new Subject<unknown>();
    const notifyError = vi.fn();
    callbackErrorsSubject.subscribe(notifyError);
    const caseEdit = {
      saveDraft, previous, ignoreWarning: true, callbackErrorsSubject: new Subject<unknown>(), getNextPage: (): undefined => undefined
    };
    const eventTrigger = { case_id: 'DRAFT12', event_token: 'draft-token', can_save_draft: true, show_summary: true };
    const answer = new FormControl('  Retain this answer  ');
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit, eventTrigger, callbackErrorsSubject,
      currentPage: { id: 'details' }, pageChangeSubject: new Subject<boolean>(),
      editForm: new FormGroup({ data: new FormGroup({ answer }) }),
      formValueService: new FormValueService(new FieldTypeSanitiser()), logger: { error: vi.fn() }
    }) as CaseEditPageComponent;

    await component.previous();
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
      data: { answer: 'Retain this answer' }, event_token: 'draft-token', ignore_warning: false
    });
    expect(eventTrigger.case_id).toBe('DRAFT12');

    const error = new Error('Draft unavailable');
    failedSave.error(error);
    expect(notifyError).toHaveBeenCalledExactlyOnceWith(error);
    expect(eventTrigger.case_id).toBe('DRAFT12');
    expect(answer.value).toBe('  Retain this answer  ');

    await component.previous();
    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(previous.mock.calls).toEqual([['details'], ['details']]);
    successfulSave.next({ id: '13' });
    successfulSave.complete();

    expect(eventTrigger.case_id).toBe('DRAFT13');
    expect(component.caseEdit.error).toBeNull();
  });

  it('omits nested user helper controls from the validation request while retaining declared user fields', () => {
    const judicialField = { id: 'Judge', field_type: { type: 'JudicialUser' } };
    const staffField = { id: 'Staff', field_type: { type: 'StaffUser' } };
    const parentField = {
      id: 'Parent', field_type: { type: 'Complex', complex_fields: [judicialField, staffField] }
    };
    const currentPage = { id: 'details', order: 1, case_fields: [parentField] };
    const formValueService = new FormValueService(new FieldTypeSanitiser());
    vi.spyOn(formValueService, 'sanitiseDynamicLists').mockImplementation(() => undefined);
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      currentPage,
      wizard: { pages: [currentPage] },
      editForm: new FormGroup({ data: new FormGroup({ Parent: new FormGroup({
        Judge: new FormGroup({ idamId: new FormControl('judge-id') }),
        Judge_judicialUserControl: new FormControl({ fullName: 'Judge Name' }),
        Staff: new FormGroup({ idamId: new FormControl('staff-id') }),
        Staff_staffUserControl: new FormControl({ fullName: 'Staff Name' })
      }) }) }),
      eventTrigger: { event_token: 'token-1', case_fields: [parentField] },
      caseEdit: { ignoreWarning: false, validPageList: [], caseDetails: null },
      formValueService,
      validPageListCaseFieldsService: { deleteNonValidatedFields: vi.fn() }
    }) as CaseEditPageComponent;

    const validationRequest = component.buildCaseEventData() as unknown as { data: Record<string, unknown>; event_data: Record<string, unknown> };

    const expectedCaseData = {
      Parent: { Judge: { idamId: 'judge-id' }, Staff: { idamId: 'staff-id' } }
    };
    expect(validationRequest.data).toEqual(expectedCaseData);
    expect(validationRequest.event_data).toEqual(expectedCaseData);
  });

  it('omits nested JudicialUser helper identity from the saved draft', () => {
    const saveDraft = vi.fn().mockReturnValue(of({ id: '13' }));
    const judicialField = { id: 'Judge', field_type: { id: 'JudicialUser', type: 'JudicialUser' } };
    const parentField = {
      id: 'Parent', field_type: { id: 'Complex', type: 'Complex', complex_fields: [judicialField] }
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: { saveDraft, ignoreWarning: false },
      eventTrigger: { event_token: 'draft-token', can_save_draft: true, case_fields: [parentField] },
      editForm: new FormGroup({ data: new FormGroup({ Parent: new FormGroup({
        Judge: new FormGroup({ idamId: new FormControl('judge-id'), personalCode: new FormControl('judge-code') }),
        Judge_judicialUserControl: new FormControl({ fullName: 'Judge Name', email: 'judge@example.test' })
      }) }) }),
      formValueService: new FormValueService(new FieldTypeSanitiser())
    }) as CaseEditPageComponent;

    component['saveDraft']();

    expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
      data: { Parent: { Judge: { idamId: 'judge-id', personalCode: 'judge-code' } } },
      event_token: 'draft-token', ignore_warning: false
    });
  });

  it('serializes draft saves and updates the latest data after the first draft id is returned', async () => {
    const firstSave = new Subject<{ id: string }>();
    const secondSave = new Subject<{ id: string }>();
    const saveDraft = vi.fn().mockReturnValueOnce(firstSave).mockReturnValueOnce(secondSave);
    const answer = new FormControl('First page');
    const form = new FormGroup({ data: new FormGroup({ answer }) });
    const eventTrigger = {
      case_id: undefined as string | undefined, event_token: 'draft-token', can_save_draft: true,
      case_fields: [{ id: 'answer' }] as unknown[], show_summary: true, show_event_notes: false
    };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      caseEdit: { saveDraft, previous: vi.fn().mockResolvedValue(true), ignoreWarning: false, error: null,
        getNextPage: vi.fn(() => undefined) },
      eventTrigger, currentPage: { id: 'details' }, pageChangeSubject: new Subject<boolean>(),
      editForm: form, formValueService: new FormValueService(new FieldTypeSanitiser()),
      logger: { error: vi.fn() }
    }) as CaseEditPageComponent;

    await component.previous();
    answer.setValue('Updated before first save returns');
    await component.previous();

    expect(saveDraft).toHaveBeenCalledOnce();
    firstSave.next({ id: '13' });
    firstSave.complete();

    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(saveDraft.mock.calls[1][0]).toEqual({
      data: { answer: 'Updated before first save returns' }, event_token: 'draft-token', ignore_warning: false
    });
    expect(eventTrigger.case_id).toBe('DRAFT13');
    secondSave.next({ id: '13' });
    secondSave.complete();
    expect(eventTrigger.case_id).toBe('DRAFT13');
  });

  it('initializes the public wizard state and registers itself with the multipage owner', () => {
    const setInstigator = vi.fn();
    const dependencies = Array.from({ length: 16 }, () => ({}));
    dependencies[11] = { setInstigator };
    const component = new CaseEditPageComponent(...dependencies as ConstructorParameters<typeof CaseEditPageComponent>);

    expect(setInstigator).toHaveBeenCalledExactlyOnceWith(component);
    expect(component.triggerTextStart).toBe(CaseEditPageComponent.TRIGGER_TEXT_START);
    expect(component.triggerTextIgnoreWarnings).toBe(CaseEditPageComponent.TRIGGER_TEXT_CONTINUE);
    expect(component.formValuesChanged).toBe(false);
    expect(component.validationErrors).toEqual([]);
    expect(component.hasPreviousPage$.value).toBe(false);
    expect(component.callbackErrorsSubject).toBeInstanceOf(Subject);
  });

  it('restores form data and advances the multipage state after returning successfully', async () => {
    const previousStep = vi.fn();
    const focus = vi.fn();
    const payload = { data: { field: 'current' }, event_data: { field: 'earlier' } };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      clearValidationErrors: vi.fn(), buildCaseEventData: vi.fn(() => payload), updateFormData: vi.fn(),
      previous: vi.fn(() => Promise.resolve(true)), getPageNumber: vi.fn(() => 2), previousStep,
      focusService: { focus }
    }) as CaseEditPageComponent;

    await component.toPreviousPage();

    expect(payload.data).toBe(payload.event_data);
    expect(component.updateFormData).toHaveBeenCalledExactlyOnceWith(payload);
    expect(previousStep).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
  });

  it('adds the generic visible-field error for an invalid field without a specialised validator key', () => {
    const field = { id: 'custom', label: 'Custom field', isComplex: () => false, isCollection: () => false, field_type: { type: 'Text' } };
    const h = createErrorPage(field, { server: true });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(h.page.generateErrorMessage([field] as never)).toBe(true);
    expect(h.page.validationErrors).toEqual([{ id: 'custom', message: 'Select or fill the required Field label field' }]);
    expect(h.control.dirty).toBe(true);
  });

  it('uses component identifiers when required errors come from a nested field', () => {
    const field = { id: 'name', label: 'Name', isComplex: () => false, isCollection: () => false, field_type: { type: 'Text' } };
    const control = new FormControl('');
    control.setErrors({ required: true });
    Object.assign(control, { component: { parent: {}, idPrefix: 'case_name_' } });
    const addFormValidationError = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ name: control }) }), validationErrors: [],
      caseFieldService: { isReadOnly: vi.fn(() => false) }, pageValidationService: { isHidden: vi.fn(() => false) },
      caseEditDataService: { addFormValidationError }, addressService: { setMandatoryError: vi.fn() },
      getAutocompleteUserControlName: (caseField: { id: string }) => caseField.id,
      getInterpolatedFieldLabel: () => 'Name', isAutocompleteUserField: () => false
    }) as CaseEditPageComponent;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.generateErrorMessage([field] as never, undefined, undefined, true);

    expect(addFormValidationError).toHaveBeenCalledExactlyOnceWith({ id: 'case_name_', message: '%FIELDLABEL% is required', label: 'Name' });
  });

  it('preserves the child field id for a required control within a complex collection row', () => {
    const child = { id: 'answer', label: 'Answer', isComplex: () => false, isCollection: () => false, field_type: { type: 'Text' } };
    const rowValue = new FormGroup({ answer: new FormControl('') });
    rowValue.get('answer')?.setErrors({ required: true });
    Object.assign(rowValue, { component: { idPrefix: 'row-answer-' } });
    const row = new FormGroup({ value: rowValue });
    const rows = new FormArray([row]);
    Object.assign(rows, { component: { collItems: [{ prefix: 'row-' }] } });
    const collection = {
      id: 'items', label: 'Items', isComplex: () => false, isCollection: () => true,
      field_type: { type: 'Collection', collection_field_type: { type: 'Complex', complex_fields: [child] } }
    };
    const addFormValidationError = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      editForm: new FormGroup({ data: new FormGroup({ items: rows }) }), validationErrors: [],
      caseFieldService: { isReadOnly: vi.fn(() => false) }, pageValidationService: { isHidden: vi.fn(() => false) },
      caseEditDataService: { addFormValidationError }, addressService: { setMandatoryError: vi.fn() },
      getAutocompleteUserControlName: (field: { id: string }) => field.id, getInterpolatedFieldLabel: () => 'Answer',
      isAutocompleteUserField: () => false
    }) as CaseEditPageComponent;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(component.generateErrorMessage([collection] as never)).toBe(true);
    expect(addFormValidationError).toHaveBeenCalledExactlyOnceWith({ id: 'answer', message: '%FIELDLABEL% is required', label: 'Answer' });
  });

  it('uses the linked-case state to normalise manage-flags journeys only when the page has advanced', () => {
    const journey = { journeyPageNumber: 3 };
    const state = { fieldStateToNavigate: 0, lastPageFieldState: 0 };
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { id: 'c100ManageFlags', case_fields: [] }, caseFlagStateService: state,
      multipageComponentStateService: { getJourneyCollection: () => [journey] },
      linkedCasesService: { isLinkedCasesEventTrigger: false, casesToUnlink: [], caseFieldValue: [] },
      editForm: new FormGroup({ data: new FormGroup({}) }), caseEdit: { isSubmitting: true },
      currentPage: { id: 'flags', case_fields: [] }, validationErrors: [],
      caseEditDataService: { clearFormValidationErrors: vi.fn() }, focusService: { focus: vi.fn() }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'checkForStagesCompleted').mockImplementation(() => undefined);
    vi.spyOn(component, 'currentPageIsNotValid').mockReturnValue(false);

    component.submit();

    expect(state).toEqual({ fieldStateToNavigate: 3, lastPageFieldState: 3 });
    journey.journeyPageNumber = 2;
    state.fieldStateToNavigate = 2;
    component.submit();
    expect(state.fieldStateToNavigate).toBe(2);
  });

  it('updates object-valued trigger fields while preserving nested values omitted by the callback', () => {
    const field = { id: 'party', value: { address: { value: 'saved' }, role: 'Applicant' } };
    const component = Object.create(CaseEditPageComponent.prototype) as CaseEditPageComponent;

    component.updateEventTriggerCaseFields('party', { data: { party: { address: { value: null }, role: 'Respondent' } } } as never,
      { case_fields: [field] } as never);

    expect(field.value).toEqual({ address: { value: 'saved' }, role: 'Respondent' });
  });

  it('removes only autocomplete controls from the current page form', () => {
    const form = new FormGroup({ data: new FormGroup({
      judge_judicialUserControl: new FormControl('judge'), staff_staffUserControl: new FormControl('staff'), keep: new FormControl('value')
    }) });
    const component = Object.create(CaseEditPageComponent.prototype) as CaseEditPageComponent;

    component['removeAllAutocompleteUserFormControls']({ case_fields: [
      { id: 'judge', field_type: { type: 'JudicialUser' } },
      { id: 'staff', field_type: { type: 'StaffUser' } },
      { id: 'keep', field_type: { type: 'Text' } }
    ] } as never, form);

    expect(form.get('data.judge_judicialUserControl')).toBeNull();
    expect(form.get('data.staff_staffUserControl')).toBeNull();
    expect(form.get('data.keep')?.value).toBe('value');
  });

  it('emits plain cancellation for events that do not support draft saving', () => {
    const emit = vi.fn();
    const reset = vi.fn();
    const removeCachedCase = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      eventTrigger: { can_save_draft: false }, caseEdit: { cancelled: { emit }, caseNotifier: { removeCachedCase } },
      multipageComponentStateService: { reset }, validationErrors: [], caseEditDataService: { clearFormValidationErrors: vi.fn() }
    }) as CaseEditPageComponent;
    vi.spyOn(component, 'isLinkedCasesJourney').mockReturnValue(false);

    component.cancel();

    expect(emit).toHaveBeenCalledOnce();
    expect(emit).toHaveBeenCalledWith();
    expect(removeCachedCase).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});
