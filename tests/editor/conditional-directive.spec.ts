import { describe, expect, it } from 'vitest';
import { CaseField } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/case-field.model';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ConditionalShowFormDirective } from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/conditional-show-form.directive';
import { FieldsUtils } from '../../projects/core-lib/case/editor-source/lib/shared/services/fields/fields.utils';
import { WriteTextFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/text/write-text-field.component';

export const registered = true;

describe('Conditional form migration contract', () => {
  it('disables a hidden validated field and re-enables it when shown', () => {
    const directive = new ConditionalShowFormDirective(new FieldsUtils());
    const field = { id: 'target', show_condition: 'other="yes"', hidden: false } as CaseField;
    const control = new FormControl('', Validators.required);
    directive.caseFields = [field];
    directive['allFieldValues'] = { other: 'no' };
    directive['evaluateCondition'](field, null, control);
    expect(field.hidden).toBe(true);
    expect(control.disabled).toBe(true);
    directive['allFieldValues'] = { other: 'yes' };
    directive['evaluateCondition'](field, null, control);
    expect(field.hidden).toBe(false);
    expect(control.enabled).toBe(true);
  });

  it('isolates repeated-row visibility and validation using the current parent prefix', () => {
    const directive = new ConditionalShowFormDirective(new FieldsUtils());
    const rows = ['Yes', 'No'].map((answer, index) => {
      const field = { id: 'organizationName', show_condition: 'repCollection.respondent="Yes"' } as CaseField;
      const target = new FormControl('', Validators.required);
      const parent = new FormGroup({ respondent: new FormControl(answer), organizationName: target });
      const parentComponent = new WriteTextFieldComponent();
      parentComponent.idPrefix = `repCollection_${index}_`;
      Object.assign(parent, { component: parentComponent });
      const child = new WriteTextFieldComponent();
      child.parent = parent;
      child.idPrefix = 'repCollection_99_';
      FieldsUtils.addCaseFieldAndComponentReferences(target, field, child);
      expect(directive['buildPath'](child, field)).toBe(`repCollection_${index}_organizationName`);
      return { field, target, parent };
    });
    directive.caseFields = rows.map(row => row.field);
    directive.formGroup = new FormGroup({
      repCollection: new FormArray(rows.map(row => new FormGroup({ value: row.parent })))
    });

    directive.evalAllShowHideConditions();
    expect(rows.map(row => [row.field.hidden, row.target.disabled])).toEqual([[false, false], [true, true]]);
    expect(rows[0].target.errors).toEqual({ required: true });

    rows[1].parent.controls.respondent.setValue('Yes');
    directive.evalAllShowHideConditions();
    expect(rows.map(row => [row.field.hidden, row.target.disabled])).toEqual([[false, false], [false, false]]);
    expect(rows[1].target.errors).toEqual({ required: true });

    rows[0].parent.controls.respondent.setValue('No');
    directive.evalAllShowHideConditions();
    expect(rows.map(row => [row.field.hidden, row.target.disabled])).toEqual([[true, true], [false, false]]);
    expect(rows[0].target.value).toBe('');
    expect(rows[1].parent.controls.respondent.value).toBe('Yes');
  });
});
