import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { prepareSourceCoverage, recordSourceCoverage, runNodeTests } from '../scripts/source-coverage-runner.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const nativePaths = { editor: 'test-results/editor/vitest.json', i18n: 'test-results/i18n/vitest.json', node: 'test-results/node-server.json' };
const witnessPaths = {
  editor: 'projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/case-event-completion.component.ts',
  i18n: 'projects/core-lib/i18n/lib/rpx-translation.service.ts',
  node: 'projects/core-lib/node/server/auth/models/strategy.class.ts',
};
const source = 'export function sample(flag: boolean) {\n  return flag ? 1 : 0;\n}\n';
const write = (root, path, value) => { const file = join(root, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, value); };
const json = (root, path, value) => write(root, path, JSON.stringify(value) + '\n');
const read = (root, path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'source-coverage-runner-')));
  const names = ['GITHUB_SHA', 'GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT', 'CORE_EVIDENCE_RUN_ID'];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, { GITHUB_SHA: '', GITHUB_RUN_ID: '', GITHUB_RUN_ATTEMPT: '', CORE_EVIDENCE_RUN_ID: randomUUID() });
  t.after(() => {
    for (const [name, value] of Object.entries(before)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
    rmSync(root, { recursive: true, force: true });
  });
  write(root, '.gitignore', 'node_modules/\ncoverage/\ntest-results/\n');
  json(root, 'package.json', { devDependencies: { vitest: '4.1.12', '@vitest/coverage-v8': '4.1.12' } });
  json(root, 'node_modules/vitest/package.json', { version: '4.1.12' });
  json(root, 'node_modules/@vitest/coverage-v8/package.json', { version: '4.1.12' });
  json(root, 'projects/core-lib/node/node_modules/jest/package.json', { version: '30.5.2' });
  for (const path of Object.values(witnessPaths)) write(root, path, source);
  write(root, 'projects/core-lib/case/testing/lib/public.mock.ts', source);
  write(root, 'projects/core-lib/node/server/common/models/test/private.mock.ts', source);
  json(root, 'tests/contracts.json', {
    editorUnit: { report: nativePaths.editor, required: ['fixture editor passes'] },
    i18nUnit: { report: nativePaths.i18n, required: ['fixture i18n passes'] },
    nodeServerUnit: { report: nativePaths.node, required: ['projects/core-lib/node/server/fixture.spec.ts fixture node passes'] },
  });
  execFileSync('/usr/bin/git', ['init', '-q'], { cwd: root });
  execFileSync('/usr/bin/git', ['add', '.'], { cwd: root });
  execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '--no-verify', '-qm', 'fixture'], { cwd: root });
  return root;
}
function native(layer) {
  if (layer !== 'node') return { schemaVersion: 1, runner: 'vitest', vitestVersion: '4.1.12', complete: true, reason: 'passed', modules: [{ file: 'fixture.spec.ts', state: 'pass', errors: [] }], errors: [], consoleErrors: [], tests: [{ fullName: `fixture ${layer} passes`, status: 'pass' }] };
  return {
    success: true, wasInterrupted: false, numTotalTests: 1, numPassedTests: 1, numTotalTestSuites: 1, numPassedTestSuites: 1,
    numFailedTestSuites: 0, numFailedTests: 0, numPendingTestSuites: 0, numPendingTests: 0, numRuntimeErrorTestSuites: 0, numTodoTests: 0,
    openHandles: [], snapshot: { failure: false },
    testResults: [{ name: 'projects/core-lib/node/server/fixture.spec.ts', status: 'passed', message: '', startTime: 1, endTime: 2,
      assertionResults: [{ title: 'passes', fullName: 'fixture node passes', ancestorTitles: ['fixture node'], status: 'passed', failing: false, invocations: 1, numPassingAsserts: 1, failureDetails: [], failureMessages: [], retryMessages: [], retryReasons: [] }] }],
  };
}
function coverage(root, layer) {
  const path = join(root, witnessPaths[layer]);
  const loc = { start: { line: 2, column: 2 }, end: { line: 2, column: 22 } };
  return { [path]: { path, statementMap: { 0: loc }, s: { 0: 1 },
    fnMap: { 0: { name: 'sample', decl: { start: { line: 1, column: 7 }, end: { line: 1, column: 22 } }, loc: { start: { line: 1, column: 0 }, end: { line: 3, column: 1 } } } }, f: { 0: 1 },
    branchMap: { 0: { type: 'cond-expr', loc, locations: [loc, loc] } }, b: { 0: [1, 0] } } };
}
const rawPath = layer => layer === 'node' ? 'test-results/source-coverage/node/raw/coverage-final.json' : layer === 'editor' ? 'coverage/editor-tests/coverage-final.json' : 'coverage/translation-tests/coverage-final.json';
function produced(root, layer) { json(root, nativePaths[layer], native(layer)); json(root, rawPath(layer), coverage(root, layer)); }

