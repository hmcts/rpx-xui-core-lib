import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectLoadingGraph } from './graph.mjs';
import { inspectTinyValidatorApplicationGraph } from './tiny-validator-graph.mjs';
import { browserOutcomes } from '../../scripts/check-contracts.mjs';

const titles = [
  'optimized installed package activates and reuses date and session chunks without losing host-owned form values',
  'optimized installed package contains a missing session chunk without losing the active form and restores availability in a fresh context'
];
const versions = { '@angular/cli': '22.3.0', '@angular/build': '22.3.0', '@angular/compiler-cli': '22.3.0', '@angular/compiler': '22.3.0', '@angular/core': '22.3.0', '@angular/forms': '22.3.0', typescript: '6.0.3' };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function productionAuditArgs(yarn) {
  return [yarn, 'npm', 'audit', '--all', '--recursive', '--environment', 'production', '--no-deprecations', '--json'];
}

export function verifyProductionBrowserOutcomes(outcomes) {
  const sourceFile = 'tests/packed-loading/production.spec.mjs';
  assert.deepEqual(outcomes.map(outcome => outcome.id).sort((left, right) => left.localeCompare(right)),
    titles.map(title => JSON.stringify(['chromium', title])).sort((left, right) => left.localeCompare(right)),
    'Both production browser contracts must run exactly once');
  assert.ok(outcomes.every(outcome => outcome.passed), 'Production loading cannot be skipped, retried or failed');
  assert.ok(outcomes.every(outcome => outcome.file === sourceFile), `Production loading evidence must come from ${sourceFile}`);
}

const tinyValidatorTitle = 'tiny installed validator updates form validity without loading another script';

export function verifyTinyValidatorBrowserOutcome(outcomes) {
  assert.deepEqual(outcomes.map(outcome => outcome.id), [JSON.stringify(['chromium', tinyValidatorTitle])], 'Tiny validator browser contract must run exactly once');
  assert.equal(outcomes[0].file, 'tests/packed-loading/validator.spec.mjs', 'Tiny validator evidence must come from its registered fixture test');
  assert.equal(outcomes[0].passed, true, 'Tiny validator browser proof cannot be skipped, retried or failed');
}

