import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createRequire, findPackageJSON } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';

const require = createRequire(import.meta.url);
const eslint = createRequire(require.resolve('eslint'));
const configArray = createRequire(eslint.resolve('@eslint/config-array'));
const typescriptEslint = createRequire(require.resolve('typescript-eslint'));
const estree = createRequire(typescriptEslint.resolve('@typescript-eslint/typescript-estree'));
const cli = createRequire(require.resolve('@angular/cli/package.json'));
const nodeWorkspace = createRequire(new URL('../projects/core-lib/node/package.json', import.meta.url));
const { glob } = createRequire(nodeWorkspace.resolve('jest-config'))('glob');
const { Minimatch, minimatch } = eslint('minimatch');
const reviewedToolingVersions = Object.freeze({
  tar: new Map([
    ['npm:tar@8.2.2', '8.2.2'],
    ['npm:tar@8.2.3', '8.2.3'],
  ]),
  minimatch: new Map([
    ['11.0.30', '11.0.30'],
    ['11.0.31', '11.0.31'],
  ]),
  glob: new Map([
    ['15.0.20', '15.0.20'],
  ]),
  'js-yaml': new Map([
    ['npm:js-yaml@3.15.3', '3.15.3'],
  ]),
});

function reviewedToolingVersion(name, resolution) {
  const version = reviewedToolingVersions[name]?.get(resolution);
  assert.ok(version, `Only reviewed exact ${name} resolutions are accepted; received ${resolution}`);
  return version;
}

