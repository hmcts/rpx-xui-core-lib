import { FormControl, FormGroup, Validators } from '@angular/forms';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseEditComponent, CaseEditPageComponent, CaseFieldService, PageValidationService, Wizard } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseEventData, CaseEventTrigger, CaseField, FieldType, FieldsUtils, ShowCondition, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldTypeSanitiser, FormValueService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { LoadingService } from '@hmcts/rpx-xui-core-lib/ui/loading-state';
import { ValidPageListCaseFieldsService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/valid-page-list-caseFields.service';

export const registered = true;

afterEach(() => vi.restoreAllMocks());

function setup(canSaveDraft = false) {
  const field = (id: string) => Object.assign(new CaseField(), {
    id, label: id, value: id === 'answer' ? 'Entered answer' : 'Keep this note', display_context: 'OPTIONAL',
    field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
  });
  const answer = new FormControl('Entered answer', Validators.required);
  const safe = new FormControl('Keep this note');
  const editForm = new FormGroup({
    data: new FormGroup({ answer, safe }),
    event: new FormGroup({ id: new FormControl('edit') })
  });
  const currentPage = Object.assign(new WizardPage(), {
    id: 'details', order: 1, case_fields: [field('answer'), field('safe')], parsedShowCondition: ShowCondition.getInstance(undefined)
  });
  const eventTrigger = Object.assign(new CaseEventTrigger(), {
    id: 'edit', event_token: 'synthetic-event-token', can_save_draft: canSaveDraft,
    show_summary: true, case_fields: currentPage.case_fields
  });
  const callbacks: Subject<{ data: Record<string, string> }>[] = [];
  const teardown = vi.fn();
  const validate = vi.fn<(data: CaseEventData, pageId: string) => Observable<{ data: Record<string, string> }>>(() => {
    const callback = new Subject<{ data: Record<string, string> }>();
    callbacks.push(callback);
    return new Observable<{ data: Record<string, string> }>(subscriber => {
      const subscription = callback.subscribe(subscriber);
      return () => { subscription.unsubscribe(); teardown(); };
    });
  });
  const next = vi.fn().mockResolvedValue(true);
  const saveDraft = vi.fn(() => new Subject<{ id: string }>());
  const editor = Object.assign(Object.create(CaseEditComponent.prototype), {
    eventTrigger, validPageList: [], ignoreWarning: false, isSubmitting: false, error: null,
    callbackErrorsSubject: new Subject(), validate, next, saveDraft, getNextPage: (): WizardPage | undefined => undefined
  }) as CaseEditComponent;
  const loading = new LoadingService();
  const loadingStates: boolean[] = [];
  const loadingSubscription = loading.isLoading.subscribe(value => loadingStates.push(value));
  const logger = { error: vi.fn() };
  // The editor owns transport/navigation; keep the page's validation, serialization, patching and loading real.
  const page = Object.assign(Object.create(CaseEditPageComponent.prototype), {
    caseEdit: editor, editForm, currentPage, eventTrigger, wizard: new Wizard([currentPage]),
    pageChangeSubject: new Subject<boolean>(), callbackErrorsSubject: new Subject(),
    hasPreviousPage$: new BehaviorSubject(false), validationErrors: [], failingCaseFields: [],
    formValueService: new FormValueService(new FieldTypeSanitiser()),
    pageValidationService: new PageValidationService(new CaseFieldService()),
    validPageListCaseFieldsService: new ValidPageListCaseFieldsService(new FieldsUtils()),
    fieldsUtils: new FieldsUtils(), loadingService: loading, logger,
    caseEditDataService: { clearFormValidationErrors: vi.fn() },
    multipageComponentStateService: { getJourneyCollection: (): [] => [], reset: vi.fn() },
    linkedCasesService: { isLinkedCasesEventTrigger: false, casesToUnlink: [], linkedCases: [] },
    caseFlagStateService: {}, addressService: { setMandatoryError: vi.fn() }, focusService: { focus: vi.fn() }
  }) as CaseEditPageComponent;
  return { page, editor, editForm, answer, safe, callbacks, validate, next, saveDraft, loading, loadingStates,
    loadingSubscription, teardown, logger, currentPage };
}

const pendingPages: ReturnType<typeof setup>[] = [];
function host(canSaveDraft = false) {
  const state = setup(canSaveDraft);
  pendingPages.push(state);
  return state;
}
afterEach(() => {
  for (const state of pendingPages.splice(0)) {
    state.page.ngOnDestroy();
    state.loadingSubscription.unsubscribe();
  }
});

describe('Case edit page submission lifecycle', () => {
  it('keeps entered controls and sends one exact validation request while repeated Next is pending', () => {
    const { page, editor, editForm, answer, safe, validate, callbacks, next, saveDraft, loadingStates } = host();
    page.submit();
    page.submit();
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledWith({
      data: { answer: 'Entered answer', safe: 'Keep this note' }, event: { id: 'edit' },
      event_data: { answer: 'Entered answer', safe: 'Keep this note' },
      event_token: 'synthetic-event-token', ignore_warning: false
    }, 'details');
    expect(editor.isSubmitting).toBe(true);
    expect(callbacks[0].observed).toBe(true);
    expect(loadingStates).toEqual([false, true]);
    expect(next).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
    expect(editForm.controls.data.controls.answer).toBe(answer);
    expect(editForm.controls.data.controls.safe).toBe(safe);
    expect(answer.value).toBe('Entered answer');
    expect(safe.value).toBe('Keep this note');
  });

  it('patches successful callback values and navigates once while retaining the owning controls', () => {
    const { page, editor, editForm, answer, safe, callbacks, next, saveDraft, loadingStates, teardown } = host(true);
    page.submit();
    callbacks[0].next({ data: { answer: 'Validated answer' } });
    callbacks[0].complete();
    expect(answer.value).toBe('Validated answer');
    expect(editForm.controls.data.controls.answer).toBe(answer);
    expect(editForm.controls.data.controls.safe).toBe(safe);
    expect(answer.hasValidator(Validators.required)).toBe(true);
    expect(safe.value).toBe('Keep this note');
    expect(page.eventTrigger.case_fields[0].value).toBe('Validated answer');
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(saveDraft).toHaveBeenCalledWith({ data: { answer: 'Validated answer', safe: 'Keep this note' },
      event: { id: 'edit' }, event_token: 'synthetic-event-token', ignore_warning: false });
    expect(next).toHaveBeenCalledExactlyOnceWith('details');
    expect(editor.isSubmitting).toBe(false);
    expect(loadingStates).toEqual([false, true, false]);
    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it('reports a callback failure without losing entered data and permits one successful manual retry', () => {
    const { page, editor, answer, safe, callbacks, validate, next, saveDraft, loadingStates, logger } = host();
    const error = { status: 400, callbackErrors: ['Synthetic validation failure'] };
    const editorErrors: unknown[] = [];
    const pageErrors: unknown[] = [];
    editor.callbackErrorsSubject.subscribe(value => editorErrors.push(value));
    page.callbackErrorsSubject.subscribe(value => pageErrors.push(value));
    page.submit();
    callbacks[0].error(error);
    expect(editor.error).toBe(error);
    expect(editorErrors).toEqual([error]);
    expect(pageErrors).toEqual([error]);
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('Case edit page handled an error.', { error });
    expect(next).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
    expect(answer.value).toBe('Entered answer');
    expect(safe.value).toBe('Keep this note');
    expect(editor.isSubmitting).toBe(false);
    expect(loadingStates).toEqual([false, true, false]);
    answer.setValue('Corrected answer');
    page.submit();
    expect(validate).toHaveBeenCalledTimes(2);
    expect(validate.mock.calls[1][0].data).toEqual({ answer: 'Corrected answer', safe: 'Keep this note' });
    callbacks[1].next({ data: { answer: 'Accepted correction' } });
    callbacks[1].complete();
    expect(next).toHaveBeenCalledExactlyOnceWith('details');
    expect(answer.value).toBe('Accepted correction');
    expect(safe.value).toBe('Keep this note');
    expect(editor.error).toBeNull();
    expect(editor.isSubmitting).toBe(false);
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it('cancels pending validation on destroy without late patches or navigation and retains independent loading', () => {
    const { page, editor, answer, safe, callbacks, next, saveDraft, loading, loadingStates, teardown } = host(true);
    const independentToken = loading.register();
    page.submit();
    expect(callbacks[0].observed).toBe(true);
    page.ngOnDestroy();
    expect(page.validateSub.closed).toBe(true);
    expect(callbacks[0].observed).toBe(false);
    expect(teardown).toHaveBeenCalledTimes(1);
    expect(editor.isSubmitting).toBe(false);
    expect(loadingStates).toEqual([false, true]);
    callbacks[0].next({ data: { answer: 'Late stale answer' } });
    callbacks[0].complete();
    expect(answer.value).toBe('Entered answer');
    expect(safe.value).toBe('Keep this note');
    expect(page.eventTrigger.case_fields[0].value).toBe('Entered answer');
    expect(next).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
    loading.unregister(independentToken);
    expect(loadingStates).toEqual([false, true, false]);
  });
});
