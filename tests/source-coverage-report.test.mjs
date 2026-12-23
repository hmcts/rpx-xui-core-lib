import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { currentIdentity } from '../scripts/evidence-identity.mjs';
import { sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';
import { prepareSourceCoverage, recordSourceCoverage } from '../scripts/source-coverage-runner.mjs';
import { assertEditorCoverageTarget, attachSourceCoverageSection, renderCoverageSection, writeSourceCoverageReport } from '../scripts/source-coverage-report.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const layers = ['editor', 'i18n', 'node'];
const witnesses = {
  editor: 'projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/case-event-completion.component.ts',
  i18n: 'projects/core-lib/i18n/lib/rpx-translation.service.ts',
  node: 'projects/core-lib/node/server/auth/models/strategy.class.ts',
};
const nativePaths = { editor: 'test-results/editor/vitest.json', i18n: 'test-results/i18n/vitest.json', node: 'test-results/node-server.json' };
const write = (root, path, value) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), value); };
const json = (root, path, value) => write(root, path, JSON.stringify(value, null, 2) + '\n');
const read = (root, path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const receiptPath = layer => `test-results/source-coverage/${layer}/receipt.json`;
const source = 'export function hit() {\n return 1;\n}\nexport function missed() { return 2; }\n';
function native(layer) {
  if (layer !== 'node') return { schemaVersion: 1, runner: 'vitest', vitestVersion: '4.1.12', complete: true, reason: 'passed', modules: [{ file: 'fixture.spec.ts', state: 'pass', errors: [] }], errors: [], consoleErrors: [], tests: [{ fullName: `${layer} passes`, status: 'pass' }] };
  return { success: true, wasInterrupted: false, numTotalTests: 1, numPassedTests: 1, numTotalTestSuites: 1, numPassedTestSuites: 1,
    numFailedTestSuites: 0, numFailedTests: 0, numPendingTestSuites: 0, numPendingTests: 0, numRuntimeErrorTestSuites: 0, numTodoTests: 0,
    openHandles: [], snapshot: { failure: false }, testResults: [{ name: 'projects/core-lib/node/server/fixture.spec.ts', status: 'passed', message: '', startTime: 1, endTime: 2,
      assertionResults: [{ title: 'passes', fullName: 'node passes', ancestorTitles: ['node'], status: 'passed', failing: false, invocations: 1, numPassingAsserts: 1, failureDetails: [], failureMessages: [], retryMessages: [], retryReasons: [] }] }] };
}
function coverage(path) {
  const loc = line => ({ start: { line, column: 0 }, end: { line, column: 1 } });
  return { path, statementMap: { 0: loc(2), 1: loc(4) }, s: { 0: 1, 1: 0 },
    fnMap: { 0: { name: 'hit', decl: loc(1), loc: loc(1) }, 1: { name: 'missed', decl: loc(4), loc: loc(4) } }, f: { 0: 1, 1: 0 },
    branchMap: { 0: { type: 'cond-expr', loc: loc(2), locations: [loc(2), loc(2)] } }, b: { 0: [1, 0] } };
}
function fullCoverage(path) {
  const result = coverage(path);
  result.s = { 0: 1, 1: 1 };
  result.f = { 0: 1, 1: 1 };
  result.b = { 0: [1, 1] };
  return result;
}
function fixture(t, editorCoverage = fullCoverage(witnesses.editor)) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'source-coverage-report-')));
  const names = ['GITHUB_SHA', 'GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT', 'CORE_EVIDENCE_RUN_ID'];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, { GITHUB_SHA: '', GITHUB_RUN_ID: '', GITHUB_RUN_ATTEMPT: '', CORE_EVIDENCE_RUN_ID: randomUUID() });
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } rmSync(root, { recursive: true, force: true }); });
  write(root, '.gitignore', 'node_modules/\ncoverage/\ntest-results/\n');
  json(root, 'package.json', { devDependencies: { vitest: '4.1.12', '@vitest/coverage-v8': '4.1.12' } });
  json(root, 'node_modules/vitest/package.json', { version: '4.1.12' });
  json(root, 'node_modules/@vitest/coverage-v8/package.json', { version: '4.1.12' });
  json(root, 'projects/core-lib/node/node_modules/jest/package.json', { version: '30.5.2' });
  for (const path of [...Object.values(witnesses), 'projects/core-lib/shared.ts', 'projects/core-lib/unmeasured.ts']) write(root, path, source);
  json(root, 'tests/contracts.json', Object.fromEntries(layers.map(layer => [layer === 'editor' ? 'editorUnit' : layer === 'i18n' ? 'i18nUnit' : 'nodeServerUnit', { report: nativePaths[layer], required: [layer === 'node' ? 'projects/core-lib/node/server/fixture.spec.ts node passes' : `${layer} passes`] }])));
  execFileSync('/usr/bin/git', ['init', '-q'], { cwd: root }); execFileSync('/usr/bin/git', ['add', '.'], { cwd: root });
  execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '--no-verify', '-qm', 'fixture'], { cwd: root });
  json(root, 'test-results/lane-provenance/run.json', { ...currentIdentity(root), sourceSnapshot: sourceSnapshot(root) });
  for (const layer of layers) {
    const preparation = prepareSourceCoverage({ root, layer });
    json(root, nativePaths[layer], native(layer));
    const path = join(root, witnesses[layer]), shared = join(root, 'projects/core-lib/shared.ts'), vendor = join(root, 'node_modules/vendor.js');
    json(root, layer === 'node' ? 'test-results/source-coverage/node/raw/coverage-final.json' : layer === 'editor' ? 'coverage/editor-tests/coverage-final.json' : 'coverage/translation-tests/coverage-final.json',
      { [path]: layer === 'editor' ? editorCoverage : coverage(path), [shared]: coverage(shared), [vendor]: { ...coverage(vendor), meta: { marker: 'VENDOR_MUST_NOT_BE_PUBLISHED' } } });
    recordSourceCoverage({ root, layer, preparation });
  }
  return root;
}
function alterReceipt(root, layer, mutate) { const value = read(root, receiptPath(layer)); mutate(value); json(root, receiptPath(layer), value); }
function files(root) { return readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(name => lstatSync(join(root, name)).isFile()); }

