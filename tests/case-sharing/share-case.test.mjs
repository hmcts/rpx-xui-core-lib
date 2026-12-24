import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { ShareCaseComponent, ShareCaseConfirmComponent, UserSelectComponent } from '@hmcts/rpx-xui-core-lib/case/share-case';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';

test('sharing supplies a label when the consumer does not provide one', () => {
  const component = new ShareCaseComponent(new CaseSharingStateService(), /** @type {never} */ ({}));
  assert.equal(component.addUserLabel, 'Find a person');
});

for (const { name, create } of [
  {
    name: ShareCaseComponent.name,
    create: () => new ShareCaseComponent(new CaseSharingStateService(), /** @type {never} */ ({}))
  },
  {
    name: ShareCaseConfirmComponent.name,
    create: () => new ShareCaseConfirmComponent(new CaseSharingStateService())
  }
]) {
  test(`${name} releases the host state subscription`, () => {
    const host = new BehaviorSubject([{ caseId: 'one', caseTitle: 'Case' }]);
    const component = create();
    component.shareCases$ = host;
    component.ngOnInit();
    assert.equal(host.observed, true);
    component.ngOnDestroy();
    assert.equal(host.observed, false);
  });
}

test('continue validation reads current state without keeping subscriptions', () => {
  const state = new CaseSharingStateService();
  const component = new ShareCaseComponent(state, /** @type {never} */ ({}));
  component.shareCases$ = new BehaviorSubject([{ caseId: 'one', caseTitle: 'Case' }]);
  component.ngOnInit();
  const observed = new BehaviorSubject([{ caseId: 'one', caseTitle: 'Case', pendingShares: [{ idamId: 'user', firstName: 'A', lastName: 'B', email: 'a@example.invalid' }] }]);
  component.shareCases$ = observed;
  component.setContinueAllowed();
  assert.equal(component.continueAllowed, true);
  assert.equal(observed.observed, false);
  observed.next([{ caseId: 'one', caseTitle: 'Case', pendingShares: [] }]);
  component.setContinueAllowed();
  assert.equal(component.continueAllowed, false);
  assert.equal(observed.observed, false);
  component.ngOnDestroy();
});

test('continue is blocked when every case has zero remaining assignees', () => {
  const state = new CaseSharingStateService();
  const component = new ShareCaseComponent(state, /** @type {never} */ ({}));
  component.shareCases$ = new BehaviorSubject([{ caseId: 'one', caseTitle: 'Case', sharedWith: [], pendingShares: [], pendingUnshares: [] }]);
  component.ngOnInit();
  component.setContinueAllowed();
  assert.equal(component.continueAllowed, false);
  component.ngOnDestroy();
});

test('case deselection clears validation and emits the removed case while retaining the others', () => {
  const state = new CaseSharingStateService();
  const firstCase = { caseId: 'one', caseTitle: 'First case' };
  const removedCase = { caseId: 'two', caseTitle: 'Second case' };
  const component = new ShareCaseComponent(state, /** @type {never} */ ({}));
  component.shareCases$ = new BehaviorSubject([firstCase, removedCase]);
  component.ngOnInit();
  component.validationErrors = [{ id: 'cases', message: 'old error' }];
  component.shareCaseErrorMessage = undefined;
  /** @type {import('@hmcts/rpx-xui-core-lib/case/sharing').SharedCase[]} */
  const unselected = [];
  component.unselect.subscribe(value => unselected.push(value));

  component.onUnselect(removedCase);

  assert.deepEqual(component.validationErrors, []);
  assert.equal(component.shareCaseErrorMessage, undefined);
  assert.deepEqual(unselected, [removedCase]);
  assert.deepEqual(state.getCases().map(({ caseId, caseTitle }) => ({ caseId, caseTitle })), [firstCase]);
  component.ngOnDestroy();
});

test('assigned users include current and pending users once per IDAM identity', () => {
  const current = { idamId: 'current', firstName: 'Current', lastName: 'User', email: 'current@example.invalid' };
  const pending = { idamId: 'pending', firstName: 'Pending', lastName: 'User', email: 'pending@example.invalid' };
  const component = new ShareCaseComponent(new CaseSharingStateService(), /** @type {never} */ ({}));

  component.getAssignedUsers([
    { caseId: 'one', caseTitle: 'First case', sharedWith: [current], pendingShares: [pending] },
    {
      caseId: 'two',
      caseTitle: 'Second case',
      sharedWith: [
        { idamId: 'current', firstName: 'Duplicate', lastName: 'User', email: 'duplicate@example.invalid' },
        { idamId: 'another-current', firstName: 'Another', lastName: 'Current', email: 'another@example.invalid' }
      ],
      pendingShares: [{ idamId: 'pending', firstName: 'Duplicate', lastName: 'User', email: 'duplicate@example.invalid' }]
    }
  ]);

  assert.deepEqual(component.assignedUsers.map(user => user.idamId), ['current', 'pending', 'another-current']);
  assert.equal(component.assignedUsers[0], current);
});

