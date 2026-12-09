import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectLoadingGraph } from './packed-loading/graph.mjs';
import { inspectTinyValidatorApplicationGraph } from './packed-loading/tiny-validator-graph.mjs';
import { productionAuditArgs, verifyProductionBrowserOutcomes, verifyTinyValidatorBrowserOutcome } from './packed-loading/production.mjs';

test('production package audit excludes development-only build tooling', () => {
  assert.deepEqual(productionAuditArgs('yarn.cjs'), [
    'yarn.cjs', 'npm', 'audit', '--all', '--recursive', '--environment', 'production', '--no-deprecations', '--json'
  ]);
});

test('production browser admission requires both exact passing cases once from its registered source file', () => {
  const file = 'tests/packed-loading/production.spec.mjs';
  const outcomes = [
    'optimized installed package activates and reuses date and session chunks without losing host-owned form values',
    'optimized installed package contains a missing session chunk without losing the active form and restores availability in a fresh context'
  ].map(title => ({ id: JSON.stringify(['chromium', title]), file, passed: true }));
  assert.doesNotThrow(() => verifyProductionBrowserOutcomes(outcomes));
  for (const invalid of [outcomes.slice(0, 1), [...outcomes, outcomes[1]], [outcomes[0], outcomes[0]],
    [outcomes[0], { ...outcomes[1], passed: false }], [outcomes[0], { ...outcomes[1], id: 'unlisted' }],
    [outcomes[0], { ...outcomes[1], file: 'tests/packed-loading/filter.spec.mjs' }]]) {
    assert.throws(() => verifyProductionBrowserOutcomes(invalid));
  }
});

test('tiny validator browser gate requires its single Chromium contract from the registered source', () => {
  const title = 'tiny installed validator updates form validity without loading another script';
  const outcome = { id: JSON.stringify(['chromium', title]), file: 'tests/packed-loading/validator.spec.mjs', passed: true };
  assert.doesNotThrow(() => verifyTinyValidatorBrowserOutcome([outcome]));
  for (const invalid of [[], [outcome, outcome], [{ ...outcome, passed: false }], [{ ...outcome, file: 'tests/packed-loading/production.spec.mjs' }]]) {
    assert.throws(() => verifyTinyValidatorBrowserOutcome(invalid));
  }
});

const owners = {
  validation: 'node_modules/@hmcts/rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-forms-validation.mjs',
  date: 'node_modules/@hmcts/rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-case-editor-date.mjs',
  session: 'node_modules/@hmcts/rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-case-session-error.mjs',
};
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'production-loading-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const emit = (name, code, sources, mappings = 'AAAA') => {
    writeFileSync(join(directory, name), code);
    writeFileSync(join(directory, name + '.map'), JSON.stringify({ version: 3, file: name, names: [], sources, mappings }));
  };
  emit('main-a.js', 'import("./date.js");import("./session.js");export const v=1;', [owners.validation]);
  emit('date.js', 'export const d=1;', [owners.date]);
  emit('session.js', 'export const s=1;', [owners.session]);
  writeFileSync(join(directory, 'stats.json'), JSON.stringify({ outputs: {
    'main-a.js': { entryPoint: 'loading-host/production-main.ts', inputs: { [owners.validation]: { bytesInOutput: 10 } } }, 'date.js': { inputs: { [owners.date]: { bytesInOutput: 10 } } }, 'session.js': { inputs: { [owners.session]: { bytesInOutput: 10 } } },
  } }));
  return { directory, emit };
}

test('production graph rejects date source-map metadata without any retained generated date code', t => {
  const { directory, emit } = fixture(t);
  emit('date.js', '// date file is only unused metadata\nexport const d=1;', [owners.date, 'unrelated.js'], ';ACAA');
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /date.*retained generated/i);
});

test('production graph rejects comments mapped to date as proof of executable owner code', t => {
  const { directory, emit } = fixture(t);
  emit('date.js', '// original date comment\nexport const d=1;', [owners.date, 'unrelated.js'], 'AAAA;ACAA');
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /date.*retained generated/i);
});

