import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { jestOutcomes } from './jest-outcomes.mjs';
import { vitestOutcomes } from './check-contracts.mjs';
import { isOwnedSourceCandidate, isSourceInCoverageLayer, summarizeSourceCoverage } from './source-coverage-data.mjs';
import { prepareNativeJUnit, recordNativeJUnit, writeJestJUnit } from './native-junit.mjs';

const layers = {
  editor: { directory: 'test-results/source-coverage/editor', raw: 'coverage/editor-tests/coverage-final.json',
    preparation: 'test-results/source-coverage/editor/preparation.json', receipt: 'test-results/source-coverage/editor/receipt.json', inventory: 'editorUnit', native: 'test-results/editor/vitest.json', expected: 'projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/case-event-completion.component.ts' },
  i18n: { directory: 'test-results/source-coverage/i18n', raw: 'coverage/translation-tests/coverage-final.json',
    preparation: 'test-results/source-coverage/i18n/preparation.json', receipt: 'test-results/source-coverage/i18n/receipt.json', inventory: 'i18nUnit', native: 'test-results/i18n/vitest.json', expected: 'projects/core-lib/i18n/lib/rpx-translation.service.ts' },
  node: { directory: 'test-results/source-coverage/node', raw: 'test-results/source-coverage/node/raw/coverage-final.json',
    preparation: 'test-results/source-coverage/node/preparation.json', receipt: 'test-results/source-coverage/node/receipt.json', inventory: 'nodeServerUnit', native: 'test-results/node-server.json', expected: 'projects/core-lib/node/server/auth/models/strategy.class.ts' },
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function config(root, layer) {
  assert.ok(typeof layer === 'string' && Object.hasOwn(layers, layer), 'Unknown source coverage layer');
  return { root: realpathSync(root), ...layers[layer] };
}
function regular(root, path, label) {
  const file = resolve(root, path);
  assert.ok(existsSync(file), `Missing fresh ${label}: ${path}`);
  assert.ok(lstatSync(file).isFile(), `Expected regular ${label}: ${path}`);
  return readFileSync(file);
}
function write(root, path, content) {
  const file = resolve(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, content);
  renameSync(`${file}.tmp`, file);
  return { path, sha256: hash(content) };
}
function provider(root, layer) {
  const version = path => {
    const result = JSON.parse(regular(root, path, 'tool version').toString('utf8')).version;
    assert.ok(typeof result === 'string' && result.trim(), 'Missing source coverage tool version');
    return result;
  };
  if (layer === 'node') {
    const runnerVersion = version('projects/core-lib/node/node_modules/jest/package.json');
    return { runner: 'jest', runnerVersion, name: 'babel', version: runnerVersion };
  }
  const runnerVersion = version('node_modules/vitest/package.json');
  const coverageVersion = version('node_modules/@vitest/coverage-v8/package.json');
  assert.equal(runnerVersion, coverageVersion, 'Vitest source coverage provider version differs from runner');
  return { runner: 'vitest', runnerVersion, name: 'v8', version: coverageVersion };
}
export function sourceCoverageInventory(root, layer = 'all') {
  root = realpathSync(root);
  const result = [];
  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (isOwnedSourceCandidate(root, path) && isSourceInCoverageLayer(root, path, layer)) {
        assert.ok(entry.isFile(), 'Owned source inventory contains a non-regular source');
        result.push(relative(root, path).split(sep).join('/'));
      }
    }
  }
  visit(join(root, 'projects/core-lib'));
  return result.sort(compare);
}

// Removal, not an mtime/content-change heuristic, prevents reuse of the prior native/raw files.
// Native successful Vitest JSON can legitimately be byte-identical across fresh executions.
export function prepareSourceCoverage({ root, layer }) {
  const paths = config(root, layer);
  rmSync(resolve(paths.root, paths.receipt), { force: true });
  const nativeBeforeSha256 = existsSync(resolve(paths.root, paths.native))
    ? hash(regular(paths.root, paths.native, 'native report')) : null;
  rmSync(resolve(paths.root, paths.native), { force: true });
  // Preserve other reports/assets; only the producer's exact raw JSON is stale.
  rmSync(resolve(paths.root, paths.raw), { force: true });
  const preparation = { schemaVersion: 1, layer, completed: false, ...currentIdentity(paths.root),
    sourceSnapshot: sourceSnapshot(paths.root), coverageInvocationId: randomUUID(),
    preparedAt: new Date().toISOString(), nativeBeforeSha256, provider: provider(paths.root, layer) };
  write(paths.root, paths.preparation, bytes(preparation));
  return preparation;
}