test('writes standard owned HTML/lcov/JSON only after all three same-run receipts verify', t => {
  const root = fixture(t);
  const summary = writeSourceCoverageReport(root);
  const output = join(root, 'test-results/odhin/browser/source-coverage');
  for (const name of ['index.html', 'lcov.info', 'coverage-final.json', 'summary.json']) assert.ok(existsSync(join(output, name)), name);
  assert.equal(summary.mappedOwnedFiles.length, 3);
  assert.deepEqual(summary.unmappedOwnedFiles, []);
  assert.deepEqual(summary.outsideMeasuredCapabilities, ['projects/core-lib/shared.ts', 'projects/core-lib/unmeasured.ts']);
  const published = read(root, 'test-results/odhin/browser/source-coverage/coverage-final.json');
  assert.equal(published['projects/core-lib/shared.ts'], undefined);
  assert.equal(summary.layers.editor.aggregate.functions.total, 2);
  for (const path of files(output)) if (/\.(?:html|json|info)$/.test(path)) assert.doesNotMatch(readFileSync(join(output, path), 'utf8'), /VENDOR_MUST_NOT_BE_PUBLISHED|node_modules\/vendor|raw\.json\.gz/);
  assert.match(readFileSync(join(output, 'lcov.info'), 'utf8'), /SF:projects\/core-lib/);
  assert.deepEqual(read(root, 'test-results/source-coverage/summary.json'), summary);
});

