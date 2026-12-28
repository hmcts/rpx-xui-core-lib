import '@angular/compiler';
import assert from 'node:assert/strict';
import {
  CaseFieldBuilder, TestRouteSnapshotBuilder, aCaseField, caseMessagesMockData, createACL,
  createCaseEventTrigger, createCaseField, createComplexFieldOverride, createFieldType,
  createFixedListFieldType, createHiddenComplexFieldOverride, createMultiSelectListFieldType,
  createWizardPage, createWizardPageField, newCaseField, textFieldType
} from '@hmcts/rpx-xui-core-lib/case/testing';
import { CaseEventTrigger, CaseField, ComplexFieldOverride, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AMRoleSuffix, RoleCategory, RoleKeyword } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RoleCategory as CurrentUserRoleCategory } from '@hmcts/rpx-xui-core-lib/case/current-user';

assert.strictEqual(RoleCategory, CurrentUserRoleCategory);
assert.deepEqual(RoleCategory, {
  JUDICIAL: 'JUDICIAL', LEGAL_OPERATIONS: 'LEGAL_OPERATIONS', ADMIN: 'ADMIN', CTSC: 'CTSC',
  PROFESSIONAL: 'PROFESSIONAL', CITIZEN: 'CITIZEN', ENFORCEMENT: 'ENFORCEMENT'
});
assert.deepEqual(AMRoleSuffix, {
  JUDICIARY: 'judiciary', ADMIN: 'admin', PROFESSIONAL: 'professional', LEGAL_OPERATIONS: 'legal-ops',
  CITIZEN: 'citizen', CTSC: 'ctsc', ENFORCEMENT: 'enforcement'
});
assert.deepEqual(RoleKeyword, {
  JUDGE: 'judge', ADMIN: 'admin', SOLICITOR: 'solicitor', CITIZEN: 'citizen', CTSC: 'ctsc',
  CASEWORKER: 'caseworker', ENFORCEMENT: 'enforcement'
});

const acl = createACL('caseworker', false, true, false, true);
assert.deepEqual(acl, { role: 'caseworker', create: false, read: true, update: false, delete: true });
const fieldType = createFieldType('Text', 'Text');
assert.deepEqual(textFieldType(), { id: 'Text', type: 'Text', complex_fields: [] });
assert.deepEqual(fieldType, { ...textFieldType(), collection_field_type: undefined });
const field = createCaseField('name', 'Name', 'Enter name', fieldType, 'MANDATORY', 2, 'enabled="yes"', [acl], true);
assert.ok(field instanceof CaseField);
assert.deepEqual([field.id, field.label, field.hint_text, field.field_type, field.display_context, field.order, field.hidden],
  ['name', 'Name', 'Enter name', fieldType, 'MANDATORY', 2, true]);
assert.deepEqual(field.acls, [acl]);
const builder = newCaseField('other', 'Other', 'Hint', fieldType, 'OPTIONAL');
assert.ok(builder instanceof CaseFieldBuilder);
assert.deepEqual(builder.withValue(false).build().value, false);
const listBuilder = newCaseField('list', 'List', 'Hint', createFieldType('DynamicList', 'DynamicList'), 'OPTIONAL');
assert.deepEqual(listBuilder.withListValue(['item']).build().list_items, ['item']);
assert.deepEqual(createFixedListFieldType('choice', [{ code: 'a', label: 'A' }]),
  { id: 'FixedList-choice', type: 'FixedList', fixed_list_items: [{ code: 'a', label: 'A' }] });
assert.deepEqual(createMultiSelectListFieldType('choice'),
  { id: 'MultiSelectList-choice', type: 'MultiSelectList', fixed_list_items: [] });
assert.equal(aCaseField('flag', 'Flag', 'YesOrNo', 'OPTIONAL', 0, [], true, false).retain_hidden_value, true);

const override = createComplexFieldOverride('address', 0, 'MANDATORY', 'Address', 'Hint', 'enabled="yes"');
assert.ok(override instanceof ComplexFieldOverride);
assert.deepEqual([override.complex_field_element_id, override.display_context, override.label, override.hint_text, override.show_condition],
  ['address', 'MANDATORY', 'Address', 'Hint', 'enabled="yes"']);
const hidden = createHiddenComplexFieldOverride('address');
assert.ok(hidden instanceof ComplexFieldOverride);
assert.equal(hidden.display_context, 'HIDDEN');
const wizardField = createWizardPageField('name', 1, 2, [override]);
assert.ok(wizardField instanceof WizardPageField);
assert.deepEqual(wizardField.complex_field_overrides, [override]);
const fields = [field];
const page = createWizardPage('details', 'Details', 1, [wizardField], fields, 'enabled="yes"');
assert.ok(page instanceof WizardPage);
assert.equal(page.case_fields, fields);
const trigger = createCaseEventTrigger('create', 'Create', '123', true, fields, [page], true);
assert.ok(trigger instanceof CaseEventTrigger);
assert.equal(trigger.case_fields, fields);
assert.equal(trigger.wizard_pages[0], page);
assert.deepEqual([trigger.id, trigger.case_id, trigger.show_summary, trigger.can_save_draft, trigger.event_token],
  ['create', '123', true, true, 'test-token']);
const defaultTrigger = createCaseEventTrigger('create', 'Create', '123', false, []);
assert.deepEqual(defaultTrigger.wizard_pages, []);
assert.equal(defaultTrigger.can_save_draft, false);

const parent = new TestRouteSnapshotBuilder().withParams({ parent: '1' }).build();
const route = new TestRouteSnapshotBuilder().withParent(parent).withParams({ caseId: '123' }).withData({ case: trigger }).build();
assert.equal(route.parent, parent);
assert.deepEqual(route.params, { caseId: '123' });
assert.equal(route.data.case, trigger);
assert.ok(caseMessagesMockData.length > 0);
assert.ok(caseMessagesMockData.every(group => Array.isArray(group.caseMessages)));
console.log('PASS Toolkit test-support values preserve canonical constructor identity, defaults and caller-supplied values');
