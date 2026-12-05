import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { CaseEventTrigger, CaseField, FieldsUtils, FieldType, ShowCondition, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { FieldTypeEnum } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldsPurger, Wizard } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldTypeSanitiser, FormValueService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WizardPageFieldToCaseFieldMapper } from '../../projects/core-lib/case/notifier/lib/shared/components/case-editor/services/wizard-page-field-to-case-field.mapper';
import { CaseField as SourceCaseField } from '../../projects/core-lib/case/notifier/lib/shared/domain/definition/case-field.model';
import { FieldType as SourceFieldType } from '../../projects/core-lib/case/notifier/lib/shared/domain/definition/field-type.model';
import { WizardPageField as SourceWizardPageField } from '../../projects/core-lib/case/notifier/lib/shared/components/case-editor/domain/wizard-page-field.model';

function field(id: string, type: FieldTypeEnum = 'Text', children: CaseField[] = []): CaseField {
  return Object.assign(new CaseField(), { id, label: id, display_context: 'OPTIONAL', retain_hidden_value: false,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: children }) });
}
// The internal mapper owns source model identities; public purger fixtures above must stay installed-capable.
function sourceField(id: string, type: FieldTypeEnum = 'Text', children: SourceCaseField[] = []): SourceCaseField {
  return Object.assign(new SourceCaseField(), { id, label: id, display_context: 'OPTIONAL', retain_hidden_value: false,
    field_type: Object.assign(new SourceFieldType(), { id: type, type, complex_fields: children }) });
}
function page(id: string, fields: CaseField[], condition?: string): WizardPage {
  return Object.assign(new WizardPage(), { id, case_fields: fields, show_condition: condition,
    parsedShowCondition: ShowCondition.getInstance(condition),
    wizard_page_fields: fields.map(item => Object.assign(new WizardPageField(), { case_field_id: item.id })) });
}
function hidden(item: CaseField, retain = false): CaseField {
  item.show_condition = 'Choice="Yes"';
  item.retain_hidden_value = retain;
  return item;
}
function purger(): FieldsPurger { return new FieldsPurger(new FieldsUtils()); }
function trigger(fields: CaseField[]): CaseEventTrigger { return Object.assign(new CaseEventTrigger(), { case_fields: fields }); }
function payload(form: FormGroup): object { return new FormValueService(new FieldTypeSanitiser()).sanitise(form.getRawValue()); }