test('attaches verified coverage to the Odhín browser report independently of suite outcome', t => {
  const root = fixture(t);
  write(root, 'test-results/odhin/browser/index.html', '<html><body><main>Failed test results remain visible</main></body></html>');

  const summary = attachSourceCoverageSection(root);
  const report = readFileSync(join(root, 'test-results/odhin/browser/index.html'), 'utf8');

  assert.equal(summary.runId, read(root, 'test-results/lane-provenance/run.json').runId);
  assert.match(report, /Failed test results remain visible/);
  assert.match(report, /id="source-coverage-evidence"/);
  assert.match(report, /href="source-coverage\/index\.html"/);
  assert.ok(existsSync(join(root, 'test-results/odhin/browser/source-coverage/index.html')));
});

for (const failure of ['missing layer receipt', 'invalid same-run receipt']) {
  test(`retains an unavailable coverage panel and original error for ${failure}`, t => {
    const root = fixture(t);
    const reportPath = 'test-results/odhin/browser/index.html';
    write(root, reportPath, '<html><body><main>Failed test results remain visible</main></body></html>');
    write(root, 'test-results/odhin/browser/source-coverage/index.html', 'STALE PUBLIC COVERAGE');
    json(root, 'test-results/source-coverage/summary.json', { stale: true });
    const privateValue = 'PRIVATE-RECEIPT-DETAIL-MUST-NOT-LEAK';
    if (failure === 'missing layer receipt') rmSync(join(root, receiptPath('editor')));
    else alterReceipt(root, 'node', receipt => { receipt.runId = privateValue; });

    assert.throws(() => attachSourceCoverageSection(root), error => {
      assert.ok(error instanceof Error);
      assert.ok('code' in error);
      if (failure === 'missing layer receipt') {
        assert.equal(error.code, 'ENOENT');
        assert.ok('path' in error);
        assert.equal(error.path, join(root, receiptPath('editor')));
      } else {
        assert.equal(error.code, 'ERR_ASSERTION');
        assert.ok('actual' in error);
        assert.equal(error.actual, privateValue);
        assert.match(error.message, /identity|run/i);
      }
      return true;
    });
    const html = readFileSync(join(root, reportPath), 'utf8');
    assert.match(html, /Failed test results remain visible/);
    assert.equal((html.match(/id="source-coverage-evidence"/g) ?? []).length, 1);
    assert.match(html, /data-evidence-state="unavailable"/);
    assert.match(html, /Source coverage/);
    assert.match(html, /unavailable|unverified/i);
    assert.doesNotMatch(html, /<table|href=|\d+%|STALE PUBLIC COVERAGE|PRIVATE-RECEIPT-DETAIL|source-coverage-report-/);
    assert.equal(existsSync(join(root, 'test-results/odhin/browser/source-coverage')), false);
    assert.equal(existsSync(join(root, 'test-results/source-coverage/summary.json')), false);
  });
}

test('unavailable panel write failures do not mask the original rejected receipt', t => {
  const root = fixture(t);
  const reportPath = join(root, 'test-results/odhin/browser/index.html');
  const originalHtml = '<html><body>Failed test results remain visible</body></html>';
  write(root, 'test-results/odhin/browser/index.html', originalHtml);
  const privateValue = 'PRIVATE-RECEIPT-DETAIL-MUST-NOT-LEAK';
  alterReceipt(root, 'node', receipt => { receipt.runId = privateValue; });
  const diagnostics = [];
  t.mock.method(console, 'error', (...args) => diagnostics.push(args));
  const originalWrite = fs.writeFileSync;
  const writeFailure = Object.assign(new Error('PRIVATE-WRITE-DETAIL-MUST-NOT-LEAK'), { code: 'EACCES' });
  /** @type {typeof fs.writeFileSync} */
  const failingWrite = (path, data, options) => {
    if (path === reportPath) throw writeFailure;
    return originalWrite(path, data, options);
  };
  const mockedWrite = t.mock.method(fs, 'writeFileSync', failingWrite);
  syncBuiltinESMExports();
  try {
    assert.throws(() => attachSourceCoverageSection(root), error => {
      assert.ok(error instanceof Error);
      assert.ok('code' in error);
      assert.ok('actual' in error);
      assert.equal(error.code, 'ERR_ASSERTION');
      assert.equal(error.actual, privateValue);
      return true;
    });
  } finally {
    mockedWrite.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(fs.writeFileSync, originalWrite);
  assert.equal(writeFileSync, originalWrite);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0].join(' '), /Unable to add unavailable source coverage.*EACCES/i);
  assert.doesNotMatch(diagnostics[0].join(' '), /PRIVATE-RECEIPT-DETAIL|PRIVATE-WRITE-DETAIL/);
  assert.equal(readFileSync(reportPath, 'utf8'), originalHtml);
  assert.equal(existsSync(join(root, 'test-results/odhin/browser/source-coverage')), false);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/summary.json')), false);
});

