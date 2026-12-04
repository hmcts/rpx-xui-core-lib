import type { ChangeDetectorRef } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { MatDialog } from '@angular/material/dialog';
import type { ActivatedRoute } from '@angular/router';
import { CaseFieldService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseEventTrigger, CaseField, CaseFlagDisplayContextParameter, CaseView, FieldsUtils, LoadingService, ShowCondition, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagStateService, FieldTypeSanitiser, FormValueService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseEditPageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-page/case-edit-page.component';
import type { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { Wizard } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/wizard.model';
import { PageValidationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/page-validation.service';
import { ValidPageListCaseFieldsService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/valid-page-list-caseFields.service';
import { FormErrorService } from '../../projects/core-lib/case/editor-source/lib/shared/services/form/form-error.service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { AddressesService } from '../../projects/core-lib/case/editor-source/lib/shared/services/addresses/addresses.service';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';
import type { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import type { FocusService } from '../../projects/core-lib/case/editor-source/lib/shared/services/window/focus.service';

export const registered = true;

function caseField(id: string, type: CaseField['field_type']['type'] = 'Text'): CaseField {
  const field = new CaseField();
  field.id = id;
  field.label = 'Answer';
  field.field_type = { id: type, type } as CaseField['field_type'];
  field.display_context = 'MANDATORY';
  return field;
}

function mountPage(data: FormGroup, fields: CaseField[], caseDetails?: CaseView) {
  const event = { id: 'update', summary: '', description: '' };
  const form = new FormGroup({ data, event: new FormGroup({
    id: new FormControl(event.id), summary: new FormControl(event.summary), description: new FormControl(event.description)
  }) });
  const eventTrigger = Object.assign(new CaseEventTrigger(), {
    id: event.id, name: 'Update', event_token: 'update-token', case_fields: fields, show_summary: true
  });
  const page = Object.assign(new WizardPage(), {
    id: 'details', order: 1, case_fields: fields, parsedShowCondition: new ShowCondition('')
  });
  const caseEdit = {
    eventTrigger, form, wizard: new Wizard([page]), caseDetails,
    isSubmitting: false, ignoreWarning: false, error: null as unknown, validPageList: [] as WizardPage[],
    getPage: () => page, hasPrevious: () => false, getNextPage: (): undefined => undefined,
    validate: vi.fn(), next: vi.fn().mockResolvedValue(true), callbackErrorsSubject: new Subject<unknown>(),
    cancelled: { emit: vi.fn() }, caseNotifier: { removeCachedCase: vi.fn() }
  };
  const route = { params: of({ page: page.id }) };
  const dataService = new CaseEditDataService();
  const fieldService = new CaseFieldService();
  const loading = new LoadingService();
  const journey = new MultipageComponentStateService();
  const links = {
    isLinkedCasesEventTrigger: false, casesToUnlink: [] as string[],
    initialCaseLinkRefs: [] as string[], resetLinkedCaseData: vi.fn()
  };
  const focus = vi.fn();
  const component = new CaseEditPageComponent(
    caseEdit as unknown as CaseEditComponent, route as unknown as ActivatedRoute,
    new FormValueService(new FieldTypeSanitiser()), new FormErrorService(), {} as ChangeDetectorRef,
    new PageValidationService(fieldService), {} as MatDialog, fieldService, dataService, loading,
    new ValidPageListCaseFieldsService(new FieldsUtils()), journey, { setMandatoryError: vi.fn() } as unknown as AddressesService,
    links as unknown as LinkedCasesService, new CaseFlagStateService(), { focus } as unknown as FocusService
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(component['logger'], 'error').mockImplementation(() => undefined);
  component.ngOnInit();
  focus.mockClear();
  return { component, caseEdit, event, loading, journey, links, focus };
}

afterEach(() => vi.restoreAllMocks());

describe('Case edit page submission and recovery contract', () => {
  it('shows the required field and interpolated label after checking conditional field state', () => {
    const answer = new FormControl({ value: '', disabled: true }, Validators.required);
    const party = new FormControl({ value: 'Bryn', disabled: true });
    const field = caseField('answer');
    field.label = 'Answer for ${party}';
    const caseDetails = Object.assign(new CaseView(), { metadataFields: [caseField('party')], tabs: [{ fields: [field] }] });
    const { component, caseEdit, focus } = mountPage(new FormGroup({ answer, party }), [field], caseDetails);
    const syncConditionalShowStates = vi.fn(() => answer.enable());
    Object.assign(component, { caseEditFormComponents: [{ syncConditionalShowStates }] });

    component.submit();

    expect(syncConditionalShowStates).toHaveBeenCalledOnce();
    expect(component.validationErrors).toEqual([{ id: 'answer', label: 'Answer for Bryn', message: '%FIELDLABEL% is required' }]);
    expect(answer.dirty).toBe(true);
    expect(caseEdit.validate).not.toHaveBeenCalled();
    expect(caseEdit.next).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalledOnce();
    component.ngOnDestroy();
  });

  it('keeps edits on validation failure and applies the retried callback before reporting a navigation failure', async () => {
    const answer = new FormControl('First answer', Validators.required);
    const field = caseField('answer');
    const { component, caseEdit, event, loading } = mountPage(new FormGroup({ answer }), [field]);
    const first = new Subject<object>();
    const retry = new Subject<object>();
    caseEdit.validate.mockReturnValueOnce(first).mockReturnValueOnce(retry);
    const navError = new Error('Could not open the next page');
    caseEdit.next.mockRejectedValueOnce(navError);
    const loadingStates: boolean[] = [];
    const receivedErrors: unknown[] = [];
    const loadingSub = loading.isLoading.subscribe(state => loadingStates.push(state));
    const errorsSub = component.callbackErrorsSubject.subscribe(error => receivedErrors.push(error));

    component.submit();
    component.submit();
    expect(caseEdit.validate).toHaveBeenCalledExactlyOnceWith({
      event, data: { answer: 'First answer' }, event_data: { answer: 'First answer' }, event_token: 'update-token', ignore_warning: false
    }, 'details');
    expect(component.submitting()).toBe(true);

    const validationError = { details: { field_errors: [{ id: 'answer', message: 'Choose a different answer' }] } };
    first.error(validationError);
    expect(answer.errors).toEqual({ validation: 'Choose a different answer' });
    expect(answer.value).toBe('First answer');
    expect(caseEdit.error).toBe(validationError);
    expect(caseEdit.next).not.toHaveBeenCalled();
    expect(component.submitting()).toBe(false);

    answer.setValue('Revised answer');
    component.submit();
    expect(caseEdit.validate).toHaveBeenCalledTimes(2);
    expect(caseEdit.validPageList.map(page => page.id)).toEqual(['details']);
    retry.next({ data: { answer: 'Accepted answer' } });
    retry.complete();
    await Promise.resolve();

    expect(answer.value).toBe('Accepted answer');
    expect(field.value).toBe('Accepted answer');
    expect(caseEdit.next).toHaveBeenCalledExactlyOnceWith('details');
    expect(caseEdit.error).toBe(navError);
    expect(receivedErrors).toEqual([validationError, navError]);
    expect(component.submitting()).toBe(false);
    expect(loadingStates).toEqual([false, true, false, true, false]);

    // Terminal-page submission has no navigation promise; the completion
    // callback must leave that successful submit path alone.
    caseEdit.validate.mockReturnValueOnce(of({ data: { answer: 'Direct submission' } }));
    caseEdit.next.mockReturnValueOnce(undefined);
    component.submit();
    expect(caseEdit.next).toHaveBeenCalledTimes(2);
    expect(receivedErrors).toEqual([validationError, navError]);

    loadingSub.unsubscribe();
    errorsSub.unsubscribe();
    component.ngOnDestroy();
  });

  it('blocks an unfinished external flag journey with the support request message', () => {
    const flag = caseField('flagLauncherInternal', 'FlagLauncher');
    flag.display_context_parameter = CaseFlagDisplayContextParameter.CREATE_EXTERNAL;
    const control = new FormControl('', () => ({ notAllCaseFlagStagesCompleted: true }));
    const { component, caseEdit, journey } = mountPage(new FormGroup({ flagLauncherInternal: control }), [flag]);
    journey.setJourneyCollection([{ fieldState: 2, journeyEndPageNumber: 3 }] as ReturnType<typeof journey.getJourneyCollection>);

    component.submit();

    expect(control.errors).toEqual({ notAllCaseFlagStagesCompleted: true });
    expect(component.validationErrors).toEqual([{
      id: 'flagLauncherInternal', message: 'Please select Next to complete the creation of the support request'
    }]);
    expect(caseEdit.validate).not.toHaveBeenCalled();
    component.ngOnDestroy();
  });

  it('keeps the original link on cancel and clears the cached case and journey', () => {
    const launcher = caseField('LinkedCasesComponentLauncher', 'ComponentLauncher');
    const storedLink = { id: 'link-1', value: { CaseReference: '1111222233334444' } };
    const linkField = caseField('caseLinks');
    linkField.value = [storedLink];
    linkField.formatted_value = [storedLink];
    const caseDetails = Object.assign(new CaseView(), { metadataFields: [] as CaseField[], tabs: [{ fields: [linkField] }] });
    const { component, caseEdit, links, journey } = mountPage(new FormGroup({}), [launcher], caseDetails);
    links.initialCaseLinkRefs = [storedLink.value.CaseReference];

    component.cancel();

    expect(linkField.value).toEqual([storedLink]);
    expect(linkField.formatted_value).toEqual([storedLink]);
    expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith();
    expect(caseEdit.caseNotifier.removeCachedCase).toHaveBeenCalledOnce();
    expect(links.resetLinkedCaseData).toHaveBeenCalledOnce();
    expect(journey.getInstigator()).toBeNull();
    component.ngOnDestroy();
  });
});
