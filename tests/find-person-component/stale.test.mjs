import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChangeDetectorRef, Injector } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Subject } from 'rxjs';
import { FindAPersonService, FindPersonComponent, PersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';

const wait = () => new Promise(resolve => setTimeout(resolve, 350));
function setup(t, group = new FormGroup({}), selectedPerson = undefined) {
  const requests = [];
  const service = { findByPersonRole: () => { const request = new Subject(); requests.push(request); return request; } };
  const injector = Injector.create({ providers: [FindPersonComponent, { provide: FindAPersonService, useValue: service }, { provide: ChangeDetectorRef, useValue: { detectChanges() {}, markForCheck() {} } }] });
  const component = injector.get(FindPersonComponent);
  component.domain = PersonRole.ADMIN;
  component.findPersonGroup = group;
  component.selectedPerson = selectedPerson;
  component.ngOnInit();
  t.after(() => { component.ngOnDestroy(); injector.destroy(); });
  return { component, requests };
}
for (const nextInput of ['bob', '', 'bo']) {
  test(`new input ${JSON.stringify(nextInput)} immediately cancels stale lookup`, async t => {
    const { component, requests } = setup(t);
    component.findPersonControl.setValue('alice');
    await wait();
    assert.equal(requests.length, 1);
    component.findPersonControl.setValue(nextInput);
    requests[0].next([{ id: 'old', name: 'Alice', domain: PersonRole.ADMIN }]);
    assert.equal(component.findPersonControl.value, nextInput);
    assert.equal(component.showAutocomplete, false);
    assert.deepEqual(component.filteredOptions, []);
    assert.equal(requests[0].observers.length, 0);
  });
}
test('destroy cancels a pending lookup', async t => {
  const { component, requests } = setup(t);
  component.findPersonControl.setValue('alice');
  await wait();
  assert.equal(requests.length, 1);
  component.ngOnDestroy();
  assert.equal(requests[0].observers.length, 0);
});
test('latest lookup displays the new options and emits the cleared selection after debounce', async t => {
  const { component, requests } = setup(t);
  const selected = [];
  component.personSelected.subscribe(value => selected.push(value));
  component.findPersonControl.setValue('alice');
  await wait();
  component.findPersonControl.setValue('bob');
  requests[0].next([{ id: 'old', name: 'Alice', domain: PersonRole.ADMIN }]);
  await wait();
  assert.equal(requests.length, 2);
  requests[1].next([{ id: 'new', name: 'Bob', domain: PersonRole.ADMIN }]);
  assert.equal(component.showAutocomplete, true);
  assert.deepEqual(component.filteredOptions.map(person => person.id), ['new']);
  assert.deepEqual(selected, [null, null]);
});

test('a failed lookup clears results and a later input still works', async t => {
  const { component, requests } = setup(t);
  component.findPersonControl.setValue('alice');
  await wait();
  requests[0].next([{ id: 'old', name: 'Alice', domain: PersonRole.ADMIN }]);
  assert.deepEqual(component.filteredOptions.map(person => person.id), ['old']);

  component.findPersonControl.setValue('bob');
  await wait();
  assert.equal(requests.length, 2);
  requests[1].error(new Error('synthetic lookup failure'));
  assert.deepEqual(component.filteredOptions, []);
  component.findPersonControl.setValue('carol');
  await wait();
  assert.equal(requests.length, 3);
  requests[2].next([{ id: 'new', name: 'Carol', domain: PersonRole.ADMIN }]);
  assert.deepEqual(component.filteredOptions.map(person => person.id), ['new']);
});

test('an empty lookup clears previous results and a later input still works', async t => {
  const { component, requests } = setup(t);
  component.findPersonControl.setValue('alice');
  await wait();
  requests[0].next([{ id: 'old', name: 'Alice', domain: PersonRole.ADMIN }]);
  assert.deepEqual(component.filteredOptions.map(person => person.id), ['old']);

  component.findPersonControl.setValue('nobody');
  await wait();
  assert.equal(requests.length, 2);
  requests[1].next([]);
  assert.deepEqual(component.filteredOptions, []);

  component.findPersonControl.setValue('bob');
  await wait();
  assert.equal(requests.length, 3);
  requests[2].next([{ id: 'new', name: 'Bob', domain: PersonRole.ADMIN }]);
  assert.deepEqual(component.filteredOptions.map(person => person.id), ['new']);
  assert.equal(component.showAutocomplete, true);
});

test('selection emits a person and sets display text without starting another search', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const { component, requests } = setup(t);
  const selected = [];
  component.personSelected.subscribe(value => selected.push(value));
  component.onSelectionChange(null);
  assert.deepEqual(selected, [null]);
  const person = { id: 'p1', name: 'Person', email: 'person@example.test', domain: PersonRole.ADMIN };
  component.findPersonControl.setValue(person);
  component.onSelectionChange(person);
  t.mock.timers.tick(300);
  assert.deepEqual(selected, [null, person]);
  assert.equal(component.findPersonControl.value, 'Person (person@example.test)');
  assert.equal(requests.length, 0);

  // MC can continue with the previous person as soon as the edited text is non-empty.
  component.findPersonControl.setValue('another');
  assert.deepEqual(selected, [null, person, null]);
  t.mock.timers.tick(299);
  assert.equal(requests.length, 0);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 1);
  assert.deepEqual(selected, [null, person, null]);
  component.findPersonControl.reset();
  requests[0].next([person]);
  assert.equal(requests[0].observed, false);
  assert.deepEqual(component.filteredOptions, []);

  component.onSelectionChange(person);
  component.ngOnDestroy();
  // Generic Filter supplies only the email when it remounts the retained full display.
  const remounted = setup(t, component.findPersonGroup, person.email);
  remounted.component.personSelected.subscribe(value => selected.push(value));
  const retained = remounted.component.findPersonControl;
  assert.equal(retained, component.findPersonControl);
  assert.equal(retained.value, 'Person (person@example.test)');
  retained.disable();
  retained.enable();
  t.mock.timers.tick(300);
  assert.deepEqual(selected, [null, person, null, person]);
  assert.equal(remounted.requests.length, 0);
  retained.reset();
  assert.deepEqual(selected, [null, person, null, person, null]);
});
test('selection during pending debounce cancels search and emits only the selected person', async t => {
  const { component, requests } = setup(t);
  const selected = [];
  component.personSelected.subscribe(value => selected.push(value));
  component.findPersonControl.setValue('alice');
  const person = { id: 'chosen', name: 'Alice', domain: PersonRole.ADMIN };
  component.onSelectionChange(person);
  await wait();
  assert.deepEqual(selected, [person]);
  assert.equal(requests.length, 0);
  assert.equal(component.findPersonControl.value, 'Alice');
});

test('selection during an active lookup closes options and cancels its response', async t => {
  const { component, requests } = setup(t);
  component.findPersonControl.setValue('alice');
  await wait();
  const person = { id: 'chosen', name: 'Alice', domain: PersonRole.ADMIN };
  component.onSelectionChange(person);
  requests[0].next([{ id: 'old', name: 'Alice', domain: PersonRole.ADMIN }]);
  assert.equal(component.showAutocomplete, false);
  assert.deepEqual(component.filteredOptions, []);
  assert.equal(requests[0].observers.length, 0);
});