async function fixture(/** @type {import('node:test').TestContext} */ t) {
  const root = await mkdtemp(join(tmpdir(), 'core-tooling-security-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('only explicitly reviewed exact versions are accepted for tooling overrides', () => {
  assert.equal(reviewedToolingVersion('tar', 'npm:tar@8.2.2'), '8.2.2');
  assert.equal(reviewedToolingVersion('tar', 'npm:tar@8.2.3'), '8.2.3');
  assert.equal(reviewedToolingVersion('minimatch', '11.0.30'), '11.0.30');
  assert.equal(reviewedToolingVersion('glob', '15.0.20'), '15.0.20');
  assert.equal(reviewedToolingVersion('js-yaml', 'npm:js-yaml@3.15.3'), '3.15.3');
  assert.throws(() => reviewedToolingVersion('tar', 'npm:tar@8.2.0'), /Only reviewed exact tar resolutions/);
  assert.throws(() => reviewedToolingVersion('minimatch', '11.0.22'), /Only reviewed exact minimatch resolutions/);
  assert.throws(() => reviewedToolingVersion('tar', 'npm:tar@8.2.4'), /Only reviewed exact tar resolutions/);
  assert.throws(() => reviewedToolingVersion('minimatch', '11.0.28'), /Only reviewed exact minimatch resolutions/);
  assert.throws(() => reviewedToolingVersion('minimatch', '11.0.29'), /Only reviewed exact minimatch resolutions/);
  assert.throws(() => reviewedToolingVersion('glob', '15.0.5'), /Only reviewed exact glob resolutions/);
  assert.throws(() => reviewedToolingVersion('glob', '14.0.9'), /Only reviewed exact glob resolutions/);
  assert.throws(() => reviewedToolingVersion('js-yaml', 'npm:js-yaml@3.15.2'), /Only reviewed exact js-yaml resolutions/);
  assert.throws(() => reviewedToolingVersion('minimatch', '11.0'), /Only reviewed exact minimatch resolutions/);
});

test('only the reviewed dependency parents receive pinned resolutions', () => {
  const manifest = require('../package.json');
  const tarVersion = reviewedToolingVersion('tar', manifest.resolutions.tar);
  const minimatchVersion = reviewedToolingVersion(
    'minimatch',
    manifest.resolutions['eslint@npm:10.17.0/minimatch'],
  );
  const jsYamlVersion = reviewedToolingVersion(
    'js-yaml',
    manifest.resolutions['@istanbuljs/load-nyc-config@npm:1.1.0/js-yaml'],
  );
  const globVersion = reviewedToolingVersion('glob', manifest.resolutions['glob@npm:^7.1.3']);
  assert.equal(manifest.devDependencies.eslint, '10.17.0');
  assert.equal(manifest.devDependencies['typescript-eslint'], '8.77.0');
  assert.equal(require('typescript-eslint/package.json').version, '8.77.0');
  assert.equal(typescriptEslint('@typescript-eslint/typescript-estree/package.json').version, '8.77.0');
  assert.deepEqual(manifest.resolutions, {
    'prosemirror-history': '1.5.3',
    'prosemirror-model': '1.26.0',
    tar: manifest.resolutions.tar,
    'cross-spawn': '7.1.2',
    'semver@npm:7.7.2': 'npm:7.8.6',
    'vite@npm:7.3.7': 'npm:vite@7.3.8',
    'engine.io-client@npm:6.6.8/ws': '8.23.4',
    '@vitest/browser@npm:4.1.12/ws': '8.23.4',
    'eslint@npm:10.17.0/minimatch': minimatchVersion,
    '@eslint/config-array@npm:0.23.7/minimatch': minimatchVersion,
    '@typescript-eslint/typescript-estree@npm:8.77.0/minimatch': minimatchVersion,
    'dompurify@npm:^3.3.3': 'npm:dompurify@3.5.2',
    '@hmcts/media-viewer@npm:4.2.50-upgrade-angular-22.0': 'patch:@hmcts/media-viewer@npm%3A4.2.50-upgrade-angular-22.0#~/.yarn/patches/hmcts-media-viewer-4.2.50-angular22-pdf-worker.patch',
    '@istanbuljs/load-nyc-config@npm:1.1.0/js-yaml': 'npm:js-yaml@3.15.3',
    'glob@npm:^7.1.3': globVersion,
    'glob@npm:^7.1.4': globVersion,
    'glob@npm:^7.2.3': globVersion,
    '@jest/reporters@npm:30.5.2/glob': globVersion,
    'jest-config@npm:30.5.2/glob': globVersion,
    'jest-runtime@npm:30.5.2/glob': globVersion,
    'test-exclude@npm:7.0.2/glob': globVersion,
    'test-exclude@npm:7.0.2/minimatch': minimatchVersion,
    'jest-config@npm:30.5.2/deepmerge': 'npm:@shivammathur/deepmerge@4.3.2',
    'exceljs@npm:4.4.0/uuid': '11.1.1',
    'exceljs@npm:4.4.0/unzipper': '0.12.5',
    'beasties@npm:0.5.5': 'npm:beasties@0.5.7',
    '@oxc-parser/binding-wasm32-wasi@npm:0.158.0/@emnapi/core': '2.0.0-beta.2',
    '@oxc-parser/binding-wasm32-wasi@npm:0.158.0/@emnapi/runtime': '2.0.0-beta.2',
    // Keep the patched body-parser floor scoped to the tested Express 5.3 server cohort.
    'express@npm:5.3.0/body-parser': '^2.4.0',
    // Angular's persistent compiler cache crashes with LMDB 3.4.2 on macOS arm64 under Node 24.
    'lmdb': '3.5.12',
    '@lmdb/lmdb-darwin-arm64': '3.5.12',
    '@lmdb/lmdb-darwin-x64': '3.5.12',
    '@lmdb/lmdb-linux-arm': '3.5.12',
    '@lmdb/lmdb-linux-arm64': '3.5.12',
    '@lmdb/lmdb-linux-x64': '3.5.12',
    '@lmdb/lmdb-win32-arm64': '3.5.12',
    '@lmdb/lmdb-win32-x64': '3.5.12',
  });
  const angularBuildPackage = require.resolve('@angular/build/package.json');
  const angularBuild = createRequire(angularBuildPackage);
  assert.equal(require('@angular/build/package.json').version, '22.3.2');
  assert.equal(require('@angular/cli/package.json').version, '22.3.2');
  assert.equal(require('ng-packagr/package.json').version, '22.3.0');
  assert.equal(require('ngx-markdown/package.json').version, '22.1.1');
  assert.equal(require('marked/package.json').version, '18.4.5');
  for (const parent of [angularBuild, cli]) assert.equal(parent('semver/package.json').version, '7.8.6');
  for (const parent of [eslint, configArray, estree]) assert.equal(parent('minimatch/package.json').version, minimatchVersion);
  const htmlParser = createRequire(require.resolve('node-html-parser'));
  assert.equal(require('../node_modules/node-html-parser/package.json').version, '9.0.23');
  assert.equal(require('../node_modules/domutils/package.json').version, '4.1.2');
  assert.equal(htmlParser('css-what/package.json').version, '8.1.0');
  const beasties = createRequire(angularBuild.resolve('beasties'));
  const beastiesPackage = findPackageJSON('beasties', angularBuildPackage);
  assert.ok(beastiesPackage);
  assert.equal(JSON.parse(fs.readFileSync(beastiesPackage, 'utf8')).version, '0.5.7');
  assert.equal(beasties('css-what/package.json').version, '8.1.0');
  assert.equal(createRequire(beasties.resolve('css-select'))('css-what/package.json').version, '8.1.0');
  const lock = require('js-yaml').load(fs.readFileSync(new URL('../yarn.lock', import.meta.url), 'utf8'));
  for (const absent of ['pacote', 'npm-packlist', 'cacache', 'ignore-walk', '@npmcli/package-json', '@tufjs/models', 'mermaid', 'hono']) {
    assert.equal(Object.keys(lock).some(descriptor => descriptor.startsWith(`${absent}@`)), false, `${absent} has no reviewed Angular 22 parent`);
  }
  assert.equal(lock['css-what@npm:^8.0.0'].version, '8.1.0');
  assert.equal(lock['@angular/build@npm:22.3.2'].dependencies.beasties, 'npm:0.5.5');
  const oxcWasi = lock['@oxc-parser/binding-wasm32-wasi@npm:0.158.0'];
  const wasmRuntime = lock['@napi-rs/wasm-runtime@npm:~1.2.7'];
  const semver = require('semver');
  for (const name of ['@emnapi/core', '@emnapi/runtime']) {
    const selection = manifest.resolutions[`@oxc-parser/binding-wasm32-wasi@npm:0.158.0/${name}`];
    assert.equal(oxcWasi.dependencies[name], 'npm:2.0.0-alpha.6');
    assert.equal(lock[`${name}@npm:${selection}`].version, '2.0.0-beta.2');
    assert.equal(lock[`${name}@npm:2.0.0-alpha.6`], undefined);
    assert.ok(semver.satisfies(selection, wasmRuntime.peerDependencies[name]), `${name} must satisfy the installed WASI runtime`);
  }
  assert.equal(require('katex/package.json').version, '0.19.4');
  assert.equal(manifest.devDependencies['marked-katex-extension'], '5.1.13');
  assert.equal(require('tar/package.json').version, tarVersion);
  assert.equal(
    createRequire(nodeWorkspace.resolve('@istanbuljs/load-nyc-config/package.json'))('js-yaml/package.json').version,
    jsYamlVersion,
  );
  assert.equal(createRequire(nodeWorkspace.resolve('jest-config'))('glob/package.json').version, globVersion);
  for (const parent of ['@jest/reporters', 'jest-config', 'jest-runtime', 'test-exclude']) {
    assert.equal(createRequire(nodeWorkspace.resolve(parent))('glob/package.json').version, globVersion);
  }
  assert.equal(reviewedToolingVersion('minimatch', '11.0.31'), '11.0.31');
  assert.equal(createRequire(nodeWorkspace.resolve('test-exclude'))('minimatch/package.json').version, minimatchVersion);
  const patchedMerge = createRequire(nodeWorkspace.resolve('jest-config'))('deepmerge/package.json');
  assert.equal(patchedMerge.name, '@shivammathur/deepmerge');
  assert.equal(patchedMerge.version, '4.3.2');
  const legacyGlobConsumers = [
    createRequire(require.resolve('archiver-utils/package.json')),
    createRequire(createRequire(require.resolve('zip-stream/package.json')).resolve('archiver-utils/package.json')),
  ];
  for (const parent of legacyGlobConsumers) {
    assert.equal(parent('glob/package.json').version, globVersion);
    assert.equal(reviewedToolingVersion('minimatch', parent('minimatch/package.json').version), parent('minimatch/package.json').version);
  }
});

test('the package age gate stays enabled with only the approved exact temporary exceptions', () => {
  const config = require('js-yaml').load(fs.readFileSync(new URL('../.yarnrc.yml', import.meta.url), 'utf8'));
  assert.equal(config.npmMinimalAgeGate, '1d');
  assert.deepEqual(config.npmPreapprovedPackages, [
    '@angular/cdk@22.3.5',
    '@angular/material@22.3.5',
    '@angular/material-moment-adapter@22.3.5',
  ]);
});

test('glob absolute ignores remain effective when paths contain braces', async t => {
  const root = await fixture(t);
  const project = join(root, 'project-{7,8}');
  await mkdir(project);
  await writeFile(join(project, 'keep.txt'), 'keep');
  await writeFile(join(project, 'skip.log'), 'skip');
  for (const parent of [
    createRequire(require.resolve('archiver-utils/package.json')),
    createRequire(createRequire(require.resolve('zip-stream/package.json')).resolve('archiver-utils/package.json')),
  ]) {
    assert.deepEqual(parent('glob').sync('*', {
      cwd: project,
      root: project,
      ignore: ['/skip.log'],
    }), ['keep.txt']);
  }
});

test('LMDB platform overrides retain the wrapper declared optional dependency cohort', () => {
  const manifest = require('../package.json');
  // Read metadata only: loading the native module belongs after integrity verification.
  const wrapper = JSON.parse(fs.readFileSync(new URL('../node_modules/lmdb/package.json', import.meta.url), 'utf8'));
  assert.equal(wrapper.version, manifest.resolutions.lmdb);
  const platforms = Object.entries(wrapper.optionalDependencies).filter(([name]) => name.startsWith('@lmdb/'));
  assert.ok(platforms.length > 0, 'LMDB must declare its native platform dependencies');
  for (const [name, version] of platforms) {
    assert.ok(typeof version === 'string', 'LMDB platform dependencies must declare version strings');
    assert.match(version, /^\d+\.\d+\.\d+$/, 'Review the LMDB cohort policy if upstream stops using exact optional versions');
    assert.equal(manifest.resolutions[name], version, `${name} must match the installed wrapper declared cohort`);
  }
});

test('glob applies its brace expansion bound to ignore patterns', async t => {
  const root = await fixture(t);
  await writeFile(join(root, 'file.txt'), '');
  const payload = Array.from({ length: 14 }, (_, i) => `**/../x${i}/y${i}`).join('/');
  assert.throws(() => glob.sync('*', { cwd: root, ignore: [payload] }), /too many patterns/i);
});

test('ESLint preserves recursive and dot-file discovery, ignores and real rule failures', async t => {
  const root = await fixture(t);
  for (const path of ['src/nested', 'dist']) await mkdir(join(root, path), { recursive: true });
  for (const [path, code] of Object.entries({
    'src/good.ts': 'export const answer: number = 42;',
    'src/nested/bad.ts': 'const unused: number = 42;',
    'src/nested/.hidden.ts': 'export const hidden: number = 1;',
    'dist/generated.ts': 'const ignored: number = 1;',
  })) await writeFile(join(root, path), code);
  const lint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: [
    { ignores: ['dist/**'] }, ...tseslint.configs.recommended,
  ] });
  const results = await lint.lintFiles(['**/*.ts']);
  assert.deepEqual(results.map(result => result.filePath.slice(root.length + 1)).sort(), [
    'src/good.ts', 'src/nested/.hidden.ts', 'src/nested/bad.ts',
  ]);
  assert.equal(results.reduce((total, result) => total + result.errorCount, 0), 1);
  assert.equal(results.find(result => result.errorCount).messages[0].ruleId, '@typescript-eslint/no-unused-vars');
  assert.equal(await lint.isPathIgnored(join(root, 'dist/generated.ts')), true);
});

