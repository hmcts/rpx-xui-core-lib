import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { CaseEventTrigger, CaseField, FieldType, FieldsUtils, ShowCondition, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { FieldTypeEnum } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldsPurger, Wizard } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

function field(id: string, type: FieldTypeEnum = 'Text', children: CaseField[] = []): CaseField {
  return Object.assign(new CaseField(), {
    id, label: id, display_context: 'OPTIONAL', retain_hidden_value: false,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: children }),
  });
}

function page(id: string, fields: CaseField[], condition?: string): WizardPage {
  return Object.assign(new WizardPage(), {
    id, case_fields: fields, show_condition: condition, parsedShowCondition: ShowCondition.getInstance(condition),
    wizard_page_fields: fields.map(item => Object.assign(new WizardPageField(), { case_field_id: item.id })),
  });
}

function trigger(fields: CaseField[]): CaseEventTrigger {
  return Object.assign(new CaseEventTrigger(), { case_fields: fields });
}

function purger(): FieldsPurger { return new FieldsPurger(new FieldsUtils()); }

describe('FieldsPurger branch boundary contracts', () => {
  it('keeps a later page with a satisfied show condition and leaves an unchecked current field alone', () => {
    const choice = field('Choice');
    const laterValue = field('LaterValue');
    const current = page('current', [choice]);
    const later = page('later', [laterValue], 'Choice="Yes"');
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('Yes'), LaterValue: new FormControl('keep') }) });

    purger().clearHiddenFields(form, new Wizard([current, later]), trigger([choice, laterValue]), 'current');

    expect(form.getRawValue()).toEqual({ data: { Choice: 'Yes', LaterValue: 'keep' } });
  });

  it('ignores absent controls and complex fields without children', () => {
    const absent = field('Absent');
    const emptyComplex = field('Details', 'Complex');
    const form = new FormGroup({ Details: new FormGroup({ Safe: new FormControl('keep') }) });

    expect(() => purger().deleteFieldValue(form, absent)).not.toThrow();
    expect(() => purger().deleteFieldValue(form, emptyComplex)).not.toThrow();
    expect(form.getRawValue()).toEqual({ Details: { Safe: 'keep' } });
  });

  it('safely leaves retained organisation policies and complex fields when their nested groups are absent', () => {
    const policy = field('Policy');
    policy.field_type.id = 'OrganisationPolicy';
    const current = page('current', [policy]);

    const child = field('Drop');
    const details = field('Details', 'Complex', [child]);
    details.retain_hidden_value = true;
    details.show_condition = 'Choice="Yes"';
    const choice = field('Choice');
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No') }) });
    expect(() => purger().clearHiddenFields(form, new Wizard([page('current', [choice, details])]), trigger([choice, details]), 'current')).not.toThrow();
    expect(form.getRawValue()).toEqual({ data: { Choice: 'No' } });

    const roleMissing = new FormGroup({ data: new FormGroup({ Policy: new FormGroup({}) }) });
    expect(() => purger().clearHiddenFields(roleMissing, new Wizard([current]), trigger([policy]), 'current')).not.toThrow();
    expect(roleMissing.getRawValue()).toEqual({ data: { Policy: {} } });
  });

  it('skips absent and null collection controls while clearing hidden retained collections', () => {
    const choice = field('Choice');
    const missingRows = field('MissingRows', 'Collection');
    missingRows.retain_hidden_value = true;
    missingRows.show_condition = 'Choice="Yes"';
    missingRows.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'Row', type: 'Complex', complex_fields: [field('Value')],
    });
    const rowField = field('Rows', 'Collection');
    rowField.retain_hidden_value = true;
    rowField.show_condition = 'Choice="Yes"';
    rowField.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'Row', type: 'Complex', complex_fields: [field('Value')],
    });
    const documentField = field('Documents', 'Collection');
    documentField.field_type.collection_field_type = Object.assign(new FieldType(), { id: 'Document', type: 'Document' });
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Rows: new FormControl(null), Documents: new FormControl(null) }) });
    const instance = purger();

    expect(() => instance.clearHiddenFields(form, new Wizard([page('current', [choice, missingRows, rowField])]), trigger([choice, missingRows, rowField]), 'current')).not.toThrow();
    expect(() => instance.deleteFieldValue(form.controls.data as FormGroup, documentField)).not.toThrow();
    expect(form.getRawValue()).toEqual({ data: { Choice: 'No', Rows: null, Documents: null } });
  });

  it('clears retained descendants when an enclosing complex field is removed', () => {
    const retainedValue = field('Value');
    retainedValue.retain_hidden_value = true;
    const retainedDetails = field('RetainedDetails', 'Complex', [retainedValue]);
    retainedDetails.retain_hidden_value = true;
    const removedDetails = field('RemovedDetails', 'Complex', [retainedDetails]);
    const form = new FormGroup({ RemovedDetails: new FormGroup({ RetainedDetails: new FormGroup({ Value: new FormControl('remove') }) }) });

    purger().deleteFieldValue(form, removedDetails);

    expect(form.getRawValue()).toEqual({ RemovedDetails: { RetainedDetails: { Value: null } } });
  });
});