test('preparation removes stale native/raw and completion evidence while preserving unrelated coverage files', t => {
  const root = fixture(t);
  produced(root, 'editor');
  write(root, 'coverage/unrelated.html', 'keep');
  json(root, 'test-results/source-coverage/editor/receipt.json', { completed: true });
  const preparation = prepareSourceCoverage({ root, layer: 'editor' });
  assert.equal(existsSync(join(root, nativePaths.editor)), false);
  assert.equal(existsSync(join(root, rawPath('editor'))), false);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/editor/receipt.json')), false);
  assert.equal(readFileSync(join(root, 'coverage/unrelated.html'), 'utf8'), 'keep');
  assert.equal(preparation.nativeBeforeSha256, hash(Buffer.from(JSON.stringify(native('editor')) + '\n')));
});

test('preparation invalidates completion even when the prior native path is not a regular report', t => {
  const root = fixture(t);
  json(root, 'test-results/source-coverage/editor/receipt.json', { completed: true });
  mkdirSync(join(root, nativePaths.editor), { recursive: true });
  assert.throws(() => prepareSourceCoverage({ root, layer: 'editor' }), /regular native/i);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/editor/receipt.json')), false);
});

test('coercive layer input cannot delete or write outside the allowed producer directories', t => {
  const root = fixture(t);
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'coverage-layer-outside-')));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  json(outside, 'receipt.json', { preserved: true });
  const outsideLayer = relative(join(root, 'test-results/source-coverage'), outside);
  let coercions = 0, failure;
  const layer = { [Symbol.toPrimitive]() { coercions += 1; return coercions === 2 ? outsideLayer : 'editor'; } };
  try { prepareSourceCoverage({ root, layer }); } catch (error) { failure = error; }
  assert.equal(existsSync(join(outside, 'receipt.json')), true, 'coercive layer deleted an outside receipt');
  assert.deepEqual(read(outside, 'receipt.json'), { preserved: true });
  assert.equal(existsSync(join(outside, 'preparation.json')), false, 'coercive layer wrote outside preparation');
  assert.equal(coercions, 0, 'layer must be rejected before string coercion');
  assert.match(failure?.message ?? '', /unknown source coverage layer/i);
});

test('both producer APIs reject non-string and unknown layers before touching existing receipts', t => {
  const root = fixture(t);
  const marker = 'test-results/source-coverage/editor/receipt.json';
  json(root, marker, { preserved: true });
  let coercions = 0;
  const poison = { [Symbol.toPrimitive]() { coercions += 1; throw new Error('must not coerce'); } };
  for (const layer of [undefined, null, false, 1, [], {}, Object('editor'), poison, '../editor', '__proto__', 'constructor', '']) {
    assert.throws(() => prepareSourceCoverage({ root, layer }), /unknown source coverage layer/i);
    assert.throws(() => recordSourceCoverage({ root, layer, preparation: {} }), /unknown source coverage layer/i);
    assert.deepEqual(read(root, marker), { preserved: true });
  }
  assert.equal(coercions, 0);
});