test('production application fixture keeps its physical builder and keeps strict optimized AOT settings', () => {
  const config = JSON.parse(readFileSync(new URL('./fixtures/packed-loading/angular.json', import.meta.url), 'utf8'));
  for (const [target, builder] of [['production-application', '@angular/build:application']]) {
    const actual = config.projects['loading-host'].architect[target];
    assert.ok(actual, `Missing ${target}`);
    assert.equal(actual.builder, builder);
    assert.equal(actual.options.optimization, true);
    assert.equal(actual.options.aot, true);
    const types = JSON.parse(readFileSync(new URL('./fixtures/packed-loading/' + actual.options.tsConfig.split('/').at(-1), import.meta.url), 'utf8'));
    assert.equal(types.compilerOptions.strict, true);
    assert.equal(types.compilerOptions.skipLibCheck, false);
  }
});

test('tiny validator is a separate strict application-builder target without new builder dependencies', () => {
  const config = JSON.parse(readFileSync(new URL('./fixtures/packed-loading/angular.json', import.meta.url), 'utf8'));
  const actual = config.projects['loading-host'].architect['production-tiny-validator'];
  assert.ok(actual, 'Missing production-tiny-validator target');
  assert.equal(actual.builder, '@angular/build:application');
  assert.equal(actual.options.browser, 'loading-host/validator-main.ts');
  assert.equal(actual.options.aot, true);
  assert.equal(actual.options.optimization, true);
  assert.deepEqual(actual.options.index, { input: 'loading-host/validator-index.html', output: 'index.html' });
  const types = JSON.parse(readFileSync(new URL('./fixtures/packed-loading/tsconfig.validator.json', import.meta.url), 'utf8'));
  const packageJson = JSON.parse(readFileSync(new URL('./fixtures/packed-loading/production-package.json', import.meta.url), 'utf8'));
  assert.deepEqual(types.files, ['validator-main.ts']);
  assert.equal(packageJson.devDependencies['@angular-devkit/build-angular'], undefined);
  assert.equal(packageJson.devDependencies['@angular/build'], '20.3.43');
});

test('production application graph binds real minified tokens and follows static shared imports', t => {
  const { directory, emit } = fixture(t);
  emit('main-a.js', 'import"./shared.js";import("./date.js");import("./session.js");', ['host.ts']);
  emit('shared.js', 'let v=1;export{v};', [owners.validation]);
  const statsFile = join(directory, 'stats.json');
  const stats = JSON.parse(readFileSync(statsFile, 'utf8'));
  stats.outputs['shared.js'] = { inputs: { [owners.validation]: { bytesInOutput: 8 } } };
  writeFileSync(statsFile, JSON.stringify(stats));
  const graph = inspectLoadingGraph(directory, { builder: 'application' });
  assert.deepEqual(graph.initial, ['main-a.js', 'shared.js']);
  assert.equal(graph.date, 'date.js');
  assert.equal(graph.session, 'session.js');
  assert.ok(graph.mappings['shared.js'].retained[owners.validation] > 0);
  assert.match(graph.attributionScope, /not exact retained-byte/);
});

test('production application graph rejects actual date code in a transitive initial chunk', t => {
  const { directory, emit } = fixture(t);
  emit('main-a.js', 'import"./date.js";export const v=1;', [owners.validation]);
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /Date entry must not/);
});

