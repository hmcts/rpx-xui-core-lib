import assert from 'node:assert/strict';
import test from 'node:test';
import { validateFirstAlphaBootstrap } from '../scripts/verify-first-alpha-bootstrap.mjs';

const sourceSha = 'a'.repeat(40);
const artifactSha256 = 'b'.repeat(64);
const counterpartSha256 = 'c'.repeat(64);
const tag = 'v0.1.0-alpha.1';
const profiles = ['core-angular22', 'rpx-xui-webapp', 'rpx-xui-manage-organisations', 'rpx-xui-approve-org', 'mc-api-standalone'];

function fixture() {
  const suite = { completed: true, dirty: false, sourceSha, sourceSnapshot: 'd'.repeat(64), runId: '123', attempt: '1', invocationId: 'invocation' };
  return {
    tag, sourceSha, artifactSha256, runId: '123', attempt: '1',
    record: { schemaVersion: 1, mode: 'first-alpha-bootstrap', decision: 'requested', tag, sourceSha, artifactSha256,
      auditReference: 'EXUI-5327' },
    matrix: { status: 'blocked', candidateWorktreeClean: true, candidateSourceSha: sourceSha, artifactSha256,
      unresolvedDecisions: ['translation-identity'], profiles: profiles.map(id => ({ id,
        hostLockSource: id === 'mc-api-standalone' ? null : 'frozen lock',
        hostLockSha256: id === 'mc-api-standalone' ? null : 'b'.repeat(64),
        hostLockVerified: id !== 'mc-api-standalone', lockedTelemetryVerified: id === 'rpx-xui-webapp' ? true : null,
        baselineNativeStatus: 0, baselineImmutableNativeStatus: 0, nativeStatus: 0, immutableNativeStatus: 0 })) },
    suite,
    packageReport: { package: { ...suite, sha256: artifactSha256, translationCounterpart: { sha256: counterpartSha256 } },
      tests: ['package.translation-counterpart-identity', 'package.angular-22-translation-counterpart-identity',
        'package.translation-counterpart-identity-fault'].map(id => ({ id, status: 'passed' })) },
    angular22: { angular: '22.3.0', candidateSha256: artifactSha256, counterpartSha256,
      manifestSha256: 'e'.repeat(64), lockSha256: 'f'.repeat(64), immutableInstall: true, typeClosure: true, identity: true }
  };
}

test('first-alpha bootstrap accepts the exact blocked-matrix proof and request record', () => {
  assert.doesNotThrow(() => validateFirstAlphaBootstrap(fixture()));
});

/** @type {[string, (value: ReturnType<typeof fixture>) => void][]} */
const invalidCases = [
  ['later version', value => { value.tag = 'v0.1.0-alpha.2'; }],
  ['wrong artifact request', value => { value.record.artifactSha256 = '0'.repeat(64); }],
  ['claimed approval', value => { value.record.decision = 'approved'; }],
  ['missing audit reference', value => { value.record.auditReference = ''; }],
  ['matrix not retained as blocked', value => { value.matrix.status = 'passed'; }],
  ['dirty matrix checkout', value => { value.matrix.candidateWorktreeClean = false; }],
  ['missing unresolved decision evidence', value => { value.matrix.unresolvedDecisions = []; }],
  ['missing profile', value => { value.matrix.profiles.pop(); }],
  ['unverified source lock', value => { value.matrix.profiles[0].hostLockVerified = false; }],
  ['unverified MC telemetry', value => { value.matrix.profiles.find(({ id }) => id === 'rpx-xui-webapp').lockedTelemetryVerified = false; }],
  ['failed baseline resolution', value => { value.matrix.profiles[0].baselineNativeStatus = 1; }],
  ['failed baseline immutable install', value => { value.matrix.profiles[0].baselineImmutableNativeStatus = 1; }],
  ['failed candidate resolution', value => { value.matrix.profiles[0].nativeStatus = 1; }],
  ['missing candidate immutable result', value => { value.matrix.profiles[0].immutableNativeStatus = null; }],
  ['incomplete full suite', value => { value.suite.completed = false; }],
  ['dirty package', value => { value.packageReport.package.dirty = true; }],
  ['unmatched package archive', value => { value.packageReport.package.sha256 = '0'.repeat(64); }],
  ['missing Angular 22 identity check', value => { value.packageReport.tests.splice(1, 1); }],
  ['different Translation archive', value => { value.angular22.counterpartSha256 = '0'.repeat(64); }],
  ['missing immutable replay', value => { value.angular22.immutableInstall = false; }],
  ['missing Angular 22 type closure', value => { value.angular22.typeClosure = false; }],
  ['missing runtime identity', value => { value.angular22.identity = false; }]
];

for (const [name, change] of invalidCases) {
  test(`first-alpha bootstrap rejects ${name}`, () => {
    const value = fixture();
    change(value);
    assert.throws(() => validateFirstAlphaBootstrap(value));
  });
}