for (const layer of ['editor', 'i18n', 'node']) {
  test(`${layer} capture binds fresh passing native, compressed raw, owned counters and source identity`, async t => {
    const root = fixture(t);
    produced(root, layer);
    prepareSourceCoverage({ root, layer });
    const preparation = read(root, `test-results/source-coverage/${layer}/preparation.json`);
    produced(root, layer); // Deterministic native bytes may legitimately match the previous run.
    const raw = readFileSync(join(root, rawPath(layer)));
    const receipt = await recordSourceCoverage({ root, layer, preparation });
    assert.equal(receipt.completed, true);
    assert.equal(receipt.layer, layer);
    assert.equal(receipt.native.path, nativePaths[layer]);
    for (const artifact of [receipt.native, receipt.raw, receipt.owned, receipt.summary, receipt.ownedInventory]) {
      assert.equal(hash(readFileSync(join(root, artifact.path))), artifact.sha256);
    }
    assert.equal(receipt.raw.jsonSha256, hash(raw));
    assert.deepEqual(gunzipSync(readFileSync(join(root, receipt.raw.path))), raw);
    assert.equal(existsSync(join(root, rawPath(layer))), false);
    const summary = read(root, receipt.summary.path);
    assert.deepEqual(summary.mappedOwnedFiles, [witnessPaths[layer]]);
    assert.equal(summary.sourceHashes[witnessPaths[layer]], hash(Buffer.from(source)));
    assert.equal(summary.aggregate.branches.total, 2);
    assert.equal(summary.aggregate.branches.covered, 1);
    const inventory = read(root, receipt.ownedInventory.path);
    assert.ok(!inventory.includes('projects/core-lib/case/testing/lib/public.mock.ts'));
    assert.deepEqual(inventory, [witnessPaths[layer]]);
    assert.ok(!inventory.some(path => path.includes('/models/test/')));
    assert.equal(receipt.ownedInventorySha256, receipt.ownedInventory.sha256);
    assert.throws(() => recordSourceCoverage({ root, layer, preparation }), /already recorded/i);
  });
}

test('a stale passing native report cannot survive preparation or produce a completion receipt', async t => {
  const root = fixture(t);
  produced(root, 'editor');
  const preparation = prepareSourceCoverage({ root, layer: 'editor' });
  json(root, rawPath('editor'), coverage(root, 'editor'));
  assert.throws(() => recordSourceCoverage({ root, layer: 'editor', preparation }), /fresh native/i);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/editor/receipt.json')), false);
});

test('passing native evidence with the wrong required identity is rejected before any completion claim', async t => {
  const root = fixture(t);
  const preparation = prepareSourceCoverage({ root, layer: 'i18n' });
  produced(root, 'i18n');
  const wrong = native('i18n'); wrong.tests[0].fullName = 'unrelated passing test';
  json(root, nativePaths.i18n, wrong);
  assert.throws(() => recordSourceCoverage({ root, layer: 'i18n', preparation }), /inventory/i);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/i18n/receipt.json')), false);
});

test('empty coverage cannot become a completed receipt even when native evidence passes', async t => {
  const root = fixture(t);
  const preparation = prepareSourceCoverage({ root, layer: 'editor' });
  produced(root, 'editor'); json(root, rawPath('editor'), {});
  assert.throws(() => recordSourceCoverage({ root, layer: 'editor', preparation }), /empty coverage/i);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/editor/receipt.json')), false);
});

test('changed source or invocation cannot be rebound to otherwise passing coverage', async t => {
  const root = fixture(t);
  let preparation = prepareSourceCoverage({ root, layer: 'node' });
  produced(root, 'node'); write(root, witnessPaths.node, source + '// changed\n');
  assert.throws(() => recordSourceCoverage({ root, layer: 'node', preparation }), /source changed/i);
  preparation = prepareSourceCoverage({ root, layer: 'node' });
  produced(root, 'node'); process.env.CORE_EVIDENCE_RUN_ID = randomUUID();
  assert.throws(() => recordSourceCoverage({ root, layer: 'node', preparation }), /identity/i);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/node/receipt.json')), false);
});

