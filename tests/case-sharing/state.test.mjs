import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Injector, InjectionToken } from '@angular/core';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';
const person = { email: 'synthetic@example.invalid', firstName: 'Synthetic', lastName: 'User', idamId: 'synthetic-id' };
/** @param {string} id @param {Partial<import('@hmcts/rpx-xui-core-lib/case/sharing').SharedCase> & {ignored?: string}} [extra] */
const base = (id, extra = {}) => ({ caseId: id, caseTitle: 'Synthetic', ...extra });

test('case sharing projects public fields and preserves legacy nested references', () => {
  const service = new CaseSharingStateService(); const events = []; const subscription = service.state.subscribe(value => events.push(value));
  const sharedWith = [person];
  const original = base('one', { sharedWith, ignored: 'discarded' });
  service.setCases([original]);
  const stored = service.getCases()[0];
  assert.equal(events.length, 2);
  assert.notEqual(stored, original);
  assert.equal(stored.sharedWith, sharedWith);
  assert.deepEqual(stored.sharedWith, [person]);
  assert.equal('ignored' in stored, false);
  subscription.unsubscribe();
});

test('case sharing updates current state eagerly and does not require a host echo', () => {
  const service = new CaseSharingStateService();
  service.setCases([base('one'), base('two')]);
  const events = [];
  const subscription = service.state.subscribe(value => events.push(value));
  const first = service.requestShare(person);
  assert.equal(events.length, 2);
  assert.equal(events[1], first);
  assert.deepEqual(first.map(item => item.pendingShares), [[person], [person]]);
  assert.equal(service.getCases(), first);
  assert.deepEqual(service.getCases()[0].pendingShares, [person]);

  const anotherPerson = { ...person, email: 'another@example.invalid', idamId: 'another-id' };
  const second = service.requestShare(anotherPerson);
  assert.equal(events.length, 3);
  assert.equal(events[2], second);
  assert.deepEqual(second.map(item => item.pendingShares), [[person, anotherPerson], [person, anotherPerson]]);
  assert.equal(service.getCases(), second);
  subscription.unsubscribe();
});

test('case sharing deduplicates repeated pending recipients and requests removal for existing access', () => {
  const service = new CaseSharingStateService();
  const existingUser = { ...person, email: 'follow-up@example.test' };
  const addedUser = { ...person, idamId: 'follow-up-share-user', email: 'share-user@example.test' };
  service.setCases([base('FOLLOW-001', { sharedWith: [existingUser], pendingShares: [], pendingUnshares: [] })]);

  service.requestShare(addedUser);
  service.requestShare(addedUser);

  assert.deepEqual(service.getCases()[0].pendingShares, [addedUser]);
  service.requestUnshare(existingUser);
  assert.deepEqual(service.getCases()[0].pendingShares, [addedUser]);
  assert.deepEqual(service.getCases()[0].pendingUnshares, [existingUser]);
});

test('case sharing unshares and cancels only the selected case', () => {
  const service = new CaseSharingStateService(); service.setCases([base('one',{sharedWith:[person]}),base('two',{sharedWith:[person]})]);
  const changed = service.requestUnshare(person,'one'); assert.deepEqual(changed[0].pendingUnshares,[person]); assert.equal(changed[1].pendingUnshares,undefined);
  service.setCases(changed); /** @type {import('@hmcts/rpx-xui-core-lib/case/sharing').SharedCase[][]} */ const emissions = []; const sub=service.state.subscribe(value=>emissions.push(value)); service.requestCancel('one',person); const latest = emissions.at(-1); assert.ok(latest); assert.deepEqual(latest[0].pendingUnshares,[]); assert.equal(latest[1].pendingUnshares,undefined);sub.unsubscribe();
});

test('case sharing removes a case only when more than one exists', () => {
  const service = new CaseSharingStateService();
  service.setCases([base('one'), base('two')]);
  service.removeCase('one');
  assert.deepEqual(service.getCases().map(item => item.caseId), ['two']);
  service.removeCase('two');
  assert.deepEqual(service.getCases().map(item => item.caseId), ['two']);
});

test('case sharing DI supports one instance with a synthetic alias', t => {
  const token=new InjectionToken('synthetic-sharing-token');const root=Injector.create({providers:[CaseSharingStateService,{provide:token,useExisting:CaseSharingStateService}]});const child=Injector.create({parent:root,providers:[]});t.after(()=>{child.destroy();root.destroy()});assert.equal(root.get(token),child.get(CaseSharingStateService));
});

test('case sharing removal emits a new array and ignores a missing case id', () => {
  const service = new CaseSharingStateService(); const events = []; const sub = service.state.subscribe(value => events.push(value));
  service.setCases([base('one'), base('two')]);
  const prior = service.getCases();
  service.removeCase('one');
  const current = service.getCases();
  assert.notEqual(current, prior);
  assert.equal(events.length, 3);
  assert.deepEqual(prior.map(item => item.caseId), ['one', 'two']);
  assert.deepEqual(current.map(item => item.caseId), ['two']);
  service.removeCase('missing');
  assert.equal(service.getCases(), current);
  assert.equal(events.length, 3);
  sub.unsubscribe();
});