test('initial assigned users include cases with current shares and ignore pending-only cases', () => {
  const current = { idamId: 'current', firstName: 'Current', lastName: 'User', email: 'current@example.invalid' };
  const pendingOnSharedCase = { idamId: 'pending-shared', firstName: 'Pending', lastName: 'Shared', email: 'pending@example.invalid' };
  const pendingOnly = { idamId: 'pending-only', firstName: 'Pending', lastName: 'Only', email: 'pending-only@example.invalid' };
  const component = new ShareCaseComponent(new CaseSharingStateService(), /** @type {never} */ ({}));
  component.shareCases$ = new BehaviorSubject([
    { caseId: 'one', caseTitle: 'Shared case', sharedWith: [current], pendingShares: [pendingOnSharedCase] },
    { caseId: 'two', caseTitle: 'Pending-only case', sharedWith: [], pendingShares: [pendingOnly] }
  ]);

  component.ngOnInit();

  assert.deepEqual(component.assignedUsers.map(user => user.idamId), ['current', 'pending-shared']);
  component.ngOnDestroy();
});

test('adding a user refreshes assigned-user choices from the synchronized cases', () => {
  const existing = { idamId: 'existing', firstName: 'Existing', lastName: 'User', email: 'existing@example.invalid' };
  const added = { idamId: 'added', firstName: 'Added', lastName: 'User', email: 'added@example.invalid' };
  const state = new CaseSharingStateService();
  const component = new ShareCaseComponent(state, /** @type {never} */ ({}));
  component.shareCases$ = new BehaviorSubject([{ caseId: 'one', caseTitle: 'Case', sharedWith: [existing], pendingShares: [], pendingUnshares: [] }]);
  component.ngOnInit();
  component.onSelectedUser(added);
  component.addUser();
  assert.deepEqual(component.assignedUsers.map(user => user.idamId), ['existing', 'added']);
  component.ngOnDestroy();
});

test('removing a user without a selection does not request or emit a state change', () => {
  const state = new CaseSharingStateService();
  let requests = 0;
  const requestUnshare = state.requestUnshare.bind(state);
  state.requestUnshare = user => {
    requests++;
    return requestUnshare(user);
  };
  const component = new ShareCaseComponent(state, /** @type {never} */ ({}));
  const synchronizations = [];
  component.synchronizeStore.subscribe(cases => synchronizations.push(cases));

  component.removeUser();

  assert.equal(requests, 0);
  assert.deepEqual(synchronizations, []);
  component.ngOnDestroy();
});

test('user select displays a full name and email label', () => {
  const user = { idamId: '111111', firstName: 'Geddy', lastName: 'Lee', email: 'g.lee@rush.band' };
  const component = new UserSelectComponent();
  component.users = [user];
  component.ngOnInit();

  assert.equal(component.displayValue(user), 'Geddy Lee - g.lee@rush.band');
  component.ngOnDestroy();
});

test('user select filters one matching name and clears an empty query', () => {
  const users = [
    { idamId: '111111', firstName: 'Geddy', lastName: 'Lee', email: 'g.lee@rush.band' },
    { idamId: '222222', firstName: 'Alex', lastName: 'Lifeson', email: 'a.lifeson@rush.band' },
    { idamId: '333333', firstName: 'Neil', lastName: 'Peart', email: 'n.peart@rush.band' },
  ];
  const component = new UserSelectComponent();
  component.users = users;
  component.ngOnInit();
  const emissions = [];
  const subscription = component.filteredUsers.subscribe(value => emissions.push(value));

  component.control.setValue('');
  assert.deepEqual(emissions, [[]]);
  component.control.setValue('neil');
  assert.deepEqual(emissions, [[], [users[2]]]);
  component.control.setValue('');
  assert.deepEqual(emissions, [[], [users[2]], []]);

  subscription.unsubscribe();
  component.ngOnDestroy();
});

test('user selection stops emitting when the component is destroyed', () => {
  const component = new UserSelectComponent();
  const selected = [];
  component.selected.subscribe(value => selected.push(value));
  component.ngOnInit();
  component.control.setValue('first');
  assert.deepEqual(selected, [null]);
  component.ngOnDestroy();
  component.control.setValue('second');
  assert.deepEqual(selected, [null]);
});

test('user lookup tolerates a user list that has not loaded yet', async () => {
  const component = new UserSelectComponent();
  component.users = /** @type {never} */ (null);
  component.ngOnInit();
  const result = firstValueFrom(component.filteredUsers);
  component.control.setValue('Sam');
  assert.deepEqual(await result, []);
  component.users = [{ idamId: 'two', firstName: 'Sam', lastName: 'Example', email: 'sam@example.invalid' }];
  const loadedResult = firstValueFrom(component.filteredUsers);
  component.control.setValue('Sam');
  assert.deepEqual(await loadedResult, component.users);
  component.ngOnDestroy();
});

test('user lookup refreshes the current query when users arrive', () => {
  const component = new UserSelectComponent();
  component.users = /** @type {never} */ (null);
  component.ngOnInit();
  /** @type {Array<import('@hmcts/rpx-xui-core-lib/case/sharing').UserDetails[]>} */
  const results = [];
  const subscription = component.filteredUsers.subscribe(value => results.push(value));
  component.control.setValue('Sam');
  assert.deepEqual(results, [[]]);
  const user = { idamId: 'two', firstName: 'Sam', lastName: 'Example', email: 'sam@example.invalid' };
  component.users = [user];
  assert.deepEqual(results, [[], [user]]);
  subscription.unsubscribe();
  component.ngOnDestroy();
});
