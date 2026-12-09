import { FormControl, FormGroup } from '@angular/forms';
import type { ActivatedRoute } from '@angular/router';
import { CaseEventTrigger, CaseField, CaseView, FieldsUtils, OrderService, ShowCondition, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, FormValidatorsService, Profile, ProfileNotifier } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseFlagStateService, PlaceholderService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it, vi } from 'vitest';
import { CaseEditSubmitComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-submit/case-edit-submit.component';
import type { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { Wizard } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/wizard.model';
import type { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

export const registered = true;

function textField(id: string, value: string): CaseField {
  const field = new CaseField();
  field.id = id;
  field.field_type = { id: 'Text', type: 'Text' } as CaseField['field_type'];
  field.value = value;
  return field;
}

function createReview(data: FormGroup, fields: CaseField[], pages: WizardPage[] = [], caseDetails?: CaseView) {
  const eventTrigger = new CaseEventTrigger();
  eventTrigger.case_fields = fields;
  eventTrigger.show_summary = true;
  const form = new FormGroup({
    data,
    event: new FormGroup({ summary: new FormControl(''), description: new FormControl('') })
  });
  const caseEdit = {
    eventTrigger, form, wizard: new Wizard(pages), caseDetails,
    ignoreWarning: false, isSubmitting: true, error: null as { callbackErrors: string[] } | null,
    onEventCanBeCompleted: vi.fn(), submit: vi.fn(), submitForm: vi.fn(), cancelled: { emit: vi.fn() },
    navigateToPage: vi.fn().mockResolvedValue(true)
  };
  const profileNotifier = new ProfileNotifier();
  const flags = new CaseFlagStateService();
  const resetLinkedCaseData = vi.fn();
  const component = new CaseEditSubmitComponent(
    caseEdit as unknown as CaseEditComponent, new FieldsUtils(), new CaseFieldService(), {} as ActivatedRoute,
    new OrderService(), profileNotifier, new MultipageComponentStateService(), new FormValidatorsService(), flags,
    { initialCaseLinkRefs: [] as string[], resetLinkedCaseData } as unknown as LinkedCasesService, new PlaceholderService()
  );
  return { component, eventTrigger, form, caseEdit, profileNotifier, flags, resetLinkedCaseData };
}

describe('Case edit submit review and completion contract', () => {
  it('renders summary fields in configured order instead of source response order', () => {
    const third = Object.assign(textField('third', 'Third'), { show_summary_content_option: 3 });
    const first = Object.assign(textField('first', 'First'), { show_summary_content_option: 1 });
    const second = Object.assign(textField('second', 'Second'), { show_summary_content_option: 2 });
    const { component } = createReview(new FormGroup({}), [third, first, second]);

    component.ngOnInit();

    expect(component.showSummaryFields.map(field => field.id)).toEqual(['first', 'second', 'third']);
    component.ngOnDestroy();
  });

  it('uses current disabled answers ahead of stored data in review labels and stops receiving profiles after destroy', () => {
    const storedAnswer = textField('answer', 'Stored answer');
    const caseReference = textField('caseReference', 'CASE-42');
    const caseType = textField('[CASE_TYPE]', 'DIVORCE');
    const caseDetails = Object.assign(new CaseView(), {
      metadataFields: [storedAnswer, caseReference, caseType], tabs: [{ fields: [] as CaseField[] }]
    });
    const formData = new FormGroup({ answer: new FormControl({ value: 'Current answer', disabled: true }) });
    const { component, eventTrigger, profileNotifier } = createReview(formData, [storedAnswer], [], caseDetails);
    eventTrigger.end_button_label = 'Complete ${answer} (${caseReference})';

    component.ngOnInit();
    expect(component.triggerText).toBe('Complete Current answer (CASE-42)');
    expect(component.metadataFieldsObject).toMatchObject({ '[CASE_TYPE]': 'DIVORCE' });
    expect(component.allFieldsValues['[CASE_TYPE]']).toBe('DIVORCE');
    const displayedAnswer = component.summaryCaseField(storedAnswer);
    expect(displayedAnswer).not.toBe(storedAnswer);
    expect(displayedAnswer.value).toBe('Current answer');
    expect(storedAnswer.value).toBe('Stored answer');
    expect(component.summaryCaseField(caseReference)).toBe(caseReference);

    const activeProfile = new Profile();
    profileNotifier.announceProfile(activeProfile);
    expect(component.profile).toBe(activeProfile);
    component.ngOnDestroy();
    profileNotifier.clearProfile();
    expect(component.profile).toBe(activeProfile);
  });

  it('forwards both task completion decisions with the current form and keeps the callback warning state', () => {
    const data = new FormGroup({ answer: new FormControl('Current answer') });
    const { component, caseEdit, eventTrigger, form } = createReview(data, [textField('answer', 'Stored answer')]);

    component.ngOnInit();
    expect(component.triggerText).toBe('Submit');
    expect(component.isDisabled).toBe(false);
    component.callbackErrorsNotify({ ignoreWarning: true, triggerText: 'Ignore Warning and Continue' });
    expect(component.triggerText).toBe('Ignore Warning and Continue');
    expect(caseEdit.ignoreWarning).toBe(true);
    caseEdit.error = { callbackErrors: ['Review the details'] };
    expect(component.isDisabled).toBe(true);
    caseEdit.error = null;

    component.onEventCanBeCompleted(false);
    component.onEventCanBeCompleted(true);

    const shared = { eventTrigger, form, caseDetails: caseEdit.caseDetails, submit: caseEdit.submit };
    expect(caseEdit.onEventCanBeCompleted.mock.calls).toEqual([
      [{ ...shared, eventCanBeCompleted: false }], [{ ...shared, eventCanBeCompleted: true }]
    ]);
    expect(caseEdit.submitForm).not.toHaveBeenCalled();
    expect(component.isDisabled).toBe(false);
    component.ngOnDestroy();
  });

  it('uses current answers to include conditional review fields and return to the last visible page', () => {
    const answer = textField('answer', 'Yes');
    answer.show_summary_change_option = true;
    const openingPage = Object.assign(new WizardPage(), {
      id: 'opening', order: 1, parsedShowCondition: new ShowCondition(''), case_fields: [] as CaseField[]
    });
    const conditionalPage = Object.assign(new WizardPage(), {
      id: 'follow-up', order: 2, parsedShowCondition: new ShowCondition('answer="Yes"'), case_fields: [answer]
    });
    const data = new FormGroup({ answer: new FormControl('No') });
    const { component, caseEdit } = createReview(data, [answer], [openingPage, conditionalPage]);

    component.ngOnInit();
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(false);
    component.previous();
    data.controls.answer.setValue('Yes');
    expect(component.checkYourAnswerFieldsToDisplayExists()).toBe(true);
    component.previous();

    expect(caseEdit.navigateToPage.mock.calls).toEqual([['opening'], ['follow-up']]);
    component.ngOnDestroy();
  });

  it('submits new flag details when the initial flag snapshot has no details for that field', () => {
    const addedDetails = [{ id: 'new-flag' }];
    const flag = textField('flags', '');
    flag.field_type = { id: 'FlagLauncher', type: 'FlagLauncher' } as CaseField['field_type'];
    flag.value = { details: addedDetails };
    const data = new FormGroup({ flags: new FormControl({ details: structuredClone(addedDetails) }) });
    const { component, caseEdit, eventTrigger, flags, form, resetLinkedCaseData } = createReview(data, [flag]);
    const initialFlags = { data: { flags: {} } };
    flags.initialCaseFlags = initialFlags;

    component.ngOnInit();
    expect(component.pageTitle).toBe('Review flag details');
    component.submit();

    expect(flags.initialCaseFlags).toBe(initialFlags);
    expect(flag.value).toEqual({ details: addedDetails });
    expect(form.getRawValue().data).toEqual({ flags: { details: addedDetails } });
    expect(caseEdit.submitForm).toHaveBeenCalledExactlyOnceWith({
      eventTrigger, form, submit: caseEdit.submit, caseDetails: caseEdit.caseDetails
    });
    expect(resetLinkedCaseData).toHaveBeenCalledOnce();
    component.ngOnDestroy();
  });

  it('does not duplicate a flag already present in the current submission', () => {
    const existing = [{ id: 'existing' }];
    const prior = [{ id: 'flag1' }, { id: 'flag2' }];
    const cases = [
      { fieldDetails: existing, formattedDetails: existing, snapshotDetails: existing },
      { fieldDetails: [], formattedDetails: [{ id: 'flag1' }], snapshotDetails: prior }
    ];

    for (const { fieldDetails, formattedDetails, snapshotDetails } of cases) {
      const field = Object.assign(textField('flags', ''), {
        _value: { details: structuredClone(fieldDetails) },
        formatted_value: { details: structuredClone(formattedDetails) }
      });
      const data = new FormGroup({ flags: new FormControl({ details: structuredClone(snapshotDetails) }) });
      const { component, eventTrigger, flags } = createReview(data, [field]);
      component.ngOnInit();
      component['caseEdit'].isCaseFlagSubmission = true;
      flags.initialCaseFlags = { data: { flags: { details: structuredClone(snapshotDetails) } } };

      component.checkExistingDataInSubmission();

      expect(field._value.details).toEqual(snapshotDetails);
      expect(field.formatted_value.details).toBe(field._value.details);
      expect(eventTrigger.case_fields[0].formatted_value?.details).toEqual(snapshotDetails);
      component.ngOnDestroy();
    }
  });

  it('leaves current flag details unchanged when the initial snapshot has no details', () => {
    const currentDetails = [{ id: 'current' }];
    const field = Object.assign(textField('flags', ''), {
      _value: { details: currentDetails }, formatted_value: { details: currentDetails }
    });
    const formDetails = [{ id: 'current' }];
    const data = new FormGroup({ flags: new FormControl({ details: formDetails }) });
    const { component, eventTrigger, flags } = createReview(data, [field]);
    component.ngOnInit();
    component['caseEdit'].isCaseFlagSubmission = true;
    flags.initialCaseFlags = { data: { flags: { details: undefined } } } as never;

    component.checkExistingDataInSubmission();

    expect(field._value.details).toBe(currentDetails);
    expect(eventTrigger.case_fields[0].formatted_value?.details).toBe(currentDetails);
    expect(data.getRawValue().flags.details).toBe(formDetails);

    data.controls.flags.setValue({ details: undefined });
    component.checkExistingDataInSubmission();
    expect(eventTrigger.case_fields[0].formatted_value?.details).toEqual([{ id: 'current' }]);
    expect(data.getRawValue().flags.details).toBeUndefined();
    component.ngOnDestroy();
  });

  it('clears the linked-case journey on cancel when the case view has no linked-case tab', () => {
    const title = textField('title', 'Case display title');
    const launchLinks = textField('LinkedCasesComponentLauncher', '');
    launchLinks.field_type = { id: 'ComponentLauncher', type: 'ComponentLauncher' } as CaseField['field_type'];
    const caseDetails = Object.assign(new CaseView(), { metadataFields: [] as CaseField[], tabs: [{ fields: [title] }] });
    const data = new FormGroup({ title: new FormControl('Edited title') });
    const { component, caseEdit, flags, resetLinkedCaseData } = createReview(data, [launchLinks], [], caseDetails);
    flags.initialCaseFlags = { data: {} };

    component.ngOnInit();
    component.cancel();

    expect(resetLinkedCaseData).toHaveBeenCalledOnce();
    expect(flags.initialCaseFlags).toBeUndefined();
    expect(title.value).toBe('Case display title');
    expect(data.controls.title.value).toBe('Edited title');
    expect(caseEdit.cancelled.emit).toHaveBeenCalledExactlyOnceWith();
    expect(caseEdit.submitForm).not.toHaveBeenCalled();
    component.ngOnDestroy();
  });
});