test('Editor coverage must be strictly above 85% for every metric', () => {
  const passing = Object.fromEntries(['lines', 'statements', 'functions', 'branches'].map(metric => [metric, { covered: 86, total: 100 }]));
  assert.doesNotThrow(() => assertEditorCoverageTarget(passing));
  for (const metric of ['lines', 'statements', 'functions', 'branches']) {
    for (const covered of [85, 84]) {
      const aggregate = { ...passing, [metric]: { covered, total: 100 } };
      assert.throws(() => assertEditorCoverageTarget(aggregate), new RegExp(`Editor ${metric} coverage .*target is >85%`));
    }
  }
  assert.throws(() => assertEditorCoverageTarget({ ...passing, branches: { covered: 0, total: 0 } }), /Editor branches coverage is unavailable/);
});

test('source report remains available when Editor coverage misses its target', t => {
  const root = fixture(t, coverage(witnesses.editor));
  assert.throws(() => assertEditorCoverageTarget(writeSourceCoverageReport(root).layers.editor.aggregate), /Editor lines coverage .*target is >85%/);
  assert.ok(existsSync(join(root, 'test-results/odhin/browser/source-coverage/index.html')));
});

/** @type {Array<[string, (root: string) => void, RegExp]>} */
const invalidReceipts = [
  ['missing layer', root => rmSync(join(root, receiptPath('i18n'))), /missing|ENOENT/i],
  ['incomplete receipt', root => alterReceipt(root, 'editor', r => { r.completed = false; }), /completed|receipt/i],
  ['different run', root => alterReceipt(root, 'node', r => { r.runId = randomUUID(); }), /identity|run/i],
  ['different invocation', root => alterReceipt(root, 'node', r => { r.invocationId = randomUUID(); }), /identity|invocation/i],
  ['native changed', root => json(root, nativePaths.editor, { unrelated: true }), /hash|digest/i],
  ['compressed raw changed', root => write(root, 'test-results/source-coverage/editor/raw.json.gz', 'corrupt'), /hash|digest/i],
  ['decompressed JSON hash changed', root => alterReceipt(root, 'i18n', r => { r.raw.jsonSha256 = '0'.repeat(64); }), /hash|digest/i],
  ['provider changed', root => json(root, 'node_modules/@vitest/coverage-v8/package.json', { version: '0.0.0' }), /provider|version/i],
  ['source snapshot changed', root => write(root, witnesses.node, source + '// changed\n'), /source|snapshot/i],
  ['unsafe artifact path', root => alterReceipt(root, 'editor', r => { r.owned.path = '../outside.json'; }), /path/i],
];
for (const [name, mutate, message] of invalidReceipts) {
  test(`rejects ${name} and removes stale public coverage`, t => {
    const root = fixture(t);
    write(root, 'test-results/odhin/browser/source-coverage/stale.html', 'old passing report');
    mutate(root);
    assert.throws(() => writeSourceCoverageReport(root), message);
    assert.equal(existsSync(join(root, 'test-results/odhin/browser/source-coverage')), false);
    assert.equal(existsSync(join(root, 'test-results/source-coverage/summary.json')), false);
  });
}

