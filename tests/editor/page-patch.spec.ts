import { describe, expect, it, vi } from 'vitest';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { CaseEditPageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-page/case-edit-page.component';

export const registered = true;

describe('Case edit page form patch contract', () => {
  const validationPage = (id: string, control?: FormControl) => {
    const page = Object.create(CaseEditPageComponent.prototype);
    page.editForm = new FormGroup({ data: new FormGroup(control ? { [id]: control } : {}) });
    page.validationErrors = [];
    page.caseFieldService = { isReadOnly: () => false };
    page.pageValidationService = { isHidden: () => false };
    page.caseEditDataService = { addFormValidationError: vi.fn() };
    page.addressService = { setMandatoryError: vi.fn() };
    page.getAutocompleteUserControlName = (field: { id: string }) => field.id;
    page.getInterpolatedFieldLabel = () => 'Field label';
    page.isAutocompleteUserField = () => false;
    vi.spyOn(CaseEditPageComponent as unknown as { scrollToTop: () => void }, 'scrollToTop').mockImplementation(() => undefined);
    return page;
  };

  const patch = (control: FormControl, value: unknown) => {
    const form = new FormGroup({ data: new FormGroup({ field: control }) });
    CaseEditPageComponent.prototype.updateFormControlsValue.call({}, form, 'field', value);
  };

  it('keeps disabled controls unchanged', () => {
    const control = new FormControl({ value: 'original', disabled: true });
    patch(control, 'changed');
    expect(control.value).toBe('original');
  });

  it('retains optional collection when callback removes items', () => {
    const control = new FormControl(['a', 'b']);
    Object.assign(control, { caseField: { display_context: 'OPTIONAL', field_type: { type: 'Collection' } } });
    patch(control, ['a']);
    expect(control.value).toEqual(['a', 'b']);
  });

  it('preserves existing complex values when callback value is null', () => {
    const field = { id: 'field', field_type: { type: 'Complex' }, value: { child: { value: 'kept' } } };
    const page = Object.create(CaseEditPageComponent.prototype);
    page.updateEventTriggerCaseFields('field', { data: { field: { child: { value: null } } } }, { case_fields: [field] });
    expect(field.value.child.value).toBe('kept');
  });

  it('does not update event fields during a flag journey', () => {
    const field = { id: 'field', field_type: { type: 'Text' }, value: 'original' };
    const flag = { id: 'flag', field_type: { type: 'FlagLauncher' } };
    const page = Object.create(CaseEditPageComponent.prototype);
    page.updateEventTriggerCaseFields('field', { data: { field: 'changed' } }, { case_fields: [field, flag] });
    expect(field.value).toBe('original');
  });

  it('applies ordinary callback values', () => {
    const control = new FormControl('original');
    patch(control, 'changed');
    expect(control.value).toBe('changed');
  });
  it('reports a required field using its component prefix', () => {
    const page = Object.create(CaseEditPageComponent.prototype);
    const control = new FormControl('', Validators.required);
    Object.assign(control, { component: { parent: {}, idPrefix: 'parent_' } });
    page.editForm = new FormGroup({ data: new FormGroup({ field: control }) });
    page.validationErrors = [];
    page.caseFieldService = { isReadOnly: () => false };
    page.pageValidationService = { isHidden: () => false };
    page.caseEditDataService = { addFormValidationError: vi.fn() };
    page.getAutocompleteUserControlName = () => 'field';
    page.getInterpolatedFieldLabel = () => 'Field';
    page.isAutocompleteUserField = () => false;
    vi.spyOn(CaseEditPageComponent as unknown as { scrollToTop: () => void }, 'scrollToTop').mockImplementation(() => undefined);
    page.generateErrorMessage([{ id: 'field' }]);
    expect(page.caseEditDataService.addFormValidationError).toHaveBeenCalledWith({ id: 'parent_field', message: '%FIELDLABEL% is required', label: 'Field' });
    expect(control.dirty).toBe(true);
  });

  it('uses the address-specific required message and marks the address control invalid', () => {
    const control = new FormControl('');
    control.setErrors({ required: true });
    const page = validationPage('AddressLine1', control);

    expect(page.generateErrorMessage([{ id: 'AddressLine1', label: 'Address' }])).toBe(true);

    expect(page.addressService.setMandatoryError).toHaveBeenCalledWith(true);
    expect(page.caseEditDataService.addFormValidationError).toHaveBeenCalledWith({ id: 'AddressLine1', message: 'An address is required' });
    expect(control.dirty).toBe(true);
  });

  it.each([
    ['pattern', '%FIELDLABEL% is not valid'],
    ['minlength', '%FIELDLABEL% is below the minimum length'],
    ['maxlength', '%FIELDLABEL% exceeds the maximum length'],
    ['markDownPattern', 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field.'],
    ['unsafeRichText', 'The data entered is not valid for %FIELDLABEL%. Potentially unsafe HTML content is not allowed in this field.']
  ])('reports a %s validation error with its established message', (error, message) => {
    const control = new FormControl('invalid');
    control.setErrors({ [error]: true });
    const page = validationPage('field', control);

    expect(page.generateErrorMessage([{ id: 'field', label: 'Field label' }])).toBe(true);

    expect(page.caseEditDataService.addFormValidationError).toHaveBeenCalledWith({ id: 'field', message, label: 'Field label' });
  });

  it('reports an indeterminate internal error when an invalid field has no registered control', () => {
    const page = validationPage('missing');

    expect(page.generateErrorMessage([{ id: 'missing' }], undefined, 'complex-parent')).toBe(true);

    expect(page.validationErrors).toEqual([{
      id: 'complex-parent',
      message: 'There is an internal issue with complex-parent fields. The field that is causing the error cannot be determined but there is an error present'
    }]);
  });

  it('builds current and accumulated event data while retaining trigger and case metadata', () => {
    const currentField = { id: 'current' };
    const previousField = { id: 'previous' };
    const editForm = new FormGroup({ data: new FormGroup({ current: new FormControl('now'), previous: new FormControl('before') }) });
    const formValueService = {
      filterCurrentPageFields: vi.fn((fields: { id: string }[], value: { data: Record<string, unknown> }) =>
        Object.fromEntries(fields.map(field => [field.id, value.data[field.id]]))),
      sanitiseDynamicLists: vi.fn(),
      sanitise: vi.fn((value: unknown) => ({ data: value })),
      removeUnnecessaryFields: vi.fn()
    };
    const validPageListCaseFieldsService = { deleteNonValidatedFields: vi.fn() };
    const page = Object.create(CaseEditPageComponent.prototype);
    page.editForm = editForm;
    page.currentPage = { id: 'current-page', order: 2, case_fields: [currentField] };
    page.wizard = { pages: [
      { order: 1, case_fields: [previousField] },
      { order: 2, case_fields: [currentField] },
      { order: 3, case_fields: [{ id: 'future' }] }
    ] };
    page.formValueService = formValueService;
    page.validPageListCaseFieldsService = validPageListCaseFieldsService;
    page.caseEdit = { validPageList: ['current-page'], ignoreWarning: true, caseDetails: { case_id: 'case-123' } };
    page.eventTrigger = { event_token: 'event-token' };

    const result = page.buildCaseEventData(true);

    expect(result).toMatchObject({
      data: { current: 'now' },
      event_data: { current: 'now', previous: 'before' },
      event_token: 'event-token',
      ignore_warning: true,
      case_reference: 'case-123'
    });
    expect(formValueService.filterCurrentPageFields).toHaveBeenNthCalledWith(1, [currentField], editForm.value);
    expect(formValueService.filterCurrentPageFields).toHaveBeenNthCalledWith(2, [previousField, currentField], editForm.value);
    expect(validPageListCaseFieldsService.deleteNonValidatedFields).toHaveBeenNthCalledWith(
      2, ['current-page'], { current: 'now', previous: 'before' }, undefined, true, editForm.controls.data.value
    );
  });

});