// Scope: actual native mapper/purger/form-value owners; no page navigation or backend submission is simulated.
describe('Submission visibility contracts', () => {
  it('re-enables the retained organisation case-role control without changing its value', () => {
    const policy = field('Policy');
    policy.field_type.id = 'OrganisationPolicy';
    const role = new FormControl('caseworker');
    role.disable();
    const form = new FormGroup({ data: new FormGroup({ Policy: new FormGroup({ OrgPolicyCaseAssignedRole: role }) }) });

    purger().clearHiddenFields(form, new Wizard([page('current', [policy])]), trigger([policy]), 'current');

    expect(role.enabled).toBe(true);
    expect(role.value).toBe('caseworker');
  });

  it('safely retains organisation policy when its optional nested controls are absent', () => {
    const policy = field('Policy');
    policy.field_type.id = 'OrganisationPolicy';
    const form = new FormGroup({ data: new FormGroup({}) });

    expect(() => purger().clearHiddenFields(form, new Wizard([page('current', [policy])]), trigger([policy]), 'current')).not.toThrow();
    expect(form.getRawValue()).toEqual({ data: {} });
  });

  it('classifies hidden, readonly, writable, nested and unresolved condition dependencies', () => {
    const hiddenField = field('Hidden'); hiddenField.display_context = 'HIDDEN';
    const readonlyField = field('Readonly'); readonlyField.display_context = 'READONLY';
    const writableField = field('Writable');
    const nestedField = field('Street'); nestedField.display_context = 'HIDDEN';
    const address = field('Address', 'Complex', [nestedField]);
    const collectionRole = field('Role'); collectionRole.display_context = 'READONLY';
    const rows = field('Rows', 'Collection');
    rows.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'Row', type: 'Complex', complex_fields: [collectionRole]
    });

    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Hidden="Yes"'), [hiddenField])).toBe(true);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Readonly!="No"'), [readonlyField])).toBe(true);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Address.Street="Main"'), [address])).toBe(true);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Rows.Role CONTAINS "Judge"'), [rows])).toBe(true);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Writable="Yes"'), [writableField])).toBe(false);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition(''), [hiddenField])).toBe(false);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Hidden="Yes" AND Writable="No"'), [hiddenField, writableField])).toBe(false);
    expect(ShowCondition.hiddenCannotChange(new ShowCondition('Hidden="Yes"'), [])).toBe(true);
  });

  it('prefixes show-condition references once and keeps empty or already-prefixed inputs stable', () => {
    expect(ShowCondition.addPathPrefixToCondition('Choice="Yes" AND Choice="No"', 'data'))
      .toBe('data.Choice="Yes" AND data.Choice="No"');
    expect(ShowCondition.addPathPrefixToCondition('data.Choice="Yes"', 'data')).toBe('data.Choice="Yes"');
    expect(ShowCondition.addPathPrefixToCondition('Role CONTAINS "Judge"', 'data')).toBe('data.Role CONTAINS "Judge"');
    expect(ShowCondition.addPathPrefixToCondition('Choice="Yes"', '')).toBe('Choice="Yes"');
    expect(ShowCondition.addPathPrefixToCondition('', 'data')).toBe('');
  });

  it('omits hidden writable controls while retaining readonly, retained and visible sibling values', () => {
    const drop = hidden(field('Drop')), keep = hidden(field('Keep'), true), readonly = hidden(field('ReadOnly'));
    readonly.display_context = 'READONLY';
    const fields = [field('Choice'), drop, keep, readonly, field('Visible')];
    const current = page('current', fields);
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Drop: new FormControl('secret'),
      Keep: new FormControl('retained'), ReadOnly: new FormControl('server'), Visible: new FormControl('safe') }) });
    const wizard = new Wizard([current]);
    const instance = purger();

    instance.clearHiddenFields(form, wizard, trigger(fields), 'current');

    expect(form.get('data.Drop')).toBeNull();
    expect(payload(form)).toEqual({ data: { Choice: 'No', Keep: 'retained', ReadOnly: 'server', Visible: 'safe' } });
    form.get('data.Choice').setValue('Yes');
    instance.clearHiddenFields(form, wizard, trigger(fields), 'current');
    expect(form.get('data.Keep').value).toBe('retained');
    expect(form.get('data.Visible').value).toBe('safe');
  });

  it('clears a hidden later page using current form values instead of stale event values', () => {
    const choice = field('Choice'); choice.value = 'Yes';
    const drop = field('Later'), keep = field('Saved'); keep.retain_hidden_value = true;
    const current = page('current', [choice]), later = page('later', [drop, keep], 'Choice="Yes"');
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Later: new FormControl('remove'), Saved: new FormControl('keep') }) });

    purger().clearHiddenFields(form, new Wizard([current, later]), trigger([choice, drop, keep]), 'current');

    expect(payload(form)).toEqual({ data: { Choice: 'No', Saved: 'keep' } });
    expect(choice.value).toBe('Yes');
  });

  it('clears nonretained descendants of a retained hidden complex field without losing retained siblings', () => {
    const retained = field('Retained'); retained.retain_hidden_value = true;
    const nestedRetained = field('NestedRetained'); nestedRetained.retain_hidden_value = true;
    const nested = field('Nested', 'Complex', [nestedRetained, field('NestedDrop')]);
    const complex = hidden(field('Details', 'Complex', [retained, field('Drop'), nested]), true);
    const fields = [field('Choice'), complex, field('Visible')];
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Visible: new FormControl('safe'),
      Details: new FormGroup({ Retained: new FormControl('keep'), Drop: new FormControl('remove'),
        Nested: new FormGroup({ NestedRetained: new FormControl('also remove'), NestedDrop: new FormControl('remove') }) }) }) });

    purger().clearHiddenFields(form, new Wizard([page('current', fields)]), trigger(fields), 'current');

    expect(payload(form)).toEqual({ data: { Choice: 'No', Visible: 'safe', Details: { Retained: 'keep', Drop: null,
      Nested: { NestedRetained: null, NestedDrop: null } } } });
  });

  it('purges each retained complex collection row while preserving row identity and safe child values', () => {
    const keep = field('Keep'); keep.retain_hidden_value = true;
    const collection = hidden(field('Rows', 'Collection'), true);
    collection.field_type.collection_field_type = Object.assign(new FieldType(), { id: 'Row', type: 'Complex', complex_fields: [keep, field('Drop')] });
    const fields = [field('Choice'), collection];
    const row = (id: string, value: string) => new FormGroup({ id: new FormControl(id), value: new FormGroup({ Keep: new FormControl(value), Drop: new FormControl('secret') }) });
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Rows: new FormArray([row('one', 'first'), row('two', 'second')]) }) });

    purger().clearHiddenFields(form, new Wizard([page('current', fields)]), trigger(fields), 'current');

    expect(payload(form)).toEqual({ data: { Choice: 'No', Rows: [
      { id: 'one', value: { Keep: 'first', Drop: null } }, { id: 'two', value: { Keep: 'second', Drop: null } }
    ] } });
  });

  it('ignores an unknown legacy child key while clearing declared children in a retained collection row', () => {
    const keep = field('Keep'); keep.retain_hidden_value = true;
    const collection = hidden(field('Rows', 'Collection'), true);
    collection.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'Row', type: 'Complex', complex_fields: [keep, field('Drop')]
    });
    const fields = [field('Choice'), collection];
    const row = new FormGroup({ id: new FormControl('one'), value: new FormGroup({ Keep: new FormControl('safe'),
      Drop: new FormControl('secret'), LegacyExtra: new FormControl('leave') }) });
    const form = new FormGroup({ data: new FormGroup({ Choice: new FormControl('No'), Rows: new FormArray([row]) }) });

    purger().clearHiddenFields(form, new Wizard([page('current', fields)]), trigger(fields), 'current');

    expect(payload(form)).toEqual({ data: { Choice: 'No', Rows: [
      { id: 'one', value: { Keep: 'safe', Drop: null, LegacyExtra: 'leave' } }
    ] } });
  });

  it('ignores unknown legacy child keys when deleting a complex collection value', () => {
    const known = field('Known');
    const collection = field('Rows', 'Collection');
    collection.field_type.collection_field_type = Object.assign(new FieldType(), {
      id: 'Row', type: 'Complex', complex_fields: [known]
    });
    const rows = new FormArray([new FormGroup({ id: new FormControl('one'), value: new FormGroup({
      Known: new FormControl('remove'), LegacyExtra: new FormControl('preserve')
    }) })]);
    const form = new FormGroup({ Rows: rows });

    purger().deleteFieldValue(form, collection);

    expect(rows.getRawValue()).toEqual([{ id: 'one', value: { Known: null, LegacyExtra: 'preserve' } }]);
  });

  it('clears document controls to a backend-safe null document without erasing an unrelated sibling', () => {
    const form = new FormGroup({ Document: new FormGroup({ document_url: new FormControl('/documents/one'),
      document_binary_url: new FormControl('/documents/one/binary'), document_filename: new FormControl('one.pdf') }), Safe: new FormControl('keep') });

    purger().deleteFieldValue(form, field('Document', 'Document'));

    expect(form.getRawValue()).toEqual({ Document: { document_url: null, document_binary_url: null, document_filename: null }, Safe: 'keep' });
    expect(payload(form)).toEqual({ Document: null, Safe: 'keep' });
  });

  it('clears document collections without deleting controls and removes empty rows from the payload', () => {
    const document = field('Documents', 'Collection');
    document.field_type.collection_field_type = Object.assign(new FieldType(), { id: 'Document', type: 'Document' });
    const row = (id: string) => new FormGroup({ id: new FormControl(id), value: new FormGroup({ document_url: new FormControl('/documents/' + id),
      document_binary_url: new FormControl('/documents/' + id + '/binary'), document_filename: new FormControl(id + '.pdf') }) });
    const documents = new FormArray([row('one'), row('two')]);
    const form = new FormGroup({ Documents: documents, Safe: new FormControl('keep') });

    purger().deleteFieldValue(form, document);

    expect(documents.length).toBe(2);
    expect(documents.getRawValue()).toEqual([
      { id: 'one', value: { document_url: null, document_binary_url: null, document_filename: null } },
      { id: 'two', value: { document_url: null, document_binary_url: null, document_filename: null } }
    ]);
    expect(payload(form)).toEqual({ Safe: 'keep' });
  });

  it('clears primitive and object collection values without changing Angular control shape', () => {
    const collection = field('Rows', 'Collection');
    collection.field_type.collection_field_type = Object.assign(new FieldType(), { id: 'Text', type: 'Text' });
    const rows = new FormArray([new FormGroup({ id: new FormControl('one'), value: new FormControl('remove') })]);
    const choices = new FormArray([new FormControl('A'), new FormControl('B')]);
    const form = new FormGroup({ Rows: rows, Choices: choices, Safe: new FormControl('keep') });

    purger().deleteFieldValue(form, collection);
    purger().deleteFieldValue(form, field('Choices', 'MultiSelectList'));

    expect(rows.getRawValue()).toEqual([{ id: null, value: null }]);
    expect(choices.getRawValue()).toEqual([null, null]);
    expect(payload(form)).toEqual({ Safe: 'keep' });
  });

  it('clears a populated DynamicList value without replacing its control or erasing a safe sibling', () => {
    const selected = { list_items: [{ code: 'court-one', label: 'Court one' }],
      value: { code: 'court-one', label: 'Court one' } };
    const selection = new FormControl({ value: selected, disabled: false });
    const safe = new FormControl('keep');
    const form = new FormGroup({ CourtSelection: selection, Safe: safe });

    purger().deleteFieldValue(form, field('CourtSelection', 'DynamicList'));

    expect(form.get('CourtSelection')).toBe(selection);
    expect(selection.value).toBeNull();
    expect(form.get('Safe')).toBe(safe);
    expect(payload(form)).toEqual({ CourtSelection: null, Safe: 'keep' });
    expect(selected.value).toEqual({ code: 'court-one', label: 'Court one' });
  });

  it('does not erase existing controls when the requested wizard page is missing', () => {
    const safe = field('Safe'), form = new FormGroup({ data: new FormGroup({ Safe: new FormControl('keep') }) });

    expect(() => purger().clearHiddenFields(form, new Wizard([page('current', [safe])]), trigger([safe]), 'missing')).toThrow(/No page for ID/);
    expect(payload(form)).toEqual({ data: { Safe: 'keep' } });
  });

  it('applies nested override visibility and labels while retaining the canonical field and safe sibling', () => {
    const first = sourceField('First'), second = sourceField('Second'), safe = sourceField('Safe');
    first.show_condition = 'Switch="Yes"';
    const parent = sourceField('Address', 'Complex', [first, second, safe]);
    const metadata = Object.assign(new SourceWizardPageField(), { case_field_id: 'Address', order: 7, complex_field_overrides: [
      { complex_field_element_id: 'Address.First', display_context: 'HIDDEN' },
      { complex_field_element_id: 'Address.Second', display_context: 'MANDATORY', label: 'Cyfeiriad', hint_text: 'Rhowch gyfeiriad', show_condition: 'Eligibility="Yes"' }
    ] });

    const sibling = sourceField('CaseReference');
    parent.order = 3;
    sibling.order = 7;
    const siblingMetadata = Object.assign(new SourceWizardPageField(), { case_field_id: sibling.id, order: 3 });
    const mapped = new WizardPageFieldToCaseFieldMapper().mapAll([metadata, siblingMetadata], [sibling, parent]);

    expect(mapped[0]).toBe(parent);
    expect(parent.wizardProps).toBe(metadata);
    expect(parent.order).toBe(7);
    expect(mapped[1]).toBe(sibling);
    expect(sibling.order).toBe(3);
    expect(sibling.wizardProps).toBe(siblingMetadata);
    expect(first.hidden).toBe(true);
    expect(first.show_condition).toBe('Address.Switch="Yes"');
    expect(second.hidden).toBe(false);
    expect(second.display_context).toBe('MANDATORY');
    expect(second.label).toBe('Cyfeiriad');
    expect(second.hint_text).toBe('Rhowch gyfeiriad');
    expect(second.show_condition).toBe('Eligibility="Yes"');
    expect(safe.display_context).toBe('OPTIONAL');
    expect(parent.hidden).not.toBe(true);
  });

  it('temporarily hides an all-hidden nested parent while leaving the visible root sibling available', () => {
    const leaf = sourceField('Reference'), nested = sourceField('Link', 'Complex', [leaf]);
    const parent = sourceField('Details', 'Complex', [nested]), safe = sourceField('Safe');
    const metadata = Object.assign(new SourceWizardPageField(), { case_field_id: 'Details', complex_field_overrides: [
      { complex_field_element_id: 'Details.Link.Reference', display_context: 'HIDDEN' }
    ] });

    new WizardPageFieldToCaseFieldMapper().mapAll([metadata], [parent, safe]);

    expect(leaf.display_context).toBe('HIDDEN');
    expect(nested.display_context).toBe('HIDDEN_TEMP');
    expect(parent.display_context).toBe('HIDDEN_TEMP');
    expect(parent.hidden).toBe(true);
    expect(safe.display_context).toBe('OPTIONAL');
  });

  it('temporarily hides collection parents when every complex item field is hidden', () => {
    const leaf = sourceField('Description'), collection = sourceField('Rows', 'Collection');
    collection.field_type.collection_field_type = Object.assign(new SourceFieldType(), { id: 'Row', type: 'Complex', complex_fields: [leaf] });
    const metadata = Object.assign(new SourceWizardPageField(), { case_field_id: 'Rows', complex_field_overrides: [
      { complex_field_element_id: 'Rows.Description', display_context: 'HIDDEN' }
    ] });

    new WizardPageFieldToCaseFieldMapper().mapAll([metadata], [collection]);

    expect(collection.display_context).toBe('HIDDEN_TEMP');
    expect(collection.hidden).toBe(true);
    expect(leaf.hidden).toBe(true);
  });

  it('rejects a missing override leaf without erasing values in safe sibling fields', () => {
    const child = sourceField('Existing'), parent = sourceField('Details', 'Complex', [child]), safe = sourceField('Safe');
    safe.value = 'keep';
    const metadata = Object.assign(new SourceWizardPageField(), { case_field_id: 'Details', complex_field_overrides: [
      { complex_field_element_id: 'Details.Missing', display_context: 'HIDDEN' }
    ] });

    expect(() => new WizardPageFieldToCaseFieldMapper().mapAll([metadata], [parent, safe])).toThrow(/Cannot find leaf/);
    expect(safe.value).toBe('keep');
    expect(child.display_context).toBe('OPTIONAL');
  });
});

describe('Toolkit array-clearing compatibility', () => {
  it('maps undefined and null array entries to empty objects accepted by the form array', () => {
    expect(purger().mapArrayValuesToNull([undefined, null])).toEqual([{}, {}]);
  });

  it('maps object keys and primitive values to null while preserving the object shape', () => {
    const values = [{ id: '0', value: 'Test' }, 'Test'];
    expect(purger().mapArrayValuesToNull(values)).toEqual([{ id: null, value: null }, null]);
  });

  it('preserves an empty array when mapping hidden values to null', () => {
    const empty: unknown[] = [];
    expect(purger().mapArrayValuesToNull(empty)).toEqual([]);
  });
});