test('the TypeScript project service retains its allowed-file glob boundary', async t => {
  const root = await fixture(t);
  await mkdir(join(root, 'src'));
  const code = 'export const answer: number = 42;';
  await writeFile(join(root, 'src/allowed.ts'), code);
  const parser = require('@typescript-eslint/parser');
  const options = { tsconfigRootDir: root, projectService: { allowDefaultProject: ['src/*.ts'] } };
  assert.ok(parser.parseForESLint(code, { ...options, filePath: join(root, 'src/allowed.ts') }).services.program);
  assert.throws(() => parser.parseForESLint(code, { ...options, filePath: join(root, 'outside.ts') }), /not found by the project service|allowDefaultProject/);
});

test('reviewed minimatch APIs preserve matching and reject excessive optimization work', () => {
  for (const [path, pattern, options, expected] of /** @type {[string, string, object, boolean][]} */ ([
    ['src/nested/.hidden.ts', '**/*.ts', { dot: true }, true],
    ['src/nested/.hidden.ts', '**/*.ts', {}, false],
    ['src/file.ts', '**/*.{ts,mjs,cjs}', { dot: true }, true],
    ['src/nested/file.ts', 'src/**/*.ts', { dot: true }, true],
    ['src/nested/file.ts', 'src/*.ts', { dot: true }, false],
    ['README.md', '{README,README.*}', { nocase: true }, true],
  ])) {
    assert.equal(minimatch(path, pattern, options), expected);
    assert.equal(new Minimatch(pattern, options).match(path), expected);
  }
  assert.equal(new Minimatch('src/**/*.ts', { dot: true }).match('src/nested', true), true);
  assert.throws(() => new Minimatch(Array(15).fill('**/../a/b').join('/'), { optimizationLevel: 2 }), RangeError);
});

