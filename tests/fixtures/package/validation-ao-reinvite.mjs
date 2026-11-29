import '@angular/compiler';
import assert from 'node:assert/strict';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { checkboxesBeCheckedValidator } from '@hmcts/rpx-xui-core-lib/forms/validation';

const permissionControl = () => new FormControl(/** @type {string | boolean} */ (''));
const inviteForm = new FormGroup({
  firstName: new FormControl('Alex', Validators.required),
  lastName: new FormControl('Example', Validators.required),
  email: new FormControl('alex@example.test', [Validators.email, Validators.required]),
  roles: new FormGroup({
    'pui-case-manager': permissionControl(),
    'pui-user-manager': permissionControl(),
    'pui-organisation-manager': permissionControl(),
    'pui-finance-manager': permissionControl(),
  }, checkboxesBeCheckedValidator()),
});
const roles = inviteForm.controls.roles;

assert.equal(inviteForm.invalid, true);
assert.deepEqual(roles.errors, { requireOneCheckboxToBeChecked: true });
roles.controls['pui-organisation-manager'].setValue(true);
assert.equal(roles.errors, null);
assert.equal(inviteForm.valid, true);
roles.controls['pui-organisation-manager'].setValue(false);
assert.deepEqual(roles.errors, { requireOneCheckboxToBeChecked: true });
assert.equal(inviteForm.invalid, true);
console.log('Packed Core validator preserves nested Approve Org reinvite role behavior');
