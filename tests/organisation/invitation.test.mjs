import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InviteUserFormComponent, InviteUserPermissionComponent } from '@hmcts/rpx-xui-core-lib/ui/invitation';

test('invitation form defaults missing errors and emits a submit event', () => {
  const component = new InviteUserFormComponent();
  component.errorMessages = undefined;
  assert.deepEqual(component.isInvalid, {});
  component.errorMessages = null;
  assert.deepEqual(component.isInvalid, {});
  const submissions = [];
  component.submitForm.subscribe(value => submissions.push(value));
  const emittedArguments = [];
  const emit = component.submitForm.emit.bind(component.submitForm);
  component.submitForm.emit = (...args) => {
    emittedArguments.push(args);
    emit(...args);
  };
  component.onSubmit();
  assert.deepEqual(emittedArguments, [[]]);
  assert.deepEqual(submissions, [undefined]);
});

test('invitation permissions retain legacy default flags', () => {
  const component = new InviteUserPermissionComponent();
  assert.deepEqual([component.isPuiCaseManager, component.isPuiUserManager, component.isPuiOrganisationManager, component.isPuiFinanceManager], [false, false, false, false]);
});
