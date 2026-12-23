import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChangeDetectorRef, Injector } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { firstValueFrom, of } from 'rxjs';
import { FindAPersonService, FindPersonComponent, PersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';
function setup(t) {
  const judicial = [{ id: 'j1', name: 'Judge One', domain: PersonRole.JUDICIAL }, { id: 'j2', name: 'Judge Two', domain: PersonRole.JUDICIAL }];
  const caseworkers = [{ id: 'c1', name: 'Worker One', domain: PersonRole.ADMIN }];
  const calls = [];
  let result = [];
  const service = { findByPersonRole: (...args) => { calls.push(args); return of(result); } };
  const injector = Injector.create({ providers: [FindPersonComponent, { provide: FindAPersonService, useValue: service }, { provide: ChangeDetectorRef, useValue: { detectChanges() {} } }] });
  t.after(() => injector.destroy());
  return { component: injector.get(FindPersonComponent), calls, judicial, caseworkers, setResult: value => { result = value; } };
}
test('judicial search excludes already selected people and forwards search options', async t => {
  const { component, calls, judicial, setResult } = setup(t);
  setResult([judicial[1]]);
  component.domain = PersonRole.JUDICIAL; component.selectedPersons = [judicial[0]];
  component.services = 'TEST'; component.assignedUser = ['already']; component.userIncluded = true;
  assert.deepEqual(await firstValueFrom(component.filter('Jud')), [judicial[1]]);
  assert.deepEqual(calls, [['Jud', PersonRole.JUDICIAL, [judicial[0]], 'TEST', true, ['already']]]);
});
test('all-role component forwards undefined assigned user and preserves service result order', async t => {
  const { component, calls, setResult } = setup(t);
  const judicial = { id: 'p1', name: 'First Last', email: 'first.last@email.com', domain: PersonRole.JUDICIAL };
  const legalOperations = { id: 'p2', name: 'Second Last', email: 'person@email.com', domain: PersonRole.LEGAL_OPERATIONS };
  const admin = { id: 'p3', name: 'Third Last', email: 'person@email.com', domain: PersonRole.ADMIN };
  const people = [judicial, legalOperations, admin];
  setResult(people);
  component.domain = PersonRole.ALL;
  component.services = 'IA';
  component.userIncluded = false;
  component.assignedUser = undefined;
  assert.deepEqual(await firstValueFrom(component.filter('ast')), people);
  assert.deepEqual(calls, [['ast', PersonRole.ALL, [], 'IA', false, undefined]]);
  component.assignedUser = 'demo-assigned';
  assert.deepEqual(await firstValueFrom(component.filter('ast')), people);
  assert.deepEqual(calls, [
    ['ast', PersonRole.ALL, [], 'IA', false, undefined],
    ['ast', PersonRole.ALL, [], 'IA', false, 'demo-assigned']
  ]);
});
for (const role of [PersonRole.ADMIN, PersonRole.CTSC, PersonRole.LEGAL_OPERATIONS]) {
  test(`${role} domain returns caseworkers`, async t => {
    const { component, caseworkers, setResult } = setup(t); component.domain = role; setResult(caseworkers);
    assert.deepEqual(await firstValueFrom(component.filter('worker')), caseworkers);
  });
}
test('unknown domain and short term return empty results', async t => {
  const { component, calls } = setup(t);
  component.domain = PersonRole.ALL;
  for (const term of ['', 'ab']) {
    assert.deepEqual(await firstValueFrom(component.filter(term)), []);
    assert.deepEqual(calls, [], `Invalid search term ${JSON.stringify(term)} must not reach either lookup`);
  }

  component.domain = /** @type {PersonRole} */ (/** @type {unknown} */ ('not-a-domain'));
  assert.deepEqual(await firstValueFrom(component.filter('worker')), []);
});

test('ENFORCEMENT domain forwards its role to caseworker lookup', async t => {
  const { component, calls, caseworkers, setResult } = setup(t);
  setResult(caseworkers);
  component.domain = PersonRole.ENFORCEMENT;
  component.services = 'IA';
  component.userIncluded = true;
  component.assignedUser = ['already-assigned'];

  assert.deepEqual(await firstValueFrom(component.filter('worker')), caseworkers);
  assert.deepEqual(calls, [['worker', PersonRole.ENFORCEMENT, [], 'IA', true, ['already-assigned']]]);
});
test('display names and field-change event preserve the component contract', t => {
  const { component } = setup(t); let changes = 0;
  component.personFieldChanged.subscribe(() => changes++); component.onInput();
  assert.equal(changes, 1); assert.equal(component.getDisplayName(null), '');
  assert.equal(component.getDisplayName({ id: 'a', name: 'Name', domain: PersonRole.ADMIN }), 'Name');
  assert.equal(component.getDisplayName({ id: 'a', name: 'Name', email: 'a@example.test', domain: PersonRole.ADMIN }), 'Name (a@example.test)');
  assert.equal(component.getDisplayName({ id: 'a', name: 'Name', fullName: 'Judge', email: 'a@example.test', domain: PersonRole.JUDICIAL }), 'Judge (a@example.test)');
});

test('judicial display name uses name and email when fullName is absent', t => {
  const { component } = setup(t);
  assert.equal(component.getDisplayName({
    id: 'j', name: 'First Last', email: 'first.last@email.com', domain: PersonRole.JUDICIAL
  }), 'First Last (first.last@email.com)');
});


test('find-person shared parent group uses one control with duplicate subscriptions', async t => {
  const first = setup(t);
  const second = setup(t);
  const group = new FormGroup({});
  first.component.findPersonGroup = group;
  second.component.findPersonGroup = group;
  const firstSelections = [];
  const secondSelections = [];
  first.component.personSelected.subscribe(value => firstSelections.push(value));
  second.component.personSelected.subscribe(value => secondSelections.push(value));
  first.component.ngOnInit();
  second.component.ngOnInit();
  try {
    const control = group.get('findPersonControl');
    assert.equal(control, first.component.findPersonControl);
    assert.equal(control, second.component.findPersonControl);
    control.setValue('synthetic person');
    await new Promise(resolve => setTimeout(resolve, 350));
    assert.deepEqual(firstSelections, [null]);
    assert.deepEqual(secondSelections, [null]);
    assert.equal(first.calls.length, 1);
    assert.equal(second.calls.length, 1);
  } finally {
    first.component.ngOnDestroy();
    second.component.ngOnDestroy();
  }
});
