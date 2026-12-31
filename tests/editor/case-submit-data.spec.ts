import { describe, expect, it, vi } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { Observable, of, Subject } from 'rxjs';
import { CaseEditSubmitComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-submit/case-edit-submit.component';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import type { Confirmation } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/confirmation.model';
import type { CaseEditonEventCanBeCompleted } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-edit/case-edit.model';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { CaseField } from '../../projects/core-lib/case/notifier/lib/shared/domain/definition/case-field.model';
import { FieldTypeSanitiser, FormValueService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

describe('Case editor submission data contract', () => {
  it('accepts existing host-owned form groups on editor and submit components', () => {
    const hostForm = new FormGroup({ custom: new FormControl('value') });
    const editor = {} as CaseEditComponent;
    const submit = {} as CaseEditSubmitComponent;
    editor.form = hostForm;
    submit.editForm = hostForm;
    expect(editor.form).toBe(hostForm);
    expect(submit.editForm).toBe(hostForm);
  });
  it('clears empty complex values but retains collections and populated objects', () => {
    const editor = Object.create(CaseEditComponent.prototype);
    const data = { empty: { child: null as null }, list: [] as unknown[], populated: { child: 'value' }, zero: { child: 0 } };
    expect(editor.replaceEmptyComplexFieldValues(data)).toEqual({ empty: null, list: [], populated: { child: 'value' }, zero: { child: 0 } });
  });

  it('preserves a retained hidden scalar and restores nested values from the parent original data', () => {
    const form = new FormGroup({
      hidden: new FormControl('edited hidden value'),
      nested: new FormGroup({ child: new FormControl('edited nested value') }),
      visible: new FormControl('edited visible value'),
      notRetained: new FormControl('edited non-retained value')
    });
    const editor = Object.create(CaseEditComponent.prototype) as CaseEditComponent;
    const fields = [
      { id: 'hidden', hidden: true, retain_hidden_value: true, formatted_value: 'original value', field_type: { type: 'Text' } },
      {
        id: 'nested', hidden: true, retain_hidden_value: true, value: { child: 'original nested value' },
        formatted_value: { child: 'original nested value' },
        field_type: { type: 'Complex', complex_fields: [
          { id: 'child', retain_hidden_value: true, field_type: { type: 'Text' } }
        ] }
      },
      { id: 'visible', hidden: false, retain_hidden_value: true, formatted_value: 'original visible value', field_type: { type: 'Text' } },
      { id: 'notRetained', hidden: true, retain_hidden_value: false, formatted_value: 'original non-retained value', field_type: { type: 'Text' } }
    ];

    const result = (editor as unknown as {
      replaceHiddenFormValuesWithOriginalCaseData(group: FormGroup, caseFields: unknown[]): object;
    }).replaceHiddenFormValuesWithOriginalCaseData(form, fields);

    expect(result).toEqual({
      hidden: 'edited hidden value',
      nested: { child: 'original nested value' },
      visible: 'edited visible value',
      notRetained: 'edited non-retained value'
    });
  });

  it('runs the existing case-data sanitizers in order and includes the event token and warning choice', () => {
    const form = new FormGroup({
      data: new FormGroup({ emptyComplex: new FormControl({ child: null as null }), answer: new FormControl('yes') }),
      event: new FormGroup({ id: new FormControl('update') })
    });
    const data = { emptyComplex: { child: null as null }, answer: 'yes' };
    const formValueService = {
      sanitiseDynamicLists: vi.fn(), sanitise: vi.fn(() => data), clearNonCaseFields: vi.fn(),
      removeNullLabels: vi.fn(), removeEmptyDocuments: vi.fn(), removeEmptyCollectionsWithMinValidation: vi.fn(),
      repopulateFormDataFromCaseFieldValues: vi.fn(), populateLinkedCasesDetailsFromCaseFields: vi.fn(),
      removeCaseFieldsOfType: vi.fn(), removeUnnecessaryFields: vi.fn()
    };
    const validPageListCaseFieldsService = {
      deleteNonValidatedFields: vi.fn(), validPageListCaseFields: vi.fn(() => [])
    };
    const eventTrigger = { case_fields: [] as unknown[], event_token: 'token-1' };
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      formValueService, validPageListCaseFieldsService, validPageList: [],
      isCaseFlagSubmission: false, ignoreWarning: true, confirmation: null
    }) as CaseEditComponent;
    const generateCaseEventData = (editor as unknown as { generateCaseEventData: (input: never) => object }).generateCaseEventData.bind(editor);

    const result = generateCaseEventData({ eventTrigger, form } as never) as {
      data: Record<string, unknown>; event: unknown; event_token: string; ignore_warning: boolean;
    };

    expect(result).toEqual({
      data: { emptyComplex: null, answer: 'yes' }, event: { id: 'update' }, event_token: 'token-1', ignore_warning: true
    });
    expect(formValueService.sanitiseDynamicLists).toHaveBeenCalledExactlyOnceWith([], {
      data: { emptyComplex: { child: null }, answer: 'yes' }
    });
    expect(formValueService.removeCaseFieldsOfType).toHaveBeenCalledExactlyOnceWith(result.data, [], ['FlagLauncher', 'ComponentLauncher']);
    expect(validPageListCaseFieldsService.deleteNonValidatedFields).toHaveBeenCalledExactlyOnceWith([], result.data, [], false, form.controls.data.value);
    expect(formValueService.removeUnnecessaryFields).toHaveBeenCalledOnce();
  });

  it('submits a dynamic-list selection with its full option and available options', () => {
    const field = Object.assign(new CaseField(), {
      id: 'submitCountyCourtSelection',
      label: 'Court',
      field_type: { id: 'DynamicList', type: 'DynamicList' },
      display_context: 'OPTIONAL',
      list_items: [
        { code: '41047:', label: 'Wolverhampton Combined Court Centre - Pipers Row, Wolverhampton - WV1 3LQ' },
        { code: '827534:', label: 'Aberystwyth Justice Centre - Trefechan - SY23 1AS' }
      ]
    }) as CaseField;
    const formValueService = new FormValueService(new FieldTypeSanitiser());
    const form = new FormGroup({
      data: new FormGroup({ submitCountyCourtSelection: new FormControl('41047:') }),
      event: new FormGroup({ id: new FormControl('TEST_TRIGGER') })
    });
    const eventTrigger = { case_fields: [field], event_token: 'token-1' };
    const submit = vi.fn(() => of({ id: 'case-1' }));
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      formValueService,
      validPageListCaseFieldsService: {
        deleteNonValidatedFields: vi.fn(), validPageListCaseFields: vi.fn(() => [field])
      },
      validPageList: [], isCaseFlagSubmission: false, ignoreWarning: false, confirmation: null,
      sessionStorageService: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
      loadingService: { register: vi.fn(() => 'spinner'), unregister: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      postCompleteTaskIfRequired: vi.fn(() => of(true)),
      finishEventCompletionLogic: vi.fn()
    }) as CaseEditComponent;

    editor.submitForm({ eventTrigger: eventTrigger as never, form, caseDetails: null as never, submit });

    expect(submit).toHaveBeenCalledExactlyOnceWith({
      data: {
        submitCountyCourtSelection: {
          value: field.list_items[0],
          list_items: field.list_items
        }
      },
      event: { id: 'TEST_TRIGGER' },
      event_token: 'token-1',
      ignore_warning: false
    });
  });

  it('clears persisted case data after confirmation and leaves flag submission fields available', () => {
    const { editor, form, eventTrigger, data, formValueService, validPageListCaseFieldsService, sessionStorageService,
      caseFlagStateService, caseNotifier, confirm, submit } = createConfirmedSubmission(true);

    editor.onEventCanBeCompleted({ eventTrigger, eventCanBeCompleted: true, caseDetails: null, form, submit });

    expect(submit).toHaveBeenCalledExactlyOnceWith({ data: {}, event: { id: 'update' }, event_token: 'token-2', ignore_warning: false });
    expect(formValueService.sanitise).toHaveBeenCalledExactlyOnceWith(data, true);
    expect(formValueService.repopulateFormDataFromCaseFieldValues).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields);
    expect(formValueService.populateLinkedCasesDetailsFromCaseFields).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields);
    expect(formValueService.removeCaseFieldsOfType).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields, ['FlagLauncher', 'ComponentLauncher']);
    expect(validPageListCaseFieldsService.deleteNonValidatedFields).toHaveBeenCalledExactlyOnceWith([], data, eventTrigger.case_fields, false, form.controls.data.value);
    expect(validPageListCaseFieldsService.validPageListCaseFields).toHaveBeenCalledExactlyOnceWith([], eventTrigger.case_fields, form.controls.data.value);
    expect(formValueService.removeUnnecessaryFields).not.toHaveBeenCalled();
    expect(caseFlagStateService.resetInitialCaseFlags).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0][0].getHeader()).toBe('Saved');
    expect(caseNotifier.removeCachedCase).toHaveBeenCalledOnce();
    expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
    expect(editor.isSubmitting).toBe(false);
  });

  const ordinarySubmissionPaths = [
    ['sanitises a successful ordinary submission and clears its cached case and task context', 'submitForm'],
    ['sanitises an accepted ordinary event and clears its cached case and task context', 'onEventCanBeCompleted']
  ] as const;

  for (const [title, submitVia] of ordinarySubmissionPaths) {
    it(title, () => {
      const { editor, form, eventTrigger, data, formValueService, validPageListCaseFieldsService, sessionStorageService,
        caseFlagStateService, caseNotifier, confirm, submit } = createConfirmedSubmission(false);
      const submission: CaseEditonEventCanBeCompleted = { eventTrigger, caseDetails: null, form, submit, eventCanBeCompleted: true };

      editor[submitVia](submission);

      expect(submit).toHaveBeenCalledExactlyOnceWith({ data: {}, event: { id: 'update' }, event_token: 'token-2', ignore_warning: false });
      expect(formValueService.sanitise).toHaveBeenCalledExactlyOnceWith(data, false);
      expect(formValueService.repopulateFormDataFromCaseFieldValues).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields);
      expect(formValueService.populateLinkedCasesDetailsFromCaseFields).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields);
      expect(formValueService.removeCaseFieldsOfType).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields, ['FlagLauncher', 'ComponentLauncher']);
      expect(validPageListCaseFieldsService.deleteNonValidatedFields).toHaveBeenCalledExactlyOnceWith([], data, eventTrigger.case_fields, false, form.controls.data.value);
      expect(validPageListCaseFieldsService.validPageListCaseFields).toHaveBeenCalledExactlyOnceWith([], eventTrigger.case_fields, form.controls.data.value);
      expect(formValueService.removeUnnecessaryFields).toHaveBeenCalledExactlyOnceWith(data, eventTrigger.case_fields, true, true);
      expect(caseFlagStateService.resetInitialCaseFlags).not.toHaveBeenCalled();
      expect(confirm).toHaveBeenCalledOnce();
      expect(confirm.mock.calls[0][0].getHeader()).toBe('Saved');
      expect(caseNotifier.removeCachedCase).toHaveBeenCalledOnce();
      expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
      expect(sessionStorageService.removeItem).toHaveBeenCalledWith(CaseEditComponent.TASK_EVENT_COMPLETION_INFO);
      expect(editor.isSubmitting).toBe(false);
    });
  }

  it('selects callback or draft status according to callback outcome', () => {
    const editor = Object.create(CaseEditComponent.prototype);
    expect(editor.getStatus({ callback_response_status: 'FAILED', delete_draft_response_status: 'DELETED' })).toBe('FAILED');
    expect(editor.getStatus({ callback_response_status: 'CALLBACK_COMPLETED', delete_draft_response_status: 'DELETED' })).toBe('DELETED');
  });

  it('emits a successful event response when the after-submit callback is absent', () => {
    const submitted = vi.fn();
    const confirm = vi.fn();
    const removeCachedCase = vi.fn();
    const removeItem = vi.fn();
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      submitted: { emit: submitted },
      confirm,
      caseNotifier: { removeCachedCase },
      sessionStorageService: { removeItem }
    }) as CaseEditComponent;
    const finishEventCompletionLogic = (editor as unknown as {
      finishEventCompletionLogic(response: object): void;
    }).finishEventCompletionLogic.bind(editor);
    const response = {
      id: 'case-1', jurisdiction: 'J', case_type: 'T', callback_response_status: 'CALLBACK_HASNOT_COMPLETED'
    };

    finishEventCompletionLogic(response);

    expect(confirm).not.toHaveBeenCalled();
    expect(submitted).toHaveBeenCalledExactlyOnceWith({
      caseId: 'case-1', jurisdiction: 'J', caseType: 'T', status: 'CALLBACK_HASNOT_COMPLETED'
    });
    expect(removeCachedCase).toHaveBeenCalledOnce();
    expect(removeItem).toHaveBeenCalledExactlyOnceWith('eventUrl');
  });

  it('clears the case flag snapshot after a successful event response', () => {
    const caseFlagStateService = new CaseFlagStateService();
    caseFlagStateService.initialCaseFlags = { data: { partyFlags: { details: [{ id: 'persisted-1' }] } } };
    const finishEventCompletionLogic = vi.fn();
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      isCaseFlagSubmission: true,
      caseFlagStateService,
      loadingService: { register: () => 'spinner', unregister: vi.fn() },
      sessionStorageService: { setItem: vi.fn(), removeItem: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      postCompleteTaskIfRequired: () => of(true),
      finishEventCompletionLogic
    }) as CaseEditComponent;
    const submit = (editor as unknown as {
      caseSubmit(args: { form: FormGroup; caseEventData: object; submit: () => Observable<object> }): void
    }).caseSubmit.bind(editor);

    submit({ form: new FormGroup({}), caseEventData: {}, submit: () => of({ id: 'case-1' }) });

    expect(caseFlagStateService.initialCaseFlags).toBeUndefined();
    expect(finishEventCompletionLogic).toHaveBeenCalledOnce();
  });

  it('keeps persisted case flags available when a failed submission is retried', () => {
    const persistedDetails = [{ id: 'persisted-1', value: { name: 'Existing concern', status: 'Active' } }];
    const flagsField = new CaseField();
    flagsField.id = 'partyFlags';
    flagsField.field_type = { id: 'Flags', type: 'Complex' } as CaseField['field_type'];
    flagsField.value = { details: structuredClone(persistedDetails) };
    flagsField.formatted_value = { details: structuredClone(persistedDetails) };
    const eventTrigger = {
      id: 'createFlag',
      case_fields: [flagsField, { id: 'caseFlags', field_type: { type: 'FlagLauncher' } } as CaseField]
    };
    const form = new FormGroup({
      data: new FormGroup({ partyFlags: new FormControl({ details: structuredClone(persistedDetails) }) }),
      event: new FormGroup({ id: new FormControl('createFlag') })
    });
    const snapshot = { data: { partyFlags: { details: structuredClone(persistedDetails) } } };
    const caseFlagStateService = new CaseFlagStateService();
    caseFlagStateService.initialCaseFlags = snapshot;
    const firstSubmission = new Subject<object>();
    const retrySubmission = new Subject<object>();
    const submit = vi.fn()
      .mockReturnValueOnce(firstSubmission)
      .mockReturnValueOnce(retrySubmission);
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      eventTrigger,
      form,
      caseDetails: { case_id: 'case-1' },
      submit,
      isCaseFlagSubmission: true,
      caseFlagStateService,
      sessionStorageService: { getItem: (): string | null => null, setItem: vi.fn(), removeItem: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      loadingService: { register: () => 'spinner', unregister: vi.fn() },
      callbackErrorsSubject: { next: vi.fn() },
      generateCaseEventData: () => ({})
    }) as CaseEditComponent;
    const component = Object.assign(Object.create(CaseEditSubmitComponent.prototype), {
      caseEdit: editor,
      caseFlagStateService,
      linkedCasesService: { resetLinkedCaseData: vi.fn() },
      eventTrigger,
      editForm: form,
      summary: { valid: true },
      description: { valid: true }
    }) as CaseEditSubmitComponent;

    component.submit();
    expect(submit).toHaveBeenCalledOnce();
    expect(caseFlagStateService.initialCaseFlags).toBe(snapshot);

    firstSubmission.error(new Error('Synthetic event callback failure'));
    expect(caseFlagStateService.initialCaseFlags).toBe(snapshot);

    expect(() => component.submit()).not.toThrow();
    expect(submit).toHaveBeenCalledTimes(2);

    expect(caseFlagStateService.initialCaseFlags).toBe(snapshot);
    expect(flagsField.value.details).toEqual(persistedDetails);
    retrySubmission.complete();
  });

  it('clears a previous event snapshot when a new case flag journey starts', () => {
    const caseFlagStateService = new CaseFlagStateService();
    const previousForm = new FormGroup({ previousControl: new FormControl('previous') });
    caseFlagStateService.formGroup = previousForm;
    caseFlagStateService.initialCaseFlags = { data: { previousCaseFlags: { details: [{ id: 'previous-event' }] } } };
    caseFlagStateService.fieldStateToNavigate = 5;
    caseFlagStateService.pageLocation = '/previous-event';

    caseFlagStateService.resetCache('/new-event');

    expect(caseFlagStateService.initialCaseFlags).toBeUndefined();
    expect(caseFlagStateService.formGroup).not.toBe(previousForm);
    expect(caseFlagStateService.formGroup.contains('previousControl')).toBe(false);
    expect(caseFlagStateService.fieldStateToNavigate).toBeUndefined();
    expect(caseFlagStateService.pageLocation).toBe('/new-event');
  });

  it('reports a failed review-page navigation with the original error', async () => {
    const failure = new Error('Synthetic review navigation failure');
    const navigation = Promise.reject(failure);
    navigation.catch(() => {});
    const handler = { handleError: vi.fn() };
    const editor = { navigateToPage: vi.fn().mockReturnValue(navigation) };
    const component = Object.assign(Object.create(CaseEditSubmitComponent.prototype), { caseEdit: editor, errorHandler: handler });
    component.navigateToPage('review');
    await Promise.resolve();
    expect(editor.navigateToPage).toHaveBeenCalledExactlyOnceWith('review');
    expect(handler.handleError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it('reports failed confirmation navigation without resubmitting an accepted event', async () => {
    const failure = new Error('Synthetic confirmation navigation failure');
    const navigation = Promise.reject(failure);
    navigation.catch(() => {});
    const response = { id: 'case', after_submit_callback_response: { confirmation_header: 'Submitted' } };
    const submit = vi.fn().mockReturnValue(of(response));
    const handler = { handleError: vi.fn() };
    const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
      errorHandler: handler,
      caseNotifier: { removeCachedCase: vi.fn() },
      sessionStorageService: { getItem: (): string | null => null, setItem: vi.fn(), removeItem: vi.fn() },
      loadingService: { register: () => 'token', unregister: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      router: { navigate: vi.fn().mockReturnValue(navigation) },
      route: {},
      submitted: { emit: vi.fn() },
      generateCaseEventData: () => ({})
    });
    editor.onEventCanBeCompleted({ eventCanBeCompleted: true, form: {}, submit });
    await Promise.resolve();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(editor.router.navigate).toHaveBeenCalledTimes(1);
    expect(editor.submitted.emit).not.toHaveBeenCalled();
    expect(editor.caseNotifier.removeCachedCase).toHaveBeenCalledTimes(1);
    expect(handler.handleError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it('emits the submitted event when an accepted callback response has no confirmation data', () => {
    const response = {
      id: 'case-1',
      jurisdiction: 'CIVIL',
      case_type: 'TEST',
      callback_response_status: 'CALLBACK_HASNOT_COMPLETED'
    };
    const submit = vi.fn().mockReturnValue(of(response));
    const submitted = { emit: vi.fn() };
    const component = Object.assign(Object.create(CaseEditComponent.prototype), {
      caseNotifier: { removeCachedCase: vi.fn() },
      sessionStorageService: { getItem: (): string | null => null, setItem: vi.fn(), removeItem: vi.fn() },
      loadingService: { register: () => 'token', unregister: vi.fn() },
      abstractConfig: { logMessage: vi.fn() },
      submitted,
      confirm: vi.fn(),
      generateCaseEventData: () => ({})
    }) as CaseEditComponent;

    component.onEventCanBeCompleted({
      eventTrigger: {} as CaseEditComponent['eventTrigger'],
      eventCanBeCompleted: true,
      caseDetails: {} as CaseEditComponent['caseDetails'],
      form: new FormGroup({}),
      submit
    });

    expect(submit).toHaveBeenCalledOnce();
    expect(component.confirm).not.toHaveBeenCalled();
    expect(submitted.emit).toHaveBeenCalledExactlyOnceWith({
      caseId: 'case-1', jurisdiction: 'CIVIL', caseType: 'TEST', status: 'CALLBACK_HASNOT_COMPLETED'
    });
  });

});

function createConfirmedSubmission(isCaseFlagSubmission: boolean) {
  const form = new FormGroup({
    data: new FormGroup({ answer: new FormControl('yes') }),
    event: new FormGroup({ id: new FormControl('update') })
  });
  const data = form.controls.data.getRawValue();
  const answerField = Object.assign(new CaseField(), { id: 'answer' });
  const eventTrigger = {
    case_fields: [answerField], event_token: 'token-2'
  } as CaseEditComponent['eventTrigger'];
  const formValueService = {
    sanitiseDynamicLists: vi.fn(), sanitise: vi.fn(() => data), clearNonCaseFields: vi.fn(),
    removeNullLabels: vi.fn(), removeEmptyDocuments: vi.fn(), removeEmptyCollectionsWithMinValidation: vi.fn(),
    repopulateFormDataFromCaseFieldValues: vi.fn(), populateLinkedCasesDetailsFromCaseFields: vi.fn(),
    removeCaseFieldsOfType: vi.fn(), removeUnnecessaryFields: vi.fn()
  };
  const validPageListCaseFieldsService = {
    deleteNonValidatedFields: vi.fn(), validPageListCaseFields: vi.fn(() => eventTrigger.case_fields)
  };
  const sessionStorageService = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };
  const caseFlagStateService = { resetInitialCaseFlags: vi.fn() };
  const caseNotifier = { removeCachedCase: vi.fn() };
  const confirm = vi.fn<(confirmation: Confirmation) => Promise<boolean>>().mockResolvedValue(true);
  const submit = vi.fn(() => of({
    id: 'case-1', callback_response_status: 'CALLBACK_HASNOT_COMPLETED',
    after_submit_callback_response: { confirmation_header: 'Saved', confirmation_body: 'Case saved' }
  }));
  const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
    formValueService, validPageListCaseFieldsService, validPageList: [], isCaseFlagSubmission, ignoreWarning: false,
    confirmation: { title: 'Confirm' }, isSubmitting: true, sessionStorageService, caseFlagStateService, caseNotifier, confirm,
    loadingService: { register: vi.fn(() => 'spinner'), unregister: vi.fn() }, abstractConfig: { logMessage: vi.fn() }
  }) as CaseEditComponent;

  return { editor, form, eventTrigger, data, formValueService, validPageListCaseFieldsService, sessionStorageService,
    caseFlagStateService, caseNotifier, confirm, submit };
}