test('recomputes coverage instead of accepting a rehashed fabricated summary', t => {
  const root = fixture(t), path = 'test-results/source-coverage/editor/summary.json';
  const summary = read(root, path); summary.aggregate.functions.covered = 999;
  json(root, path, summary);
  alterReceipt(root, 'editor', receipt => { receipt.summary.sha256 = hash(readFileSync(join(root, path))); });
  assert.throws(() => writeSourceCoverageReport(root), /summary/i);
});

test('rendered section labels unknown metrics, unmeasured source and provider mapping warnings', () => {
  const metric = { total: 0, covered: 0, skipped: 0, pct: null };
  const html = renderCoverageSection({ aggregate: Object.fromEntries(['lines', 'statements', 'functions', 'branches'].map(key => [key, metric])), mappedOwnedFiles: ['projects/core-lib/a.ts'], unmappedOwnedFiles: ['projects/core-lib/types.ts'], mappingWarnings: [{ path: '<unsafe>', id: '0' }] });
  assert.match(html, /Unknown/); assert.doesNotMatch(html, /100%/); assert.match(html, /unmeasured/i);
  assert.match(html, /class="feature-evidence-scroll" role="region" aria-label="Source coverage metrics" tabindex="0"/);
  assert.equal((html.match(/scope="col"/g) || []).length, 5);
  assert.match(html, /Provider remapping warnings/); assert.doesNotMatch(html, /<unsafe>/);
});

/** @type {Array<[string, string, (value: any) => void, string, RegExp]>} */
const fabricatedArtifacts = [
  ['owned counters', 'test-results/source-coverage/editor/owned.json', value => { Object.values(value)[0].s[0] = 999; }, 'owned', /owned coverage/i],
  ['native outcomes', nativePaths.editor, value => { value.tests[0].status = 'fail'; }, 'native', /native|passed|failed|failure|vitest/i],
  ['owned inventory', 'test-results/source-coverage/editor/owned-inventory.json', value => { value.pop(); }, 'ownedInventory', /inventory/i],
];
for (const [name, path, mutate, receiptKey, message] of fabricatedArtifacts) {
  test(`rejects rehashed fabricated ${name}`, t => {
    const root = fixture(t), value = read(root, path); mutate(value); json(root, path, value);
    alterReceipt(root, 'editor', receipt => { receipt[receiptKey].sha256 = hash(readFileSync(join(root, path))); });
    assert.throws(() => writeSourceCoverageReport(root), message);
  });
}

test('rejects unsupervised local invocation and mismatched global run', t => {
  const root = fixture(t), recorded = currentIdentity(root);
  delete process.env.CORE_EVIDENCE_RUN_ID;
  assert.throws(() => writeSourceCoverageReport(root), /supervised/i);
  // Explicit recorded identity permits readback outside the original subprocess environment.
  assert.equal(writeSourceCoverageReport(root, recorded).runId, recorded.runId);
  const run = read(root, 'test-results/lane-provenance/run.json'); run.invocationId = randomUUID();
  json(root, 'test-results/lane-provenance/run.json', run);
  assert.throws(() => writeSourceCoverageReport(root, recorded), /identity/i);
});

test('incomplete CI identity invalidates stale public report before throwing', t => {
  const root = fixture(t);
  write(root, 'test-results/odhin/browser/source-coverage/stale.html', 'old passing report');
  write(root, 'test-results/source-coverage/summary.json', '{}');
  process.env.GITHUB_SHA = 'partial';
  assert.throws(() => writeSourceCoverageReport(root), /Incomplete CI run identity/);
  assert.equal(existsSync(join(root, 'test-results/odhin/browser/source-coverage')), false);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/summary.json')), false);
});