test('tiny validator application graph requires only the Forms validator in initial chunks', t => {
  const directory = mkdtempSync(join(tmpdir(), 'tiny-validator-application-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, 'main.js'), 'import "./shared.js";');
  writeFileSync(join(directory, 'shared.js'), 'let valid=1;export{valid};');
  const statsPath = join(directory, 'stats.json');
  const stats = { outputs: {
    'main.js': { entryPoint: 'loading-host/validator-main.ts', inputs: { 'loading-host/validator-main.ts': { bytesInOutput: 3 } } },
    'shared.js': { inputs: { [owners.validation]: { bytesInOutput: 9 } } },
  } };
  writeFileSync(statsPath, JSON.stringify(stats));
  const graph = inspectTinyValidatorApplicationGraph(directory, statsPath);
  assert.deepEqual(graph.initial, ['main.js', 'shared.js']);
  assert.deepEqual(graph.coreModules, [owners.validation]);
  assert.deepEqual(graph.initialCoreFiles, ['shared.js']);
  stats.outputs['lazy.js'] = { inputs: { [owners.session]: { bytesInOutput: 5 } } };
  writeFileSync(join(directory, 'lazy.js'), 'export const session=1;');
  writeFileSync(statsPath, JSON.stringify(stats));
  assert.throws(() => inspectTinyValidatorApplicationGraph(directory, statsPath), /unrelated Core entries/);
});

test('tiny validator application graph requires positive builder stats for every emitted JavaScript chunk', t => {
  const directory = mkdtempSync(join(tmpdir(), 'tiny-validator-application-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, 'main.js'), 'export const valid=1;');
  writeFileSync(join(directory, 'unreported.js'), 'export const unreported=1;');
  const statsPath = join(directory, 'stats.json');
  const main = { 'main.js': { entryPoint: 'loading-host/validator-main.ts', inputs: { [owners.validation]: { bytesInOutput: 9 } } } };
  writeFileSync(statsPath, JSON.stringify({ outputs: main }));
  assert.throws(() => inspectTinyValidatorApplicationGraph(directory, statsPath), /Missing positive builder module evidence for emitted chunk: unreported\.js/);
  const noPositiveEvidenceStats = [
    { ...main, 'unreported.js': { inputs: {} } },
    { ...main, 'unreported.js': { inputs: { [owners.session]: { bytesInOutput: 0 } } } },
  ];
  for (const outputs of noPositiveEvidenceStats) {
    writeFileSync(statsPath, JSON.stringify({ outputs }));
    assert.throws(() => inspectTinyValidatorApplicationGraph(directory, statsPath), /Missing positive builder module evidence for emitted chunk: unreported\.js/);
  }
});

test('production graph rejects missing stats, emitted chunks and source maps', t => {
  const { directory } = fixture(t);
  const stats = join(directory, 'stats.json');
  writeFileSync(stats, JSON.stringify({ outputs: { 'missing.js': { entryPoint: 'loading-host/production-main.ts' } } }));
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /Missing emitted initial chunk/);
  writeFileSync(stats, JSON.stringify({}));
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /Missing application output stats/);
  rmSync(join(directory, 'date.js.map'));
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /ENOENT/);
});

test('production graph rejects actually emitted full-editor code while ignoring unused heavy source metadata', t => {
  const { directory, emit } = fixture(t);
  const heavy = 'node_modules/@hmcts/rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs';
  emit('date.js', 'export const d=1;', [owners.date, heavy]);
  assert.doesNotThrow(() => inspectLoadingGraph(directory, { builder: 'application' }));
  emit('heavy.js', 'export const palette=1;', [heavy]);
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /Forbidden retained production owner/);
});

test('production graph does not carry a mapped comment across an unmapped generated line', t => {
  const { directory, emit } = fixture(t);
  emit('date.js', '// mapped date metadata\nexport const d=1;', [owners.date], 'AAAA');
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /date.*retained generated/i);
});


test('production graph crosschecks forbidden positive builder inputs even when their generated mapping is absent', t => {
  const { directory, emit } = fixture(t);
  emit('extra.js', 'let x=1;', ['unrelated.js']);
  const file = join(directory, 'stats.json');
  const stats = JSON.parse(readFileSync(file, 'utf8'));
  stats.outputs['extra.js'] = { inputs: { 'node_modules/@hmcts/rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs': { bytesInOutput: 8 } } };
  writeFileSync(file, JSON.stringify(stats));
  assert.throws(() => inspectLoadingGraph(directory, { builder: 'application' }), /Forbidden retained production owner/);
});

test('production token attribution preserves actual validator code after a regex containing a backtick', t => {
  const { directory, emit } = fixture(t);
  emit('main-a.js', 'const expression=/[`]/;\nimport("./date.js");import("./session.js");export const v=1;', ['host.ts', owners.validation], 'AAAA;ACAA');
  assert.doesNotThrow(() => inspectLoadingGraph(directory, { builder: 'application' }));
});


test('production graph orders mixed-case and digit chunk names by UTF-16 rather than locale or numeric order', t => {
  const { directory, emit } = fixture(t);
  const names = ['alpha2.js', 'Zebra9.js', 'alpha10.js', 'BETA3.js', '09-first.js'];
  const statsFile = join(directory, 'stats.json');
  const stats = JSON.parse(readFileSync(statsFile, 'utf8'));
  for (const name of names) {
    emit(name, 'export const value=1;', ['host-helper.ts']);
    stats.outputs[name] = { inputs: { 'host-helper.ts': { bytesInOutput: 8 } } };
  }
  emit('main-a.js', names.map(name => `import "./${name}";`).join('') + 'import("./date.js");import("./session.js");export const v=1;', [owners.validation]);
  writeFileSync(statsFile, JSON.stringify(stats));
  assert.deepEqual(inspectLoadingGraph(directory, { builder: 'application' }).initial,
    ['09-first.js', 'BETA3.js', 'Zebra9.js', 'alpha10.js', 'alpha2.js', 'main-a.js']);
});
