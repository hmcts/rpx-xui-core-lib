import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstValueFrom, Subject } from 'rxjs';
import { SelectedCaseComponent, SelectedCaseListComponent, SelectedCaseConfirmComponent } from '@hmcts/rpx-xui-core-lib/case/selected-case';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';

test('selected case stops listening to shared state when destroyed', () => {
  const state = new Subject();
  const component = new SelectedCaseComponent(/** @type {CaseSharingStateService} */ (/** @type {unknown} */ ({ state })));
  component.ngOnInit();
  const initial = [{ caseId: 'one' }];
  state.next(initial);
  assert.equal(component.shareCases, initial);
  component.ngOnDestroy();
  state.next([{ caseId: 'two' }]);
  assert.equal(component.shareCases, initial);
  assert.equal(state.observed, false);
});

for (const Component of [SelectedCaseListComponent, SelectedCaseConfirmComponent]) {
  test(`${Component.name} stops listening to shared state when destroyed`, () => {
    const state = new Subject();
    const component = new Component(/** @type {CaseSharingStateService} */ (/** @type {unknown} */ ({ state })));
    component.ngOnInit();
    const initial = [{ caseId: 'one' }];
    state.next(initial);
    assert.equal(component.shareCases, initial);
    component.ngOnDestroy();
    state.next([{ caseId: 'two' }]);
    assert.equal(component.shareCases, initial);
    assert.equal(state.observed, false);
  });
}

