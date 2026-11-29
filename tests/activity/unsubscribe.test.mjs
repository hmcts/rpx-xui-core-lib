import '@angular/compiler';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Observable, Subject, UnsubscriptionError } from 'rxjs';
import { Activity, ActivityPollingService } from '@hmcts/rpx-xui-core-lib/case/activity';

function harness(teardown = () => {}) {
  const polls = new Set();
  const backend = {
    isEnabled: true,
    getActivities: (...ids) => new Observable(subscriber => {
      const poll = { ids: ids[0].split(','), subscriber };
      polls.add(poll);
      return () => { polls.delete(poll); teardown(); };
    })
  };
  const zone = { run: fn => fn(), runOutsideAngular: fn => fn() };
  const config = {
    getActivityNexPollRequestMs: () => 1000,
    getActivityRetry: () => 0,
    getActivityBatchCollectionDelayMs: () => 60_000,
    getActivityMaxRequestPerBatch: () => 10
  };
  return { polls, service: new ActivityPollingService(
    /** @type {import('@hmcts/rpx-xui-core-lib/case/activity').ActivityService} */ (/** @type {unknown} */ (backend)),
    /** @type {import('@angular/core').NgZone} */ (/** @type {unknown} */ (zone)),
    /** @type {import('@hmcts/rpx-xui-core-lib/case/notifier').AbstractAppConfig} */ (/** @type {unknown} */ (config))
  ) };
}

test('Activity polling public disposal cancels pending work before its batch is sent', () => {
  const { service, polls } = harness();
  const subject = service.subscribeToActivity('case-a', () => {});
  try {
    subject.unsubscribe();
    service.flushRequests();
    assert.equal(polls.size, 0);
  } finally {
    service.flushRequests();
    service.stopPolling();
  }
});

test('Activity polling public disposal cancels the last active poll without emitting completion', () => {
  const { service, polls } = harness();
  let completions = 0;
  const subject = service.subscribeToActivity('case-a', () => {});
  subject.subscribe({ complete: () => { completions += 1; } });
  service.flushRequests();
  try {
    assert.equal(polls.size, 1);
    assert.ok(subject instanceof Subject);
    subject.unsubscribe();
    assert.equal(polls.size, 0);
    assert.equal(subject.closed, true);
    assert.equal(completions, 0);
    assert.throws(() => subject.next(new Activity()), { name: 'ObjectUnsubscribedError' });
    subject.unsubscribe();
    assert.equal(polls.size, 0);
  } finally { service.stopPolling(); }
});

for (const secondCase of ['case-a', 'case-b']) {
  test(`Activity polling public disposal preserves another row for ${secondCase === 'case-a' ? 'the same case' : 'a different case'}`, () => {
    const { service, polls } = harness();
    const firstValues = [];
    const secondValues = [];
    const first = service.subscribeToActivity('case-a', value => firstValues.push(value));
    const second = service.subscribeToActivity(secondCase, value => secondValues.push(value));
    service.flushRequests();
    try {
      first.unsubscribe();
      assert.equal(polls.size, 1);
      const value = Object.assign(new Activity(), { caseId: secondCase });
      [...polls][0].subscriber.next([value]);
      assert.deepEqual(firstValues, []);
      assert.deepEqual(secondValues, [value]);
      second.unsubscribe();
      assert.equal(polls.size, 0);
    } finally { service.stopPolling(); }
  });
}

test('Activity polling public disposal closes before reentrant transport teardown', () => {
  let subject;
  const closedDuringTeardown = [];
  const { service, polls } = harness(() => {
    closedDuringTeardown.push({ closed: subject.closed, ownerCleanup: Reflect.get(subject, 'ownerCleanup') });
    subject.unsubscribe();
  });
  subject = service.subscribeToActivity('case-a', () => {});
  service.flushRequests();
  try {
    subject.unsubscribe();
    assert.deepEqual(closedDuringTeardown, [{ closed: true, ownerCleanup: undefined }]);
    assert.equal(polls.size, 0);
    assert.equal(service['activeBatches'].size, 0);
  } finally { service.stopPolling(); }
});

test('Activity polling public disposal releases ownership even when transport teardown throws', () => {
  const failure = new Error('synthetic transport teardown failure');
  const { service, polls } = harness(() => { throw failure; });
  const subject = service.subscribeToActivity('case-a', () => {});
  service.flushRequests();
  try {
    assert.throws(() => subject.unsubscribe(), error => error instanceof UnsubscriptionError && error.errors.includes(failure));
    assert.equal(subject.closed, true);
    assert.equal(Reflect.get(subject, 'ownerCleanup'), undefined);
    assert.equal(polls.size, 0);
    assert.equal(service['activeBatches'].size, 0);
    subject.unsubscribe();
  } finally { service.stopPolling(); }
});

for (const terminal of ['complete', 'error']) {
  test(`Activity polling public disposal keeps ${terminal} cleanup single-use before later unsubscribe`, () => {
    let teardowns = 0;
    const { service, polls } = harness(() => { teardowns += 1; });
    const subject = service.subscribeToActivity('case-a', () => {});
    service.flushRequests();
    try {
      assert.equal(typeof Reflect.get(subject, 'ownerCleanup'), 'function');
      if (terminal === 'error') subject.error(new Error('synthetic caller error'));
      else subject.complete();
      assert.equal(Reflect.get(subject, 'ownerCleanup'), undefined);
      subject.unsubscribe();
      assert.equal(teardowns, 1);
      assert.equal(polls.size, 0);
      assert.equal(service['activeBatches'].size, 0);
    } finally { service.stopPolling(); }
  });
}