export async function verifyProductionLoading({ root, scratch, candidate, evidence, identity, packageSha256, env, run, check, availableLocalPort }) {
  const consumer = join(scratch, 'production-loading');
  const fixture = join(root, 'tests/fixtures/packed-loading');
  const yarn = join(root, '.yarn/releases/yarn-4.19.0.cjs');
  const installed = join(consumer, 'node_modules/@hmcts/rpx-xui-core-lib');
  const cli = join(consumer, 'node_modules/@angular/cli/bin/ng.js');
  await check('package.production-loading-admission', async () => {
    await mkdir(consumer);
    await cp(fixture, join(consumer, 'loading-host'), { recursive: true });
    await cp(join(fixture, 'production-package.json'), join(consumer, 'package.json'));
    await cp(join(fixture, 'production-yarn.lock'), join(consumer, 'yarn.lock'));
    await cp(join(fixture, 'angular.json'), join(consumer, 'angular.json'));
    await cp(candidate, join(consumer, 'candidate.tgz'));
    const manifestPath = join(consumer, 'package.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./candidate.tgz';
    await writeFile(manifestPath, JSON.stringify(manifest) + '\n');
    // Keep repository install policy; the existing runner invokes the pinned Yarn explicitly.
    await cp(join(root, '.yarnrc.yml'), join(consumer, '.yarnrc.yml'));
    // A fresh file: tarball must be fetched; update-lockfile mode can reuse a missing local cache entry.
    await run('production-loading-lock', [yarn, 'install', '--no-immutable'], consumer);
    const locked = await readFile(join(consumer, 'yarn.lock'));
    await run('production-loading-immutable', [yarn, 'install', '--immutable'], consumer);
    assert.deepEqual(await readFile(join(consumer, 'yarn.lock')), locked, 'Immutable production admission changed its lock');
    await run('production-loading-audit', productionAuditArgs(yarn), consumer);
    const toolingDependencyResolutions = JSON.parse(await readFile(join(consumer, 'package.json'), 'utf8')).resolutions;
    assert.equal((await lstat(installed)).isSymbolicLink(), false, 'Production Core must be physically installed');
    assert.equal(await realpath(installed), installed, 'Production Core cannot resolve through a workspace link');
    await Promise.all(Object.entries(versions).map(async ([name, version]) => {
      const directory = join(consumer, 'node_modules', name);
      const [metadata, manifest] = await Promise.all([lstat(directory), readFile(join(directory, 'package.json'), 'utf8')]);
      assert.equal(metadata.isSymbolicLink(), false, `${name} must be physically installed`);
      assert.equal(JSON.parse(manifest).version, version, `${name} version differs`);
    }));
    await Promise.all(['forms-validation', 'case-editor-date', 'case-session-error'].map(async entry => {
      const member = 'fesm2022/hmcts-rpx-xui-core-lib-' + entry + '.mjs';
      const packed = spawnSync('/usr/bin/tar', ['-xOf', candidate, 'package/' + member]);
      assert.equal(packed.status, 0, 'Production entry must be extractable');
      assert.deepEqual(await readFile(join(installed, member)), packed.stdout, 'Production installed entry differs from its archive');
    }));
    await cp(join(consumer, 'package.json'), join(evidence, 'production-loading-package.json'));
    await cp(join(consumer, 'yarn.lock'), join(evidence, 'production-loading-yarn.lock'));
    await writeFile(join(evidence, 'production-loading-admission.json'), JSON.stringify({ ...identity, packageSha256, versions, toolingDependencyResolutions, lockSha256: hash(locked), physicalInstall: true, scope: 'Composed validation+i18n startup preconfigured for lazy date/session, including Dexie/Luxon; not a validator-only minimum, full Palette or consumer release admission' }) + '\n');
  });

  const builder = 'application';
  const name = 'production-' + builder;
  const output = join(consumer, name);
  const directory = join(output, 'browser');
  /** @type {{builder: 'application', statsPath: string}} */
  const options = { builder, statsPath: join(output, 'browser-stats.json') };
  const verifyBrowser = async (graph, suffix = '') => {
    env.CORE_LOADING_HOST = directory;
    env.CORE_LOADING_ID = randomUUID();
    env.CORE_LOADING_PORT = await availableLocalPort();
    env.CORE_LOADING_REPORT = join(evidence, name + suffix + '-browser.json');
    env.CORE_LOADING_OUTPUT = join(evidence, name + suffix + '-browser');
    env.CORE_DATE_CHUNK = graph.date;
    env.CORE_SESSION_CHUNK = graph.session;
    env.CORE_PRODUCTION_BUILDER = builder;
    try {
      await run(name + suffix + '-browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'production.spec.mjs'], root);
      const outcomes = browserOutcomes(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')), 'packedLoading');
      verifyProductionBrowserOutcomes(outcomes);
    } finally {
      for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT', 'CORE_DATE_CHUNK', 'CORE_SESSION_CHUNK', 'CORE_PRODUCTION_BUILDER']) delete env[key];
    }
  };
  await check('package.production-loading-' + builder, async () => {
    await run(name + '-build', [cli, 'run', 'loading-host:' + name], consumer, 0, 10 * 60_000);
    const graph = inspectLoadingGraph(directory, options);
    await cp(output, join(evidence, name), { recursive: true });
    await writeFile(join(evidence, name + '-graph.json'), JSON.stringify({ ...identity, packageSha256, fixtureProfile: 'composed-validation-i18n-startup', ...graph }) + '\n');
    await verifyBrowser(graph);
  });
  await check('package.production-loading-' + builder + '-eager-fault', async () => {
    const entry = join(consumer, 'loading-host/production-main.ts');
    const original = await readFile(entry);
    try {
      await writeFile(entry, Buffer.concat([original, Buffer.from("\nimport { DateInputComponent } from '@hmcts/rpx-xui-core-lib/case/editor-date';\nconsole.log(DateInputComponent);\n")]));
      await run(name + '-mutant-build', [cli, 'run', 'loading-host:' + name], consumer, 0, 10 * 60_000);
      assert.throws(() => inspectLoadingGraph(directory, options), /Date entry must not be in the initial static graph/, 'A compiled eager-date fault must be caught by actual retained-code exclusion');
    } finally { await writeFile(entry, original); }
    assert.deepEqual(await readFile(entry), original, 'Eager-date fixture restoration differs');
    await run(name + '-restored-build', [cli, 'run', 'loading-host:' + name], consumer, 0, 10 * 60_000);
    const restoredGraph = inspectLoadingGraph(directory, options);
    await verifyBrowser(restoredGraph, '-restored');
    await writeFile(join(evidence, name + '-eager-fault.json'), JSON.stringify({ ...identity, packageSha256, builder, compiledMutation: true, detected: true, restoredGraphPassed: true, restoredBrowserPassed: true, reason: 'Date entry must not be in the initial static graph' }) + '\n');
  });

  await check('package.production-loading-tiny-validator-application', async () => {
    const target = 'production-tiny-validator';
    const output = join(consumer, target);
    const directory = join(output, 'browser');
    const graph = inspectTinyValidatorApplicationGraph;
    await run(target + '-build', [cli, 'run', 'loading-host:' + target], consumer, 0, 10 * 60_000);
    const result = graph(directory, join(output, 'browser-stats.json'));
    await writeFile(join(evidence, target + '-graph.json'), JSON.stringify({ ...identity, packageSha256, fixtureProfile: 'tiny-validator', ...result }) + '\n');

    env.CORE_LOADING_HOST = directory;
    env.CORE_LOADING_ID = randomUUID();
    env.CORE_LOADING_PORT = await availableLocalPort();
    env.CORE_LOADING_REPORT = join(evidence, target + '-browser.json');
    env.CORE_LOADING_OUTPUT = join(evidence, target + '-browser');
    env.CORE_PRODUCTION_BUILDER = builder;
    try {
      await run(target + '-browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'validator.spec.mjs'], root);
      const outcomes = browserOutcomes(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')), 'packedLoading');
      verifyTinyValidatorBrowserOutcome(outcomes);
    } finally {
      for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT', 'CORE_PRODUCTION_BUILDER']) delete env[key];
    }
  });
}