test('aborted glob traversal stops filesystem reads after rejecting', async t => {
  const root = await fixture(t);
  await mkdir(join(root, 'nested/deeper'), { recursive: true });
  await writeFile(join(root, 'nested/deeper/file.js'), '');
  const controller = new AbortController();
  const reason = new Error('controlled traversal cancellation');
  let reads = 0;
  const counted = { ...fs, readdir: new Proxy(fs.readdir, {
    apply(target, receiver, args) {
      if (++reads === 1) controller.abort(reason);
      return Reflect.apply(target, receiver, args);
    },
  }) };
  await assert.rejects(glob('**', { cwd: root, signal: controller.signal, fs: counted }), error => error === reason);
  assert.equal(reads, 1);
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(reads, 1);
});

test('fixed minimatch bounds retained cache memory, long-pattern work and excessive extglobs', async t => {
  const root = await fixture(t);
  // Upstream security regressions GHSA-hqmv-qgp3-jx75, GHSA-cf2h-pxjq-68xw and GHSA-2349-h8hg-73g9.
  const script = `
    const assert = require('node:assert/strict');
    const { minimatch, Minimatch } = require(process.argv[1]);
    for (let i = 0; i < 30; i++) assert.equal(minimatch('a/b', '{a,b}/'.repeat(13) + '*' + i), false);
    const stars = Array(16000).fill('*').join('/');
    const words = Array.from({ length: 16 }, (_, i) => 'w' + i).join(',');
    for (const pattern of [stars, '{' + words + '}*/' + stars.slice(0, 8000), '{' + words + '}/' + stars.slice(0, 8000)]) {
      const matcher = new Minimatch(pattern);
      assert.equal(matcher.set.length, matcher.globParts.length);
    }
    assert.throws(() => new Minimatch('*('.repeat(1200) + 'a' + ')'.repeat(1200)), {
      name: 'TypeError', message: 'pattern has too many extglobs',
    });
    console.log('bounded');
  `;
  const result = spawnSync(process.execPath, ['--max-old-space-size=64', '-e', script, eslint.resolve('minimatch')], {
    cwd: root, encoding: 'utf8', timeout: 30_000,
  });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr.slice(-1000));
  assert.equal(result.stdout.trim(), 'bounded');
});