test('case sharing pending additions and access use email while unshare uses user id', () => {
  const service = new CaseSharingStateService(); const differentEmail = {...person,email:'other@example.invalid'};
  service.setCases([base('one',{sharedWith:[person]})]);
  assert.equal(service.userHasAccess(service.getCases()[0],differentEmail),false);
  assert.deepEqual(service.requestUnshare(differentEmail,'one')[0].pendingUnshares,[differentEmail]);
  assert.deepEqual(service.requestUnshare(differentEmail)[0].pendingUnshares, [person]);
  service.requestCancel('one', person);
  assert.deepEqual(service.getCases()[0].pendingUnshares, []);
});


test('case sharing removes a pending share by user id only for the requested case', () => {
  const service = new CaseSharingStateService();
  const changedEmail = { ...person, email: 'other@example.invalid' };
  service.setCases([base('one', { pendingShares: [person] }), base('two', { pendingShares: [person] })]);
  const result = service.requestUnshare(changedEmail, 'one');
  assert.deepEqual(result[0].pendingShares, []);
  assert.deepEqual(result[1].pendingShares, [person]);
});

test('case sharing cancels pending unshare by email and emits the updated state', () => {
  const service = new CaseSharingStateService();
  service.setCases([base('one', { pendingUnshares: [person] })]);
  const events = [];
  const subscription = service.state.subscribe(value => events.push(value));
  service.requestCancel('one', person);
  assert.equal(events.length, 2);
  assert.deepEqual(events[1][0].pendingUnshares, []);
  subscription.unsubscribe();
});

test('case sharing requests unshare from every case when case id is omitted', () => {
  const service = new CaseSharingStateService();
  service.setCases([base('one', { sharedWith: [person] }), base('two', { sharedWith: [person] })]);

  const result = service.requestUnshare(person);

  assert.deepEqual(result.map(item => item.pendingUnshares), [[person], [person]]);
  assert.deepEqual(result.map(item => item.caseId), ['one', 'two']);
  assert.equal(service.getCases(), result);

  const first = { ...person, caseRoles: 'first-role' };
  const second = { ...person, email: 'updated@example.invalid', caseRoles: 'second-role' };
  const other = { ...person, idamId: 'other', email: 'other@example.invalid' };
  service.setCases([base('one', { sharedWith: [first] }), base('two', { sharedWith: [other, second] })]);

  const removals = service.requestUnshare(first);
  assert.deepEqual(removals.map(item => item.pendingUnshares), [[first], [second]]);
  assert.deepEqual(service.requestUnshare(first).map(item => item.pendingUnshares), [[first], [second]]);
  service.requestCancel('two', second);
  assert.deepEqual(service.getCases().map(item => item.pendingUnshares), [[first], []]);

  service.setCases([base('two', { sharedWith: [second, other], pendingUnshares: [first, other, second] })]);
  assert.deepEqual(service.requestUnshare(first)[0].pendingUnshares, [second, other]);
  service.requestCancel('two', second);
  assert.deepEqual(service.getCases()[0].pendingUnshares, [other]);

  const missingId = { ...first, idamId: ' ' };
  const otherMissingId = { ...second, idamId: ' ' };
  service.setCases([base('one', { sharedWith: [otherMissingId] })]);
  assert.deepEqual(service.requestUnshare(missingId)[0].pendingUnshares, [missingId]);
});

test('case sharing undoes a pending share across every case without changing unrelated user decisions', () => {
  const other = { ...person, email: 'other@example.invalid', idamId: 'other-id' };
  const service = new CaseSharingStateService();
  service.setCases([
    base('one', { sharedWith: [other], pendingShares: [person, other], pendingUnshares: [other] }),
    base('two', { sharedWith: [other], pendingShares: [person, other], pendingUnshares: [other] })
  ]);
  const before = service.getCases();
  const emissions = [];
  const subscription = service.state.subscribe(value => emissions.push(value));

  const result = service.requestUnshare(person);

  assert.deepEqual(result.map(item => item.pendingShares), [[other], [other]]);
  assert.deepEqual(result.map(item => item.pendingUnshares), [[other], [other]]);
  assert.deepEqual(result.map(item => item.sharedWith), [[other], [other]]);
  assert.deepEqual(result.map(item => item.caseId), ['one', 'two']);
  assert.deepEqual(before.map(item => item.pendingShares), [[person, other], [person, other]]);
  assert.equal(service.getCases(), result);
  assert.equal(emissions.length, 2);
  assert.equal(emissions[1], result);
  subscription.unsubscribe();
});