export function recordSourceCoverage({ root, layer, preparation }) {
  const paths = config(root, layer);
  assert.ok(!existsSync(resolve(paths.root, paths.receipt)), 'Source coverage already recorded');
  assert.deepEqual(JSON.parse(regular(paths.root, paths.preparation, 'preparation').toString('utf8')), preparation, 'Source coverage preparation differs');
  assert.equal(preparation?.schemaVersion, 1, 'Invalid coverage preparation');
  assert.equal(preparation.layer, layer, 'Coverage preparation layer differs');
  const identity = currentIdentity(paths.root);
  assert.equal(sourceSnapshot(paths.root), preparation.sourceSnapshot, 'Source changed during source coverage run');
  for (const key of ['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty']) {
    assert.equal(identity[key], preparation[key], `Source coverage identity differs: ${key}`);
  }
  assert.deepEqual(provider(paths.root, layer), preparation.provider, 'Source coverage tools changed during run');
  const native = regular(paths.root, paths.native, 'native report');
  const report = JSON.parse(native.toString('utf8'));
  if (layer !== 'node') assert.equal(report.vitestVersion, preparation.provider.runnerVersion, 'Native runner version differs');
  const outcomes = layer === 'node' ? jestOutcomes(native.toString()) : vitestOutcomes(native.toString());
  const inventory = JSON.parse(readFileSync(resolve(paths.root, 'tests/contracts.json'), 'utf8'))[paths.inventory];
  assert.equal(inventory?.report, paths.native, 'Source coverage native inventory path differs');
  assert.ok(outcomes.every(outcome => outcome.passed), 'Native source coverage tests did not pass');
  assert.deepEqual(outcomes.map(outcome => outcome.id).sort(compare), [...inventory.required].sort(compare), 'Source coverage native inventory differs');
  const raw = regular(paths.root, paths.raw, 'raw coverage');
  const ownedFiles = sourceCoverageInventory(paths.root, layer);
  const { ownedCoverage, ...summary } = summarizeSourceCoverage({ root: paths.root,
    rawCoverage: JSON.parse(raw.toString('utf8')), ownedFiles, expectedSources: [paths.expected], layer });
  const compressed = gzipSync(raw, { level: 6 });
  const retained = { schemaVersion: 1, layer, ...summary };
  const rawArtifact = write(paths.root, `${paths.directory}/raw.json.gz`, compressed);
  const owned = write(paths.root, `${paths.directory}/owned.json`, bytes(ownedCoverage));
  const summaryArtifact = write(paths.root, `${paths.directory}/summary.json`, bytes(retained));
  const ownedInventory = write(paths.root, `${paths.directory}/owned-inventory.json`, bytes(ownedFiles));
  for (const artifact of [rawArtifact, owned, summaryArtifact, ownedInventory]) {
    assert.equal(hash(regular(paths.root, artifact.path, 'retained coverage artifact')), artifact.sha256, 'Coverage artifact changed during capture');
  }
  assert.equal(hash(gunzipSync(regular(paths.root, rawArtifact.path, 'compressed raw coverage'))), hash(raw), 'Compressed source coverage differs');
  assert.equal(hash(regular(paths.root, paths.native, 'native report')), hash(native), 'Native report changed during capture');
  assert.equal(hash(regular(paths.root, paths.raw, 'raw coverage')), hash(raw), 'Raw coverage changed during capture');
  assert.equal(sourceSnapshot(paths.root), preparation.sourceSnapshot, 'Source changed during source coverage capture');
  assert.deepEqual(currentIdentity(paths.root), identity, 'Source coverage identity changed during capture');
  rmSync(resolve(paths.root, paths.raw));
  const receipt = { schemaVersion: 1, layer, completed: true, ...identity,
    sourceSnapshot: preparation.sourceSnapshot, coverageInvocationId: preparation.coverageInvocationId,
    provider: preparation.provider, native: { path: paths.native, sha256: hash(native) },
    raw: { ...rawArtifact, jsonSha256: hash(raw) }, owned, summary: summaryArtifact,
    ownedInventory, ownedInventorySha256: ownedInventory.sha256 };
  write(paths.root, paths.receipt, bytes(receipt));
  return receipt;
}

export function runNodeTests({ root }) {
  root = realpathSync(root);
  mkdirSync(resolve(root, 'test-results'), { recursive: true });
  const junit = prepareNativeJUnit(root, 'nodeServerUnit');
  const preparation = process.env.CORE_SOURCE_COVERAGE === '1'
    ? prepareSourceCoverage({ root, layer: 'node' }) : null;
  rmSync(resolve(root, layers.node.native), { force: true });
  const result = spawnSync(process.execPath, [resolve(root, 'scripts/core-yarn.mjs'),
    'workspace', '@hmcts/rpx-xui-core-node-workspace', 'test:server'], { cwd: root, env: process.env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (existsSync(resolve(root, junit.native))) writeJestJUnit(root, junit.native, junit.xml);
  if (result.status !== 0) return result.status ?? 1;
  recordNativeJUnit(root, junit);
  if (preparation) recordSourceCoverage({ root, layer: 'node', preparation });
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, ...extra] = process.argv.slice(2);
  if (extra.length || !['run-node', 'prepare-node', 'record-node'].includes(action)) throw new Error('Expected run-node, prepare-node or record-node only');
  const root = fileURLToPath(new URL('../', import.meta.url));
  if (action === 'run-node') process.exitCode = runNodeTests({ root });
  else {
    if (process.env.CORE_SOURCE_COVERAGE !== '1') throw new Error('Node source coverage capture requires CORE_SOURCE_COVERAGE=1');
    if (action === 'prepare-node') prepareSourceCoverage({ root, layer: 'node' });
    else recordSourceCoverage({ root, layer: 'node', preparation: JSON.parse(regular(root, 'test-results/source-coverage/node/preparation.json', 'preparation').toString('utf8')) });
  }
}