test('Jest config merging keeps normal merge contracts and rejects prototype keys', () => {
  const nodeWorkspace = createRequire(new URL('../projects/core-lib/node/package.json', import.meta.url));
  const jestConfig = createRequire(nodeWorkspace.resolve('jest-config'));
  const merge = jestConfig('deepmerge');
  const source = { globals: { feature: true }, testMatch: ['second'] };
  const result = merge.all([{ globals: { existing: true }, testMatch: ['first'] }, source]);
  assert.deepEqual(result, { globals: { existing: true, feature: true }, testMatch: ['first', 'second'] });
  assert.notEqual(result.globals, source.globals);
  assert.deepEqual(merge({ list: [1] }, { list: [2] }, { arrayMerge: (_target, items) => items }), { list: [2] });
  assert.deepEqual(merge({ setting: { a: 1 } }, { setting: { b: 2 } }, {
    customMerge: key => key === 'setting' ? (_target, value) => value : undefined,
  }), { setting: { b: 2 } });
  const reserved = JSON.parse('{"__proto__":{"marker":true},"safe":1}');
  for (const [target, incoming] of [[reserved, {}], [Object.create(null), reserved]]) {
    const merged = merge(target, incoming, { clone: false });
    assert.equal(Object.getPrototypeOf(merged), Object.prototype);
    assert.equal(Object.hasOwn(merged, '__proto__'), false);
    assert.equal(merged.marker, undefined);
    assert.equal(merged.safe, 1);
  }
});


