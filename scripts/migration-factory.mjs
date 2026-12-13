import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { linkSync, lstatSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContracts } from './check-contracts.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { verifyNativeJUnitReceipts } from './native-junit.mjs';

const core = fileURLToPath(new URL('../', import.meta.url));
const repositories = {
  common: 'rpx-xui-common-lib',
  toolkit: 'ccd-case-ui-toolkit',
  translation: 'rpx-xui-translation',
  node: 'rpx-xui-node-lib',
};
const masterRef = 'refs/heads/master';
const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;
const invocation = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function git(cwd, ...args) {
  return execFileSync('/usr/bin/git', args, {
    cwd, encoding: 'utf8', env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' },
  });
}

function json(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** @param {string} checkout @param {string} from @param {string} to */
export function compareSource(checkout, from, to) {
  assert.ok(sha.test(from) && sha.test(to), 'Expected full source commit IDs');
  assert.equal(realpathSync(git(checkout, 'rev-parse', '--show-toplevel').trim()), realpathSync(checkout), 'Expected source checkout root');
  for (const commit of new Set([from, to])) {
    assert.equal(git(checkout, 'cat-file', '-t', commit).trim(), 'commit', 'Expected a source commit');
  }
  git(checkout, 'merge-base', '--is-ancestor', from, to);
  const bytes = execFileSync('/usr/bin/git', ['diff', '--name-status', '-z', '--find-renames', '--no-ext-diff', '--no-textconv', from, to, '--'], {
    cwd: checkout, env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' },
  });
  const fields = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).split('\0');
  assert.equal(fields.pop(), '', 'Expected a complete NUL-delimited change list');
  const changes = [];
  for (let index = 0; index < fields.length;) {
    const status = fields[index++];
    const path = fields[index++];
    assert.ok(path && /^(?:[ADMTU]|[RC]\d{1,3})$/.test(status), 'Invalid Git change record');
    if (/^[RC]/.test(status)) {
      const newPath = fields[index++];
      assert.ok(newPath, 'Missing Git rename or copy destination');
      changes.push({ status, path: newPath, previousPath: path });
    } else {
      changes.push({ status, path });
    }
  }
  return changes;
}

/** @param {Response} response */
export async function readRemoteMaster(response) {
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new Error('Could not read public master ref');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 16 * 1024) {
      await reader.cancel();
      throw new Error('Remote master ref response exceeds 16 KiB');
    }
    chunks.push(value);
  }
  const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  const commit = result?.object?.sha;
  assert.ok(result?.ref === masterRef && result.object?.type === 'commit' &&
    typeof commit === 'string' && commit.length === 40 && sha.test(commit), 'Expected the remote master commit');
  return commit;
}

