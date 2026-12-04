import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import coverage from 'istanbul-lib-coverage';
import report from 'istanbul-lib-report';
import reports from 'istanbul-reports';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { sourceCoverageInventory } from './source-coverage-runner.mjs';
import { summarizeSourceCoverage } from './source-coverage-data.mjs';
import { vitestOutcomes } from './check-contracts.mjs';
import { jestOutcomes } from './jest-outcomes.mjs';

const layers = {
  editor: ['editorUnit', 'test-results/editor/vitest.json', 'projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/case-event-completion.component.ts'],
  i18n: ['i18nUnit', 'test-results/i18n/vitest.json', 'projects/core-lib/i18n/lib/rpx-translation.service.ts'],
  node: ['nodeServerUnit', 'test-results/node-server.json', 'projects/core-lib/node/server/auth/models/strategy.class.ts'],
};
const hash = value => createHash('sha256').update(value).digest('hex');
const bytes = value => JSON.stringify(value, null, 2) + '\n';
function compare(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
const identityKeys = ['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty'];
const editorMetrics = ['lines', 'statements', 'functions', 'branches'];
const scope = 'Capability-owned production TypeScript: Editor covers case entries, i18n covers translation, and Node covers server/runtime entries. Missing executable mappings block acceptance; erased declarations and pure barrels have no invented denominator. Other UI, forms and browser capabilities remain outside these metrics. This is not whole-library or semantic coverage.';
function sameIdentity(actual, expected) {
  for (const key of identityKeys) assert.equal(actual[key], expected[key], `Source coverage identity differs: ${key}`);
}

export function assertEditorCoverageTarget(aggregate) {
  for (const metric of editorMetrics) {
    const { covered, total } = aggregate?.[metric] ?? {};
    assert.ok(Number.isSafeInteger(covered) && Number.isSafeInteger(total) && total > 0 && covered >= 0 && covered <= total,
      `Editor ${metric} coverage is unavailable; target is >85%`);
    assert.ok(BigInt(covered) * 100n > BigInt(total) * 85n,
      `Editor ${metric} coverage is ${(covered * 100 / total).toFixed(2)}% (${covered}/${total}); target is >85%`);
  }
}

function verifyLayer({ root, layer, contract, nativePath, witness, json, bound, expected, snapshot, invocations, inventory, inventoryHash, contracts }) {
  const directory = `test-results/source-coverage/${layer}`;
  const receipt = json(`${directory}/receipt.json`), preparation = json(`${directory}/preparation.json`);
  assert.ok(receipt.schemaVersion === 1 && receipt.layer === layer && receipt.completed === true, 'Incomplete source coverage receipt');
  sameIdentity(receipt, expected);
  assert.equal(receipt.sourceSnapshot, snapshot, 'Receipt source snapshot differs');
  assert.match(receipt.coverageInvocationId, /^[0-9a-f]{8}-[0-9a-f-]{27}$/i, 'Invalid layer invocation');
  assert.ok(!invocations.has(receipt.coverageInvocationId), 'Repeated layer invocation');
  invocations.add(receipt.coverageInvocationId);
  assert.ok(preparation.schemaVersion === 1 && preparation.layer === layer && preparation.completed === false, 'Invalid coverage preparation');
  sameIdentity(preparation, expected);
  assert.equal(preparation.sourceSnapshot, snapshot, 'Preparation source snapshot differs');
  assert.equal(preparation.coverageInvocationId, receipt.coverageInvocationId, 'Preparation invocation differs');
  const version = path => json(path).version;
  const runnerVersion = version(layer === 'node' ? 'projects/core-lib/node/node_modules/jest/package.json' : 'node_modules/vitest/package.json');
  const provider = layer === 'node' ? { runner: 'jest', runnerVersion, name: 'babel', version: runnerVersion }
    : { runner: 'vitest', runnerVersion, name: 'v8', version: version('node_modules/@vitest/coverage-v8/package.json') };
  assert.equal(provider.version, runnerVersion, 'Coverage provider version differs');
  assert.deepEqual(receipt.provider, provider, 'Coverage provider differs');
  assert.deepEqual(preparation.provider, provider, 'Preparation provider differs');
  const native = bound(receipt.native, nativePath);
  if (layer !== 'node') assert.equal(JSON.parse(native.toString('utf8')).vitestVersion, runnerVersion, 'Native provider version differs');
  const outcomes = layer === 'node' ? jestOutcomes(native.toString()) : vitestOutcomes(native.toString());
  assert.equal(contracts[contract]?.report, nativePath, 'Native inventory report differs');
  assert.ok(outcomes.every(item => item.passed), 'Native source coverage tests failed');
  assert.deepEqual(outcomes.map(item => item.id).sort(compare), [...contracts[contract].required].sort(compare), 'Native source coverage inventory differs');
  assert.equal(bound(receipt.ownedInventory, `${directory}/owned-inventory.json`).toString(), bytes(inventory), 'Owned inventory differs');
  assert.equal(receipt.ownedInventorySha256, inventoryHash, 'Owned inventory hash differs');
  const raw = gunzipSync(bound(receipt.raw, `${directory}/raw.json.gz`));
  assert.equal(hash(raw), receipt.raw.jsonSha256, 'Decompressed coverage hash differs');
  const { ownedCoverage, ...summary } = summarizeSourceCoverage({ root, rawCoverage: JSON.parse(raw.toString('utf8')), ownedFiles: inventory, expectedSources: [witness], layer });
  assert.deepEqual(JSON.parse(bound(receipt.owned, `${directory}/owned.json`).toString('utf8')), ownedCoverage, 'Owned coverage differs from raw');
  assert.deepEqual(JSON.parse(bound(receipt.summary, `${directory}/summary.json`).toString('utf8')), { schemaVersion: 1, layer, ...summary }, 'Coverage summary differs from raw');
  return { ownedCoverage, summary, provider };
}

export function writeSourceCoverageReport(root, expected) {
  root = realpathSync(root);
  const output = resolve(root, 'test-results/odhin/browser/source-coverage');
  const summaryPath = resolve(root, 'test-results/source-coverage/summary.json');
  const staging = resolve(root, `test-results/source-coverage/report-${randomUUID()}`);
  // A failed new verification must never leave an earlier passing public report behind.
  rmSync(output, { recursive: true, force: true });
  rmSync(summaryPath, { force: true });
  const observed = new Map();
  function read(path) {
    const file = resolve(root, path), canonical = realpathSync(file);
    assert.ok(!relative(root, canonical).startsWith(`..${sep}`) && canonical !== root, 'Coverage artifact path escapes root');
    assert.ok(lstatSync(file).isFile() && canonical === file, 'Coverage artifact must be a regular canonical file');
    const data = readFileSync(file);
    observed.set(file, hash(data));
    return data;
  }
  const json = path => JSON.parse(read(path).toString('utf8'));
  function bound(artifact, path) {
    assert.equal(artifact?.path, path, 'Coverage artifact path differs');
    const data = read(path);
    assert.equal(hash(data), artifact.sha256, `Coverage artifact hash differs: ${path}`);
    return data;
  }
  try {
    expected ??= currentIdentity(root);
    assert.ok(expected.runId && expected.runId !== 'local' && expected.invocationId, 'Supervised source coverage run identity is required');
    const run = json('test-results/lane-provenance/run.json');
    sameIdentity(run, expected);
    const snapshot = sourceSnapshot(root);
    assert.equal(run.sourceSnapshot, snapshot, 'Source coverage snapshot differs from current source');
    function current() {
      const actual = currentIdentity(root);
      if (actual.runId !== 'local' || actual.invocationId) sameIdentity(actual, expected);
      else {
        assert.equal(actual.sourceSha, expected.sourceSha, 'Current source SHA differs');
        assert.equal(actual.dirty, expected.dirty, 'Current source dirty state differs');
      }
      assert.equal(sourceSnapshot(root), snapshot, 'Source coverage snapshot changed');
    }
    current();
    const allProduction = sourceCoverageInventory(root);
    const inventory = sourceCoverageInventory(root, 'combined'), inventoryHash = hash(bytes(inventory));
    const outsideMeasuredCapabilities = allProduction.filter(path => !inventory.includes(path));
    const contracts = json('tests/contracts.json');
    const merged = coverage.createCoverageMap({});
    const results = {}, warnings = [], invocations = new Set();
    for (const [layer, [contract, nativePath, witness]] of Object.entries(layers)) {
      const layerInventory = sourceCoverageInventory(root, layer);
      const { ownedCoverage, summary, provider } = verifyLayer({ root, layer, contract, nativePath, witness,
        json, bound, expected, snapshot, invocations, inventory: layerInventory, inventoryHash: hash(bytes(layerInventory)), contracts });
      merged.merge(ownedCoverage);
      results[layer] = { aggregate: summary.aggregate, mappedOwnedFiles: summary.mappedOwnedFiles, unmappedOwnedFiles: summary.unmappedOwnedFiles, nonmetricOwnedFiles: summary.nonmetricOwnedFiles, provider };
      warnings.push(...summary.mappingWarnings.map(warning => ({ layer, ...warning })));
    }
    // Istanbul maps contain FileCoverage instances: serialize through their public API.
    const mergedData = Object.fromEntries(merged.files().map(path => [path, merged.fileCoverageFor(path).toJSON()]));
    const { ownedCoverage, ...combined } = summarizeSourceCoverage({ root, rawCoverage: mergedData, ownedFiles: inventory, layer: 'combined' });
    const summary = { schemaVersion: 1, ...expected, sourceSnapshot: snapshot, scope, outsideMeasuredCapabilities, ownedInventorySha256: inventoryHash, layers: results, ...combined, mappingWarnings: warnings };
    const publicMap = coverage.createCoverageMap({});
    for (const [absolute, data] of Object.entries(ownedCoverage)) {
      const path = relative(root, absolute).split(sep).join('/');
      publicMap.addFileCoverage(Object.fromEntries(['statementMap', 'fnMap', 'branchMap', 's', 'f', 'b'].map(key => [key, data[key]]).concat([['path', path]])));
    }
    const context = report.createContext({ dir: staging, coverageMap: publicMap, sourceFinder: path => {
      assert.ok(Object.hasOwn(summary.sourceHashes, path), 'Unknown published source path');
      const source = read(path);
      assert.equal(hash(source), summary.sourceHashes[path], 'Published source hash differs');
      return source.toString();
    } });
    reports.create('html').execute(context);
    reports.create('lcovonly', { file: 'lcov.info' }).execute(context);
    reports.create('json', { file: 'coverage-final.json' }).execute(context);
    writeFileSync(resolve(staging, 'summary.json'), bytes(summary));
    const index = resolve(staging, 'index.html');
    writeFileSync(index, readFileSync(index, 'utf8').replace('<body>', `<body><p>${scope} Zero-total metrics in the authoritative summary are Unknown; standard Istanbul detail pages use their own empty-metric convention.</p>`));
    current();
    for (const [file, digest] of observed) assert.equal(hash(readFileSync(file)), digest, 'Coverage input hash changed during reporting');
    mkdirSync(dirname(output), { recursive: true });
    renameSync(staging, output);
    writeFileSync(summaryPath, bytes(summary));
    return summary;
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    rmSync(output, { recursive: true, force: true });
    rmSync(summaryPath, { force: true });
    throw error;
  }
}

export function attachSourceCoverageSection(root, expected) {
  root = realpathSync(root);
  const report = resolve(root, 'test-results/odhin/browser/index.html');
  const html = readFileSync(report, 'utf8');
  if (!html.includes('</body>') || html.includes('id="source-coverage-evidence"')) throw new Error('Cannot attach source coverage');
  let summary;
  try {
    summary = writeSourceCoverageReport(root, expected);
  } catch (error) {
    const unavailable = '<section id="source-coverage-evidence" data-evidence-state="unavailable"><h2>Source coverage</h2><p>Source coverage is unavailable because this run’s evidence could not be verified. No coverage or acceptance claim is made. Inspect the retained run diagnostics.</p></section>';
    try {
      writeFileSync(report, html.replace('</body>', `${unavailable}</body>`));
    } catch (writeError) {
      console.error('Unable to add unavailable source coverage to the failed run report:', writeError.code ?? 'write failed');
    }
    throw error;
  }
  writeFileSync(report, html.replace('</body>', `${renderCoverageSection(summary)}</body>`));
  return summary;
}

const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
function renderCells(aggregate) {
  return ['lines', 'statements', 'functions', 'branches'].map(key => {
    const metric = aggregate[key];
    let percentage = 'Unknown';
    if (metric.pct !== null) percentage = escape(metric.pct) + '%';
    return `<td>${percentage} (${metric.covered}/${metric.total})</td>`;
  }).join('');
}
export function renderCoverageSection(summary) {
  const rows = Object.entries(summary.layers || {}).map(([layer, result]) => `<tr><th scope="row">${escape(layer)}</th>${renderCells(result.aggregate)}</tr>`).join('');
  let warnings = '';
  if (summary.mappingWarnings.length) warnings = `<p>Provider remapping warnings; inspect details (${summary.mappingWarnings.length}). Counts are provider-mapped, not proof of precise source ranges.</p>`;
  const unmeasured = summary.outsideMeasuredCapabilities ?? [];
  const outside = unmeasured.length ? `<details><summary>Other production capabilities remain unmeasured (${unmeasured.length} sources)</summary><ul>${unmeasured.map(path => `<li><code>${escape(path)}</code></li>`).join('')}</ul></details>` : '';
  return `<section id="source-coverage-evidence"><h2>Source coverage</h2><p>${escape(summary.scope || scope)}</p><p>${summary.mappedOwnedFiles.length} mapped owned files; ${summary.unmappedOwnedFiles.length} sources without own native counters (erased declarations or pure barrels). Missing executable mappings block acceptance. ${summary.outsideMeasuredCapabilities?.length ?? 0} other production sources are unmeasured outside these capability metrics; no executable denominator is invented.</p><div class="feature-evidence-scroll" role="region" aria-label="Source coverage metrics" tabindex="0"><table><thead><tr><th scope="col">Layer</th><th scope="col">Lines</th><th scope="col">Statements</th><th scope="col">Functions</th><th scope="col">Branches</th></tr></thead><tbody>${rows}<tr><th scope="row">Combined</th>${renderCells(summary.aggregate)}</tr></tbody></table></div>${outside}${warnings}<p><a href="source-coverage/index.html">Open source coverage</a></p></section>`;
}
