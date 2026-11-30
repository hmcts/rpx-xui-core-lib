import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { currentIdentity } from '../../scripts/evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';
import { withEvidenceRunLock } from '../../scripts/evidence-run-lock.mjs';
import { engines, requiredTitles, verifyMatrixReport } from './contracts.mjs';

const engine = process.argv[2];
assert(process.argv.length === 3 && engines.includes(engine), 'Usage: node tests/scheduled-browser/run.mjs chromium|firefox|webkit');
assert.equal(process.version, 'v24.22.2', 'Scheduled assurance requires Node24.22.2');
const root = process.cwd();
withEvidenceRunLock(root, () => {
  const sourceSnapshot = requireBuiltSourceSnapshot(root);
  const identity = { ...currentIdentity(root), sourceSnapshot, matrixInvocationId: randomUUID() };
  const directory = resolve(root, 'test-results/scheduled-browser', engine);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const contracts = JSON.parse(readFileSync(resolve(root, 'tests/contracts.json'), 'utf8'));
  const receipts = [];
  for (const repeated of [false, true]) {
    const output = resolve(directory, repeated ? 'repeat' : 'functional');
    mkdirSync(output, { recursive: true });
    const env = { ...process.env, CORE_MATRIX_ENGINE: engine, CORE_MATRIX_INVOCATION_ID: identity.matrixInvocationId, CORE_MATRIX_REPEAT: repeated ? '1' : '0' };
    const args = ['node_modules/@playwright/test/cli.js', 'test', '-c', 'tests/scheduled-browser/playwright.config.mjs'];
    const listed = spawnSync(process.execPath, [...args, '--list', '--reporter=json'], { cwd: root, env, encoding: 'utf8' });
    writeFileSync(resolve(output, 'discovery.json'), listed.stdout ?? '');
    assert.equal(listed.status, 0, `Scheduled discovery failed: ${listed.stderr}`);
    const titles = requiredTitles(contracts, repeated);
    verifyMatrixReport(JSON.parse(listed.stdout), engine, titles, { discovery: true, repeated });
    const run = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
    if (run.error) throw run.error;
    assert.equal(run.status, 0, 'Scheduled browser run failed; inspect its report and retained traces');
    const reportBytes = readFileSync(resolve(output, 'report.json'));
    const result = verifyMatrixReport(JSON.parse(reportBytes.toString('utf8')), engine, titles, { repeated });
    const runtime = JSON.parse(readFileSync(resolve(output, 'runtime.json'), 'utf8'));
    for (const key of ['sourceSha', 'runId', 'attempt', 'sourceSnapshot', 'matrixInvocationId']) assert.equal(runtime[key], identity[key], 'Scheduled runtime source identity changed');
    assert.equal(runtime.engine, engine);
    assert(runtime.browserVersion && runtime.node === process.version, 'Missing actual browser/toolchain evidence');
    assert.equal(requireBuiltSourceSnapshot(root), sourceSnapshot, 'Source changed during scheduled assurance');
    receipts.push({ ...result, runtime, reportSha256: createHash('sha256').update(reportBytes).digest('hex') });
  }
  writeFileSync(resolve(directory, 'verified.json'), JSON.stringify({ ...identity, completed: true, receipts }, null, 2) + '\n');
});