/** @param {string} sourceRoot */
async function discover(sourceRoot) {
  const ledgerPath = resolve(core, 'tests/legacy-test-dispositions.json');
  const ledgerBytes = readFileSync(ledgerPath);
  const ledger = JSON.parse(ledgerBytes.toString('utf8'));
  const sources = await Promise.all(Object.entries(repositories).map(async ([key, name]) => {
    const repository = `hmcts/${name}`;
    const baseline = ledger.sources?.[key]?.revision;
    let head;
    try {
      assert.equal(ledger.sources?.[key]?.repository, `https://github.com/${repository}`, 'Ledger source repository differs');
      assert.ok(sha.test(baseline), 'Missing source baseline');
      const response = await fetch(`https://api.github.com/repos/${repository}/git/ref/heads/master`, {
        credentials: 'omit',
        redirect: 'error',
        headers: { 'User-Agent': 'rpx-xui-core-lib-migration-factory', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(30_000),
      });
      head = await readRemoteMaster(response);
      const changes = compareSource(resolve(sourceRoot, name), baseline, head);
      return { repository, branch: 'master', baseline, head, status: head === baseline ? 'unchanged' : 'review-required', changes };
    } catch {
      return { repository, branch: 'master', baseline, head, status: 'blocked', reason: 'Could not verify remote head and complete local commit ancestry and diff' };
    }
  }));
  return {
    status: sources.some(source => source.status === 'blocked') ? 'blocked' : 'observed',
    coreHead: git(core, 'rev-parse', 'HEAD').trim(),
    ledgerSha256: createHash('sha256').update(ledgerBytes).digest('hex'),
    sources,
  };
}

/** @param {unknown} expected */
export function requireExpectedIdentity(expected) {
  assert.ok(expected && typeof expected === 'object', 'Supervisor attempt identity is required');
  const { sourceSha, runId, attempt, invocationId, sourceSnapshot: snapshot, dirty } =
    /** @type {Record<string, unknown>} */ (expected);
  assert.ok(typeof sourceSha === 'string' && sha.test(sourceSha), 'Invalid expected Core commit');
  assert.ok(typeof snapshot === 'string' && digest.test(snapshot), 'Invalid expected Core source snapshot');
  assert.ok(typeof invocationId === 'string' && invocation.test(invocationId), 'Invalid expected invocation ID');
  assert.ok(typeof runId === 'string' && (runId === invocationId || /^\d+$/.test(runId)), 'Invalid expected run ID');
  assert.ok(typeof attempt === 'string' && /^[1-9]\d*$/.test(attempt) && typeof dirty === 'boolean', 'Invalid expected attempt or dirty flag');
  return { sourceSha, runId, attempt, invocationId, sourceSnapshot: snapshot, dirty };
}

/** @param {string} reportRoot @param {unknown} input */
function verifyCore(reportRoot, input) {
  const expected = requireExpectedIdentity(input);
  const actualCandidate = () => ({
    sourceSha: git(core, 'rev-parse', 'HEAD').trim(),
    sourceSnapshot: sourceSnapshot(core),
    dirty: Boolean(git(core, 'status', '--porcelain')),
  });
  for (const [key, actual] of Object.entries(actualCandidate())) {
    assert.equal(actual, expected[key], `Reviewed candidate ${key} differs`);
  }
  const requiredContracts = checkContracts(reportRoot, expected);
  const nativeJUnitLanes = verifyNativeJUnitReceipts(reportRoot, expected, json(resolve(core, 'tests/contracts.json')));
  const packageReport = json(resolve(reportRoot, 'test-results/package.json')).package;
  for (const key of ['sourceSha', 'runId', 'attempt', 'invocationId', 'sourceSnapshot', 'dirty']) {
    assert.equal(packageReport[key], expected[key], `Package report ${key} differs`);
  }
  const tarball = resolve(reportRoot, 'test-results/package-evidence/candidate.tgz');
  assert.equal(realpathSync(tarball), tarball, 'Tarball path must be canonical and cannot use symlinks');
  assert.ok(lstatSync(tarball).isFile(), 'Expected a regular candidate archive');
  const tarballSha256 = createHash('sha256').update(readFileSync(tarball)).digest('hex');
  assert.equal(tarballSha256, packageReport.sha256, 'Candidate archive differs');
  for (const [key, actual] of Object.entries(actualCandidate())) {
    assert.equal(actual, expected[key], `Reviewed candidate ${key} changed during verification`);
  }
  return { status: 'verified', scope: 'Core evidence under reviewed local policy', expected, requiredContracts, nativeJUnitLanes, tarball, tarballSha256 };
}

/** @param {string[]} args */
async function run([action, directory, third, fourth, ...extra]) {
  const valid = !extra.length && directory && third &&
    (action === 'discover' && !fourth || action === 'verify-core' && fourth);
  if (!valid) {
    throw new Error('Usage: migration-factory.mjs discover <source-checkouts> <new-receipt> or verify-core <report-root> <expected-identity> <new-receipt>');
  }
  const requestedOutput = resolve(fourth ?? third);
  const parent = realpathSync(dirname(requestedOutput));
  const output = resolve(parent, basename(requestedOutput));
  const fromCore = relative(realpathSync(core), output);
  assert.ok(isAbsolute(fromCore) || fromCore.startsWith(`..${sep}`), 'Keep receipts outside the Core checkout');
  assert.ok(!lstatExists(output), 'Receipt already exists. Use a new attempt path');
  const header = { schemaVersion: 1, mode: 'shadow', action, startedAt: new Date().toISOString() };
  let result;
  try {
    result = action === 'discover' ? await discover(realpathSync(directory)) : verifyCore(realpathSync(directory), json(third));
  } catch (error) {
    result = { status: 'blocked', reason: error.message };
  }
  const pending = resolve(parent, `.migration-receipt-${randomUUID()}.tmp`);
  try {
    writeFileSync(pending, JSON.stringify({ ...header, ...result, finishedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
    linkSync(pending, output);
  } finally {
    rmSync(pending, { force: true });
  }
  console.log(`Migration factory ${action}: ${result.status}. Receipt: ${output}`);
  if (result.status === 'blocked') process.exitCode = 1;
}

/** @param {string} path */
function lstatExists(path) {
  return Boolean(lstatSync(path, { throwIfNoEntry: false }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await run(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
