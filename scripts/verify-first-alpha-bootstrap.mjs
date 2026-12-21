import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const hex = /^[a-f0-9]{64}$/;

export function validateFirstAlphaBootstrap({ approval, matrix, suite, packageReport, angular22, artifactSha256, sourceSha, runId, attempt, tag }) {
  assert.equal(tag, 'v0.1.0-alpha.1', 'Bootstrap is limited to the first Core alpha');
  assert.match(sourceSha, /^[a-f0-9]{40}$/);
  assert.match(artifactSha256, hex);
  assert.deepEqual(approval, {
    schemaVersion: 1, mode: 'first-alpha-bootstrap', decision: 'approved', tag, sourceSha, artifactSha256,
    coreOwner: approval.coreOwner, securityOwner: approval.securityOwner,
    translationOwner: approval.translationOwner, auditReference: approval.auditReference
  });
  for (const key of ['coreOwner', 'securityOwner', 'translationOwner', 'auditReference']) {
    assert.ok(typeof approval[key] === 'string' && approval[key].trim(), `Missing ${key} approval reference`);
  }
  assert.equal(matrix.status, 'blocked', 'Bootstrap must retain a blocked current matrix');
  assert.equal(matrix.candidateWorktreeClean, true, 'Matrix must bind to a clean checkout');
  assert.equal(matrix.candidateSourceSha, sourceSha);
  assert.equal(matrix.artifactSha256, artifactSha256);
  assert.deepEqual(matrix.profiles.map(entry => entry.id).sort(),
    ['core', 'core-angular22', 'rpx-xui-webapp', 'rpx-xui-manage-organisations', 'rpx-xui-approve-org', 'mc-api-standalone'].sort());
  for (const profile of matrix.profiles) {
    for (const key of ['baselineNativeStatus', 'baselineImmutableNativeStatus', 'nativeStatus', 'immutableNativeStatus']) {
      assert.equal(profile[key], 0, `${profile.id} ${key} must complete successfully`);
    }
  }
  assert.ok(Array.isArray(matrix.unresolvedDecisions) && matrix.unresolvedDecisions.length > 0,
    'Bootstrap must preserve unresolved current compatibility decisions');
  assert.equal(suite.completed, true);
  assert.equal(suite.dirty, false);
  assert.equal(suite.sourceSha, sourceSha);
  assert.equal(suite.runId, runId);
  assert.equal(suite.attempt, attempt);
  assert.equal(packageReport.package.sha256, artifactSha256);
  for (const key of ['sourceSha', 'sourceSnapshot', 'runId', 'attempt', 'invocationId']) {
    assert.equal(packageReport.package[key], suite[key], `Package/full-suite ${key} mismatch`);
  }
  assert.equal(packageReport.package.dirty, false);
  for (const id of ['package.translation-counterpart-identity', 'package.angular-22-translation-counterpart-identity', 'package.translation-counterpart-identity-fault']) {
    assert.equal(packageReport.tests.filter(test => test.id === id && test.status === 'passed').length, 1, `${id} must pass once`);
  }
  assert.equal(angular22.angular, '22.3.0');
  assert.equal(angular22.candidateSha256, artifactSha256);
  assert.equal(angular22.counterpartSha256, packageReport.package.translationCounterpart.sha256);
  for (const key of ['manifestSha256', 'lockSha256']) assert.match(angular22[key], hex);
  assert.equal(angular22.immutableInstall, true);
  assert.equal(angular22.typeClosure, true);
  assert.equal(angular22.identity, true);
}

async function main() {
  const [approvalPath, candidatePath] = process.argv.slice(2);
  assert.ok(approvalPath && candidatePath, 'Usage: verify-first-alpha-bootstrap.mjs APPROVAL.json CANDIDATE.tgz');
  const external = await realpath(approvalPath);
  assert.ok(!external.startsWith(`${root}/`), 'Approval must be outside the checkout');
  const bytes = await readFile(candidatePath);
  const artifactSha256 = createHash('sha256').update(bytes).digest('hex');
  const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
  const approvalBytes = await readFile(external);
  const approval = JSON.parse(approvalBytes.toString('utf8'));
  const matrix = await read('test-results/compatibility-current/report.json');
  const suite = await read('test-results/lane-provenance/completion.json');
  const packageReport = await read('test-results/package.json');
  const angular22 = await read('test-results/package-evidence/angular-22-counterpart-identity.json');
  validateFirstAlphaBootstrap({ approval, matrix, suite, packageReport, angular22, artifactSha256,
    sourceSha: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID,
    attempt: process.env.GITHUB_RUN_ATTEMPT, tag: process.env.RELEASE_TAG });
  const receipt = { schemaVersion: 1, mode: 'first-alpha-bootstrap', status: 'passed',
    sourceSha: suite.sourceSha, sourceSnapshot: suite.sourceSnapshot, runId: suite.runId,
    attempt: suite.attempt, invocationId: suite.invocationId, artifactSha256,
    approvalSha256: createHash('sha256').update(approvalBytes).digest('hex'),
    matrixStatus: 'blocked', angular22 };
  await writeFile(resolve(root, 'test-results/first-alpha-bootstrap.json'), `${JSON.stringify(receipt, null, 2)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