test('selected case actions use the same state and forward emitted changes', async () => {
  const state = new CaseSharingStateService();
  const user = { idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' };
  const selectedCase = { caseId: 'case-one', caseTitle: 'Case', sharedWith: [user] };
  state.setCases([selectedCase]);
  const component = new SelectedCaseComponent(state);
  const list = new SelectedCaseListComponent(state);
  component.ngOnInit();
  list.ngOnInit();
  assert.equal(await firstValueFrom(component.canRemove('case-one', user)), false);
  component.removeUserFromCaseToggleOn = true;
  assert.equal(await firstValueFrom(component.canRemove('case-one', user)), true);
  assert.equal(component.userIdSetter(false, 4), '4');
  /** @type {import('@hmcts/rpx-xui-core-lib/case/sharing').SharedCase[]} */
  let emitted = [];
  component.synchronizeStore.subscribe(value => { emitted = value; });
  component.onRemove(user, selectedCase);
  assert.equal(emitted, list.shareCases);
  assert.deepEqual(emitted[0].pendingUnshares, [user]);
  assert.equal(component.userIdSetter(true, 4), 'pendingShares-4');
  assert.equal(await firstValueFrom(component.canRemove('case-one', user)), false);
  state.setCases(emitted);
  component.onCancel(user, selectedCase);
  assert.deepEqual(list.shareCases[0].pendingUnshares, []);
  component.ngOnDestroy();
  list.ngOnDestroy();
});

test('selected case canCancel allows cancelling a pending share', async () => {
  const state = new CaseSharingStateService();
  const user = { idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' };
  const assigned = { ...user, idamId: 'assigned', email: 'assigned@example.invalid' };
  const other = { ...user, idamId: 'other', email: 'other@example.invalid' };
  state.setCases([{ caseId: 'case-one', caseTitle: 'Case', sharedWith: [assigned], pendingShares: [user], pendingUnshares: [other] }]);
  const component = new SelectedCaseComponent(state);
  component.ngOnInit();
  assert.equal(await firstValueFrom(component.canCancel('case-one', user)), true);
  assert.equal(await firstValueFrom(component.canCancel('case-one', assigned)), false);
  component.ngOnDestroy();
});

test('selected case canCancel allows cancelling a pending unshare', async () => {
  const state = new CaseSharingStateService();
  const user = { idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' };
  const assigned = { ...user, idamId: 'assigned', email: 'assigned@example.invalid' };
  const other = { ...user, idamId: 'other', email: 'other@example.invalid' };
  state.setCases([{ caseId: 'case-one', caseTitle: 'Case', sharedWith: [assigned], pendingUnshares: [user], pendingShares: [other] }]);
  const component = new SelectedCaseComponent(state);
  component.ngOnInit();
  assert.equal(await firstValueFrom(component.canCancel('case-one', user)), true);
  assert.equal(await firstValueFrom(component.canCancel('case-one', assigned)), false);
  component.ngOnDestroy();
});

test('selected case cannot remove a user with a pending unshare when removal is enabled', async () => {
  const state = new CaseSharingStateService();
  const pendingRemoval = { idamId: 'pending-removal', email: 'pending@example.invalid', firstName: 'Pending', lastName: 'Removal' };
  state.setCases([{
    caseId: 'case-one',
    caseTitle: 'Case',
    sharedWith: [pendingRemoval],
    pendingUnshares: [pendingRemoval]
  }]);
  const component = new SelectedCaseComponent(state);
  component.ngOnInit();
  component.removeUserFromCaseToggleOn = true;

  assert.equal(await firstValueFrom(component.canRemove('case-one', pendingRemoval)), false);
  component.ngOnDestroy();
});

test('selected case removal uses the requested case and IDAM identity and respects pending unshares', async () => {
  const state = new CaseSharingStateService();
  const sharedUser = { idamId: 'shared-user', email: 'shared@example.invalid', firstName: 'Shared', lastName: 'User' };
  const sameIdentityDifferentEmail = { ...sharedUser, email: 'updated@example.invalid' };
  const sameEmailDifferentIdentity = { ...sharedUser, idamId: 'different-user' };
  state.setCases([
    { caseId: 'case-available', caseTitle: 'Available', sharedWith: [sharedUser] },
    { caseId: 'case-pending-removal', caseTitle: 'Pending removal', sharedWith: [sharedUser], pendingUnshares: [sharedUser] }
  ]);
  const component = new SelectedCaseComponent(state);
  component.ngOnInit();
  component.removeUserFromCaseToggleOn = true;

  assert.equal(await firstValueFrom(component.canRemove('case-available', sameIdentityDifferentEmail)), true);
  assert.equal(await firstValueFrom(component.canRemove('case-available', sameEmailDifferentIdentity)), false);
  assert.equal(await firstValueFrom(component.canRemove('case-pending-removal', sameIdentityDifferentEmail)), false);
  component.removeUserFromCaseToggleOn = false;
  assert.equal(await firstValueFrom(component.canRemove('case-available', sameIdentityDifferentEmail)), false);

  component.ngOnDestroy();
});

test('selected case cancellation requires the matching IDAM user in that case pending changes', async () => {
  const state = new CaseSharingStateService();
  const pendingUser = { idamId: 'pending-user', email: 'pending@example.invalid', firstName: 'Pending', lastName: 'User' };
  const sameIdentityDifferentEmail = { ...pendingUser, email: 'updated@example.invalid' };
  const sameEmailDifferentIdentity = { ...pendingUser, idamId: 'different-user' };
  state.setCases([
    { caseId: 'case-pending-share', caseTitle: 'Pending share', pendingShares: [pendingUser] },
    { caseId: 'case-pending-unshare', caseTitle: 'Pending unshare', pendingUnshares: [pendingUser] },
    { caseId: 'case-without-pending-change', caseTitle: 'No pending change', sharedWith: [pendingUser] }
  ]);
  const component = new SelectedCaseComponent(state);
  component.ngOnInit();

  assert.equal(await firstValueFrom(component.canCancel('case-pending-share', sameIdentityDifferentEmail)), true);
  assert.equal(await firstValueFrom(component.canCancel('case-pending-unshare', sameIdentityDifferentEmail)), true);
  assert.equal(await firstValueFrom(component.canCancel('case-pending-share', sameEmailDifferentIdentity)), false);
  assert.equal(await firstValueFrom(component.canCancel('case-without-pending-change', pendingUser)), false);

  component.ngOnDestroy();
});

test('selected case shows no-user access information and hides the table for an empty shared-user list', () => {
  const component = new SelectedCaseComponent(new CaseSharingStateService());
  component.sharedCase = { caseId: 'case-one', caseTitle: 'Case', sharedWith: [] };

  assert.equal(component.showNoUsersAccessInfo(), true);
  assert.equal(component.showUserHasAccessInfo(), false);
  assert.equal(component.showUserAccessTable(), false);
});

test('selected case shows no-user access information but keeps the table when all users are pending unshare', () => {
  const user = { idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' };
  const component = new SelectedCaseComponent(new CaseSharingStateService());
  component.sharedCase = { caseId: 'case-one', caseTitle: 'Case', sharedWith: [user], pendingUnshares: [user] };

  assert.equal(component.showNoUsersAccessInfo(), true);
  assert.equal(component.showUserHasAccessInfo(), false);
  assert.equal(component.showUserAccessTable(), true);
});

test('selected case shows has-access information and the table when a shared user remains', () => {
  const user = { idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' };
  const component = new SelectedCaseComponent(new CaseSharingStateService());
  component.sharedCase = { caseId: 'case-one', caseTitle: 'Case', sharedWith: [user] };

  assert.equal(component.showNoUsersAccessInfo(), false);
  assert.equal(component.showUserHasAccessInfo(), true);
  assert.equal(component.showUserAccessTable(), true);
});

test('list forwards selection and confirmation displays pending changes only', () => {
  const state = new CaseSharingStateService();
  const selectedCase = { caseId: 'case-one', caseTitle: 'Case' };
  state.setCases([selectedCase]);
  const list = new SelectedCaseListComponent(state);
  const confirm = new SelectedCaseConfirmComponent(state);
  list.ngOnInit();
  confirm.ngOnInit();
  let unselected;
  list.unselect.subscribe(value => { unselected = value; });
  list.onUnselect(selectedCase);
  assert.equal(unselected, selectedCase);
  assert.equal(list.caseCount, 1);
  assert.equal(list.trackByCaseId(selectedCase), 'case-one');
  let synchronized;
  list.synchronizeStore.subscribe(value => { synchronized = value; });
  Reflect.apply(list.onSynchronizeStore, list, [selectedCase]);
  assert.equal(synchronized, selectedCase);
  const synchronizedCases = [selectedCase];
  list.onSynchronizeStore(synchronizedCases);
  assert.equal(synchronized, synchronizedCases);
  confirm.sharedCase = selectedCase;
  assert.ok(!confirm.showUserAccessBlock());
  confirm.sharedCase = { ...selectedCase, pendingShares: [{ idamId: 'one', email: 'one@example.invalid', firstName: 'One', lastName: 'User' }] };
  assert.equal(confirm.showUserAccessBlock(), true);
  confirm.sharedCase = { ...selectedCase, pendingUnshares: [{ idamId: 'two', email: 'two@example.invalid', firstName: 'Two', lastName: 'User' }] };
  assert.equal(confirm.showUserAccessBlock(), true);
  list.ngOnDestroy();
  confirm.ngOnDestroy();
});
