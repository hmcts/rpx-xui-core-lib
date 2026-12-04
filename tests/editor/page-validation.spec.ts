import { describe, expect, it } from 'vitest';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { PageValidationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/page-validation.service';
import { CaseField, FieldType, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-fields/case-field.service';

export const registered = true;

describe('Page validation migration contract', () => {
  it('reports invalid visible fields and excludes readonly fields', () => {
    const service = new PageValidationService(new CaseFieldService());
    const required = parityField('required', 'Text', 'MANDATORY');
    const readonly = parityField('readonly', 'Text', 'READONLY');
    const form = new FormGroup({ data: new FormGroup({
      required: new FormControl('', Validators.required),
      readonly: new FormControl('', Validators.required)
    }) });
    const page = Object.assign(new WizardPage(), { case_fields: [required, readonly] });

    expect(service.getInvalidFields(page, form)).toEqual([required]);
    expect(form.getRawValue()).toEqual({ data: { required: '', readonly: '' } });
  });
  for (const scenario of [
    { context: 'MANDATORY', choice: 'show', invalid: true,
      title: 'rejects a missing visible mandatory Document while preserving its safe sibling' },
    { context: 'MANDATORY', choice: 'hide', invalid: false,
      title: 'accepts a missing hidden mandatory Document while preserving its safe sibling' },
    { context: 'OPTIONAL', choice: 'show', invalid: false,
      title: 'accepts a missing visible optional Document while preserving its safe sibling' },
    { context: 'OPTIONAL', choice: 'hide', invalid: false,
      title: 'accepts a missing hidden optional Document while preserving its safe sibling' }
  ]) {
    it(scenario.title, () => {
      const service = new PageValidationService(new CaseFieldService());
      const textType = Object.assign(new FieldType(), { id: 'Text', type: 'Text' });
      const choice = Object.assign(new CaseField(), { id: 'choice', display_context: 'OPTIONAL', field_type: textType });
      const safe = Object.assign(new CaseField(), { id: 'safe', display_context: 'MANDATORY', field_type: textType });
      const document = Object.assign(new CaseField(), { id: 'document', display_context: scenario.context,
        field_type: Object.assign(new FieldType(), { id: 'Document', type: 'Document' }), show_condition: 'choice="show"' });
      const page = Object.assign(new WizardPage(), { case_fields: [choice, document, safe] });
      const safeControl = new FormControl('keep', Validators.required);
      const data = new FormGroup({ choice: new FormControl(scenario.choice), safe: safeControl });
      const form = new FormGroup({ data });

      const invalidFields = service.getInvalidFields(page, form);

      expect(invalidFields).toHaveLength(scenario.invalid ? 1 : 0);
      if (scenario.invalid) expect(invalidFields[0]).toBe(document);
      expect(data.get('document')).toBeNull();
      expect(data.get('safe')).toBe(safeControl);
      expect(form.getRawValue()).toEqual({ data: { choice: scenario.choice, safe: 'keep' } });
    });
  }

});

// Toolkit64356ad3 original cases, strengthened with paired control-state assertions.
function parityField(id: string, type: string, context: string, showCondition?: string): CaseField {
  const fieldType = Object.assign(new FieldType(), {
    id: type,
    // The source test models JudicialUser and StaffUser as Complex fields.
    type: ['JudicialUser', 'StaffUser'].includes(type) ? 'Complex' : type
  });
  return Object.assign(new CaseField(), {
    id,
    display_context: context,
    field_type: fieldType,
    ...(showCondition === undefined ? {} : { show_condition: showCondition })
  });
}

function parityForm(data: Record<string, FormControl>): FormGroup {
  return new FormGroup({ data: new FormGroup(data) });
}

function parityInvalidFields(fields: CaseField[], editForm: FormGroup): CaseField[] {
  const page = Object.assign(new WizardPage(), { case_fields: fields });
  return new PageValidationService(new CaseFieldService()).getInvalidFields(page, editForm);
}

describe('Page validation migration contract', () => {
  it('allows an absent optional non-document control', () => {
    const optional = parityField('optionalText', 'Text', 'OPTIONAL');
    expect(parityInvalidFields([optional], parityForm({}))).toEqual([]);
  });

  it('allows an absent optional Document with no show condition', () => {
    const document = parityField('optionalDocument', 'Document', 'OPTIONAL');
    expect(parityInvalidFields([document], parityForm({}))).toEqual([]);
  });

  it('rejects an absent mandatory Document with no show condition', () => {
    const document = parityField('mandatoryDocument', 'Document', 'MANDATORY');
    expect(parityInvalidFields([document], parityForm({}))).toEqual([document]);
  });

  it('allows an empty optional JudicialUser control using its legacy suffixed control name', () => {
    const judicial = parityField('judicialUserField', 'JudicialUser', 'OPTIONAL');
    const control = new FormControl('');
    const editForm = parityForm({ judicialUserField_judicialUserControl: control });
    expect(parityInvalidFields([judicial], editForm)).toEqual([]);
    control.setErrors({ unselected: true });
    expect(parityInvalidFields([judicial], editForm)).toEqual([judicial]);
  });

  it('rejects an empty mandatory JudicialUser control using its legacy suffixed control name', () => {
    const judicial = parityField('judicialUserField', 'JudicialUser', 'MANDATORY');
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    const editForm = parityForm({ judicialUserField_judicialUserControl: control });
    expect(parityInvalidFields([judicial], editForm)).toEqual([judicial]);
    control.setValue('selected');
    expect(parityInvalidFields([judicial], editForm)).toEqual([]);
  });

  it('rejects an empty mandatory StaffUser control using its legacy suffixed control name', () => {
    const staff = parityField('staffUserField', 'StaffUser', 'MANDATORY');
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    const editForm = parityForm({ staffUserField_staffUserControl: control });
    expect(parityInvalidFields([staff], editForm)).toEqual([staff]);
    control.setValue('selected');
    expect(parityInvalidFields([staff], editForm)).toEqual([]);
  });
});
