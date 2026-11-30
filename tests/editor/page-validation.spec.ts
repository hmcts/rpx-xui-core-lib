import { describe, expect, it, vi } from 'vitest';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { PageValidationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/page-validation.service';
import { CaseField, FieldType, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-fields/case-field.service';

export const registered = true;

describe('Page validation migration contract', () => {
  it('reports invalid visible fields and excludes readonly fields', () => {
    const service = new PageValidationService({ isReadOnly: (field: { id: string }) => field.id === 'readonly', isMandatory: () => false } as unknown as ConstructorParameters<typeof PageValidationService>[0]);
    vi.spyOn(service, 'isHidden').mockReturnValue(false);
    const fields = [{ id: 'required', field_type: { id: 'Text', type: 'Text' } }, { id: 'readonly', field_type: { id: 'Text', type: 'Text' } }];
    const form = new FormGroup({ data: new FormGroup({ required: new FormControl('', Validators.required), readonly: new FormControl('') }) });
    expect(service.getInvalidFields({ case_fields: fields } as unknown as Parameters<typeof service.getInvalidFields>[0], form).map(field => field.id)).toEqual(['required']);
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