function nodeProducer(root) {
  write(root, 'scripts/core-yarn.mjs', `
    import { mkdirSync, writeFileSync } from 'node:fs';
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/workspace-call.json', JSON.stringify(process.argv.slice(2)));
    if (process.env.COVERAGE_FIXTURE_EXIT) process.exit(Number(process.env.COVERAGE_FIXTURE_EXIT));
    writeFileSync(${JSON.stringify(nativePaths.node)}, ${JSON.stringify(JSON.stringify(native('node')))});
    if (process.env.CORE_SOURCE_COVERAGE === '1') {
      mkdirSync('test-results/source-coverage/node/raw', { recursive: true });
      writeFileSync(${JSON.stringify(rawPath('node'))}, ${JSON.stringify(JSON.stringify(coverage(root, 'node')))});
    }
  `);
}
test('Node wrapper invokes the unchanged workspace command once with coverage off by default', t => {
  const root = fixture(t), before = process.env.CORE_SOURCE_COVERAGE;
  t.after(() => { if (before === undefined) delete process.env.CORE_SOURCE_COVERAGE; else process.env.CORE_SOURCE_COVERAGE = before; });
  delete process.env.CORE_SOURCE_COVERAGE;
  nodeProducer(root); write(root, nativePaths.node, 'stale');
  assert.equal(runNodeTests({ root }), 0);
  assert.deepEqual(read(root, 'test-results/workspace-call.json'), ['workspace', '@hmcts/rpx-xui-core-node-workspace', 'test:server']);
  assert.deepEqual(read(root, nativePaths.node), native('node'));
  assert.equal(existsSync(join(root, 'test-results/source-coverage/node/receipt.json')), false);
});
test('Node wrapper captures only successful opt-in runs and propagates a failing workspace status', t => {
  const root = fixture(t), before = process.env.CORE_SOURCE_COVERAGE, oldExit = process.env.COVERAGE_FIXTURE_EXIT;
  t.after(() => {
    if (before === undefined) delete process.env.CORE_SOURCE_COVERAGE; else process.env.CORE_SOURCE_COVERAGE = before;
    if (oldExit === undefined) delete process.env.COVERAGE_FIXTURE_EXIT; else process.env.COVERAGE_FIXTURE_EXIT = oldExit;
  });
  process.env.CORE_SOURCE_COVERAGE = '1'; delete process.env.COVERAGE_FIXTURE_EXIT;
  nodeProducer(root);
  assert.equal(runNodeTests({ root }), 0);
  assert.equal(read(root, 'test-results/source-coverage/node/receipt.json').completed, true);
  process.env.COVERAGE_FIXTURE_EXIT = '7';
  assert.equal(runNodeTests({ root }), 7);
  assert.equal(existsSync(join(root, nativePaths.node)), false);
  assert.equal(existsSync(join(root, 'test-results/source-coverage/node/receipt.json')), false);
});

test('Node coverage is strictly opt-in and runner CLI rejects extra or unknown commands', t => {
  const name = 'CORE_SOURCE_COVERAGE', before = process.env[name];
  t.after(() => { if (before === undefined) delete process.env[name]; else process.env[name] = before; });
  const require = createRequire(import.meta.url), configPath = require.resolve('../jest.node-server.config.cjs');
  delete process.env[name]; delete require.cache[configPath];
  assert.equal(Object.hasOwn(require(configPath), 'collectCoverage'), false);
  process.env[name] = '1'; delete require.cache[configPath];
  const config = require(configPath);
  assert.equal(config.collectCoverage, true);
  assert.equal(config.coverageProvider, 'babel');
  assert.deepEqual(config.coverageReporters, ['json']);
  const runner = fileURLToPath(new URL('../scripts/source-coverage-runner.mjs', import.meta.url));
  for (const args of [['unknown'], ['prepare-node', '--extra']]) {
    const result = spawnSync(process.execPath, [runner, ...args], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /prepare-node or record-node/i);
  }
});