test('ExcelJS keeps extended conditional-formatting IDs and workbook round trips with UUID11', async () => {
  const viewer = createRequire(require.resolve('@hmcts/media-viewer/package.json'));
  const excel = createRequire(viewer.resolve('exceljs/package.json'));
  assert.equal(excel('uuid/package.json').version, '11.1.1');
  const CfRuleExtXform = excel('./lib/xlsx/xform/sheet/cf-ext/cf-rule-ext-xform');
  const first = { type: 'dataBar', gradient: false, x14Id: '' };
  const second = { type: 'dataBar', gradient: false, x14Id: '' };
  const transform = new CfRuleExtXform();
  transform.prepare(first);
  transform.prepare(second);
  assert.match(first.x14Id, /^\{[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}\}$/);
  assert.notEqual(first.x14Id, second.x14Id);
  const ExcelJS = viewer('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Synthetic');
  sheet.addRows([[1], [2]]);
  sheet.addConditionalFormatting({ ref: 'A1:A2', rules: [{ type: 'dataBar', gradient: false, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF00FF00' } }] });
  const bytes = await workbook.xlsx.writeBuffer();
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(bytes);
  const actual = restored.getWorksheet('Synthetic');
  assert.equal(actual.getCell('A1').value, 1);
  assert.equal(actual.getCell('A2').value, 2);
  const rule = actual.conditionalFormattings[0].rules[0];
  assert.equal(rule.type, 'dataBar');
  assert.equal(rule.gradient, false);
  assert.match(rule.x14Id, /^\{[0-9A-F-]+\}$/);
});

for (const scenario of ['advisory', 'deprecation']) {
  test(`dependency audit keeps ${scenario} evidence and the vulnerability exit contract`, async t => {
    const root = await fixture(t);
    const workflow = require('js-yaml').load(await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
    const steps = workflow.jobs['dependency-audit'].steps;
    const security = steps.find(step => step.name === 'Audit runtime and development vulnerabilities');
    const maintenance = steps.find(step => step.name === 'Record dependency maintenance warnings');
    assert.ok(security, 'A blocking vulnerability audit is required');
    assert.ok(maintenance, 'Raw maintenance evidence must remain visible');
    assert.notEqual(security['continue-on-error'], true);
    await mkdir(join(root, '.yarn/releases'), { recursive: true });
    const entry = { value: 'synthetic-package', children: { ID: scenario === 'advisory' ? 123 : 'synthetic-package (deprecation)', Issue: 'Synthetic audit receipt' } };
    await writeFile(join(root, '.yarn/releases/yarn-4.19.0.cjs'), `
      const assert = require('node:assert/strict');
      const args = process.argv.slice(2);
      for (const flag of ['--all', '--recursive', '--json']) assert.ok(args.includes(flag));
      for (const flag of ['--severity', '--exclude', '--ignore']) assert.ok(!args.includes(flag));
      const visible = ${JSON.stringify(scenario)} === 'advisory' || !args.includes('--no-deprecations');
      if (visible) console.log(${JSON.stringify(JSON.stringify(entry))});
      process.exit(visible ? 1 : 0);
    `);
    const audit = spawnSync('/bin/bash', ['-e', '-c', security.run], { cwd: root, encoding: 'utf8' });
    assert.equal(audit.status, scenario === 'advisory' ? 1 : 0, audit.stderr);
    const captured = await readFile(join(root, 'test-results/dependency-audit.jsonl'), 'utf8');
    if (scenario === 'advisory') assert.equal(JSON.parse(captured).children.ID, 123);
    else assert.equal(captured, '');
    assert.equal((await readFile(join(root, 'test-results/dependency-audit.exit-code'), 'utf8')).trim(), String(audit.status));
    const raw = spawnSync('/bin/bash', ['-e', '-c', maintenance.run], { cwd: root, encoding: 'utf8' });
    assert.equal(raw.status, 0, raw.stderr);
    assert.deepEqual(JSON.parse(await readFile(join(root, 'test-results/dependency-maintenance.jsonl'), 'utf8')), entry);
    assert.equal((await readFile(join(root, 'test-results/dependency-maintenance.exit-code'), 'utf8')).trim(), '1');
    const retained = steps.find(step => step.name === 'Retain dependency audit');
    assert.match(retained.with.path, /dependency-maintenance/);
    assert.match(retained.with.path, /dependency-audit\.exit-code/);
    const standaloneLink = steps.find(step => step.name === 'Link dependency audit report');
    assert.equal(standaloneLink, undefined, 'Audit evidence is linked through the consolidated report only');
    const consolidatedLink = workflow.jobs['consolidated-report'].steps.find(step => step.name === 'Link the consolidated validation report');
    assert.ok(consolidatedLink, 'The final report job provides the single human-facing artifact link');
    assert.match(consolidatedLink.if, /always\(\)/);
    assert.equal(consolidatedLink.env.REPORT_URL, '${{ steps.report.outputs.artifact-url }}');
  });
}


test('maintenance audit evidence write failures remain fatal', async t => {
  const root = await fixture(t);
  const workflow = require('js-yaml').load(await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  const maintenance = workflow.jobs['dependency-audit'].steps.find(step => step.name === 'Record dependency maintenance warnings');
  await mkdir(join(root, '.yarn/releases'), { recursive: true });
  await mkdir(join(root, 'test-results/dependency-maintenance.exit-code'), { recursive: true });
  await writeFile(join(root, '.yarn/releases/yarn-4.19.0.cjs'), "console.log('{}'); process.exit(1);\n");
  const result = spawnSync('/bin/bash', ['-e', '-c', maintenance.run], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /is a directory/i);
});


test('maintenance audit output-open failures remain fatal', async t => {
  const root = await fixture(t);
  const workflow = require('js-yaml').load(await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  const maintenance = workflow.jobs['dependency-audit'].steps.find(step => step.name === 'Record dependency maintenance warnings');
  await mkdir(join(root, '.yarn/releases'), { recursive: true });
  await mkdir(join(root, 'test-results/dependency-maintenance.jsonl'), { recursive: true });
  await writeFile(join(root, '.yarn/releases/yarn-4.19.0.cjs'), "console.log('{}'); process.exit(1);\n");
  const result = spawnSync('/bin/bash', ['-e', '-c', maintenance.run], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /is a directory/i);
});
