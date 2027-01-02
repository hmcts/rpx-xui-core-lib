import { verifyProductionLoading } from '../packed-loading/production.mjs';
import { verifyToolkitPublicContracts } from './toolkit-public-contract/verify.mjs';
import { entryDeclaration } from './entry-declaration.mjs';
import { verifyInstalledSearchResults } from './search-results/verify.mjs';
import { verifyInstalledQualification } from './query-qualification/verify.mjs';
import { verifyInstalledCaseIntake } from './case-intake/verify.mjs';
import assert from 'node:assert/strict';
import { prepareVendoredTranslationCounterpart } from '../../scripts/translation-counterpart.mjs';
import { currentIdentity } from '../../scripts/evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';
import { browserOutcomes } from '../../scripts/check-contracts.mjs';
import { buildSync } from 'esbuild';
import { inspectLoadingGraph, assertPackedBytes, assertEagerDateFailure } from '../packed-loading/graph.mjs';
import { probeLoading } from '../editor/selective-loading-lib.mjs';
import { findForbiddenExternalImports } from './entry-graph-contract.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { checkNodeHttpDependencies, expressMinimum } from './node-http-dependencies.mjs';
import { createServer } from 'node:net';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const output = join(root, 'test-results');
const evidence = join(output, 'package-evidence');
const report = { schemaVersion: 1, package: {}, tests: [] };
const yarn = join(root, '.yarn/releases/yarn-4.19.0.cjs');
let current = 'package.setup';
let scratch;
let nodeOnlyConsumer;
let nodeOnlyPackagesCache;

const unrelatedCorePackages = ['ngx-editor', 'prosemirror-commands', 'prosemirror-history', 'prosemirror-model', 'prosemirror-schema-list', 'prosemirror-state', '@hmcts/media-viewer', '@hmcts/ccpay-web-component'];

await mkdir(output, { recursive: true });
await rm(join(output, 'package.json'), { force: true });
await rm(evidence, { force: true, recursive: true });
await mkdir(evidence, { recursive: true });

/** @type {NodeJS.ProcessEnv} */
const env = { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH}` };
for (const key of Object.keys(env)) {
  if (key === 'NODE_PATH' || key === 'NODE_OPTIONS' || key.startsWith('YARN_')) delete env[key];
}
env.YARN_IGNORE_PATH = '1';
env.YARN_ENABLE_TELEMETRY = '0';
env.YARN_ENABLE_GLOBAL_CACHE = 'false';
env.NG_BUILD_MAX_WORKERS = '1';
env.NG_BUILD_PARALLEL_TS = 'false';

async function run(name, args, cwd, expectedStatus = 0, timeout = 3 * 60_000) {
  // TypeScript 6 needs an explicit deprecation acknowledgement for fixtures
  // using Node resolution; TypeScript 5 consumers must not receive that flag.
  if (args[0].endsWith('/typescript/bin/tsc')) {
    const compilerManifest = JSON.parse(await readFile(join(dirname(dirname(args[0])), 'package.json'), 'utf8'));
    if (Number.parseInt(compilerManifest.version, 10) >= 6) {
      const files = args.some(argument => argument.endsWith('.ts')) && !args.includes('-p');
      args = [args[0], '--ignoreDeprecations', '6.0', ...(files ? ['--ignoreConfig'] : []), ...args.slice(1)];
    }
  }
  const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 20 * 1024 * 1024 });
  const diagnostic = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}${result.signal ? `\nchild signal: ${result.signal}` : ''}`;
  await writeFile(join(evidence, `${name}.log`), diagnostic);
  assert.equal(result.status, expectedStatus, `${name} exited ${result.status}:\n${diagnostic}`);
  assert.doesNotMatch(diagnostic, /YN0002|YN0060|YN0086/, `${name} has unmet peer dependencies`);
  return diagnostic;
}

async function check(id, action) {
  current = id;
  const result = await action();
  report.tests.push({ id, status: 'passed' });
  console.log(`PASS ${id}`);
  return result;
}

async function nodeOnlyPackages() {
  if (!nodeOnlyPackagesCache) {
    const nodeWorkspace = JSON.parse(await readFile(join(root, 'projects/core-lib/node/package.json'), 'utf8'));
    nodeOnlyPackagesCache = new Set(Object.keys({
      ...nodeWorkspace.dependencies,
      ...nodeWorkspace.devDependencies,
      ...nodeWorkspace.peerDependencies,
    }));
  }
  return nodeOnlyPackagesCache;
}

/** @param {string} label @param {string} consumer @param {'' | '/security'} entry */
async function checkPackedExpress(label, consumer, entry = '/security') {
  const fromConsumer = createRequire(join(consumer, 'package.json'));
  const fromServer = createRequire(fromConsumer.resolve(`@hmcts/rpx-xui-core-lib/node/server${entry}`));
  const versions = checkNodeHttpDependencies(fromServer);
  assert.equal(versions.express, expressMinimum);
  await writeFile(join(evidence, `${label}-node-http-dependencies.json`), JSON.stringify(versions, null, 2) + '\n');
}

async function availableLocalPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port: 0, host: '127.0.0.1' }, () => resolve(undefined));
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string', 'OS must allocate a local test port');
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return String(address.port);
}

try {
  const requiredNodeVersion = (await readFile(join(root, '.nvmrc'), 'utf8')).trim();
  assert.equal(process.versions.node, requiredNodeVersion, `Run with Node ${requiredNodeVersion} from .nvmrc`);
  const builtSnapshot = requireBuiltSourceSnapshot(root);
  scratch = await realpath(await mkdtemp(join(tmpdir(), 'core-lib-package-')));
  env.YARN_GLOBAL_FOLDER = join(scratch, 'yarn-global');
  env.YARN_CACHE_FOLDER = join(scratch, 'cache');
  const staged = join(scratch, 'package');
  const consumer = join(scratch, 'consumer');
  const dist = join(root, 'dist/core-lib');
  const declaration = entryDeclaration(JSON.parse(await readFile(join(root, 'dist/core-lib/package.json'), 'utf8')), './forms/validation');
  const filterLicenceEntries = ['ui/filter-state', 'ui/find-location', 'ui/find-service', 'ui/search-service', 'ui/capitalize', 'ui/generic-filter'];
  const commonlibControlLicences = ['ui/form-group', 'ui/gov-checkboxes', 'ui/gov-file-upload', 'ui/gov-radio', 'ui/gov-radios', 'ui/gov-textarea'];
  const sourceLicenceEntries = [
    'case/notifier', 'case/current-user', 'case/selected-case', 'case/share-case',
    ...filterLicenceEntries,
    'case/activity', 'case/read-fields', 'case/search-data', 'case/search-results',
    'case/definitions', 'case/create-case-filters', 'case/feedback', 'case/feedback/state', 'case/query-qualification',
    'case/history-read', 'case/query-read', 'case/linked-cases-read', 'case/flags-read',
    'case/payment-read', 'case/file-view-read',
    'ui/find-task-name', 'ui/find-work-type', 'ui/search-work-type', 'ui/find-person', 'ui/checkbox-list',
    'ui/gov-date', 'ui/gov-select', 'ui/search-location', 'ui/search-judicials', 'ui/search-venue',
    'ui/pagination', 'ui/hmcts-pagination', 'terms/display', 'terms/confirmation', 'ui/gov-input',
    'case/session-error', 'case/session-guard', 'case/logging', 'case/editor-date', 'case/workbasket-filters',
    'browser/window', 'browser/session-storage', 'reference/locations', 'reference/ref-data', 'terms/models', 'util/json',
    'ui/cookie', 'ui/cookie-banner', 'ui/feature-toggle', 'ui/feature-toggle-directive', 'ui/feature-toggle-guard',
    'ui/role-state', 'ui/role-guard', 'ui/task-data', 'case/sharing-state', 'ui/contact-details', 'ui/page-wrapper',
    'ui/hmcts-main-wrapper', 'ui/hmcts-primary-navigation',
    'ui/gov-checkbox', ...commonlibControlLicences,
    'ui/let', 'ui/safe-html', 'ui/tabs',
    'ui/gov-uk-table', 'ui/hmcts-identity-bar',
    'ui/loading-spinner', 'ui/loading-state', 'ui/due-date', 'ui/accessibility', 'ui/session-dialog',
    'ui/banner', 'ui/form-label', 'case/models', 'case/reference', 'case/sharing', 'browser/user-agent',
    'ui/ccd-pagination', 'ui/case-list', 'address/normalization', 'address/lookup', 'ui/address',
    'ui/google-analytics', 'ui/google-tag-manager', 'ui/manage-session', 'ui/timeout-notifications', 'ui/launch-darkly',
    'case/editor-footer', 'case/editor-header', 'case/workbasket-filters-v22'
  ];

  // Fail before dependency setup when the legacy TypeScript entry point is absent.
  await check('package.physical-secondary-declaration', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    assert.equal(manifest.dependencies.tslib, '^2.8.1', 'The packed library must own its tslib dependency');
    assert.equal(manifest.dependencies.dompurify, '3.5.2', 'The packed safe HTML directive must own DOMPurify');
    assert.ok((await stat(join(dist, declaration))).isFile());
    assert.ok((await stat(join(dist, 'forms/validation/LICENCE'))).isFile());
    for (const entry of sourceLicenceEntries) {
      assert.equal(await readFile(join(dist, entry, 'LICENCE'), 'utf8'), await readFile(join(root, 'projects/core-lib', entry, 'LICENCE'), 'utf8'), 'Copied source licence must survive packaging');
    }
  });

  await check('package.window-service-selective-entry', async () => {
    const sourceManifest = JSON.parse(await readFile(join(root, 'projects/core-lib/package.json'), 'utf8'));
    assert.deepEqual(sourceManifest.exports['./browser/window'], {
      types: './browser/window/index.d.ts',
      default: './browser/window/public-api.ts'
    }, 'The source manifest must declare the browser/window public export');
    await stat(join(root, 'projects/core-lib', sourceManifest.exports['./browser/window'].default));
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    const entry = manifest.exports['./browser/window'];
    assert.ok(entry?.types && entry?.default, 'WindowService must be exported from the browser/window entrypoint');
    const declarations = await readFile(join(dist, entryDeclaration(manifest, './browser/window')), 'utf8');
    assert.match(declarations, /WindowService/, 'The packed browser/window types must expose WindowService');
    assert.match(declarations, /DeferredWindowMessageHandoff/, 'The packed browser/window types must retain the handoff type');
    assert.doesNotMatch(declarations, /case\/read-fields/, 'The leaf declaration must not depend on the read-fields entry');
    const implementation = await readFile(join(dist, entry.default), 'utf8');
    assert.match(implementation, /class WindowService/, 'The packed browser/window bundle must contain the implementation');
    assert.doesNotMatch(implementation, /case\/read-fields|case-read-fields/, 'The leaf bundle must not depend on the read-fields entry');
  });

  await check('package.physical-node', async () => {
    for (const file of [
      'node/index.js', 'node/index.d.ts', 'node/package.json', 'node/LICENCE',
      'node/server/index.js', 'node/server/index.d.ts',
      'node/server/auth/index.js', 'node/server/auth/index.d.ts',
      'node/server/session/index.js', 'node/server/session/index.d.ts',
      'node/server/security/index.js', 'node/server/security/index.d.ts',
      'node/server/logging/index.js', 'node/server/logging/index.d.ts',
    ]) assert.ok((await stat(join(dist, file))).isFile(), `Missing packed Node entry: ${file}`);
    assert.deepEqual(JSON.parse(await readFile(join(dist, 'node/package.json'), 'utf8')), { type: 'commonjs' });
    assert.doesNotMatch(await readFile(join(dist, 'node/index.d.ts'), 'utf8'), /express-session|express-serve-static-core/, 'The lightweight Node entry must not require server type packages');
    const packageExports = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8')).exports;
    for (const [name, file] of Object.entries({
      './node': 'index',
      './node/server': 'server/index',
      './node/server/auth': 'server/auth/index',
      './node/server/session': 'server/session/index',
      './node/server/security': 'server/security/index',
      './node/server/logging': 'server/logging/index',
    })) {
      assert.deepEqual(packageExports[name], {
        browser: null,
        types: `./node/${file}.d.ts`,
        node: `./node/${file}.js`,
      });
    }
  });

  await check('package.physical-i18n', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    for (const file of [entryDeclaration(manifest, './i18n'), 'i18n/LICENCE', 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs']) assert.ok((await stat(join(dist, file))).isFile());
    const implementation = await readFile(join(dist, 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs'), 'utf8');
    assert.doesNotMatch(implementation, /from ['"]rpx-xui-translation['"]/, 'Canonical implementation must not depend on legacy runtime');
  });
  await check('package.physical-address-lookup', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    assert.ok(manifest.exports['./address/lookup']?.types && manifest.exports['./address/lookup']?.default, 'Address lookup must be an exported secondary entry');
    assert.ok((await stat(join(dist, entryDeclaration(manifest, './address/lookup')))).isFile());
    assert.ok((await stat(join(dist, 'address/lookup/LICENCE'))).isFile());
  });
  await check('package.current-user-selective-entry', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    const key = './case/current-user';
    assert.ok(manifest.exports[key]?.types && manifest.exports[key]?.default, 'Current user must be an exported secondary entry');
    assert.ok((await stat(join(dist, entryDeclaration(manifest, key)))).isFile());
    assert.equal(await readFile(join(dist, 'case/current-user/LICENCE'), 'utf8'), await readFile(join(root, 'projects/core-lib/case/current-user/LICENCE'), 'utf8'));
    const bundle = await readFile(join(dist, 'fesm2022/hmcts-rpx-xui-core-lib-case-current-user.mjs'), 'utf8');
    assert.doesNotMatch(bundle, /case\/notifier|lodash|underscore|moment|ngx-editor|media-viewer|ccpay-web-component/);
    assert.match(bundle, /@angular\/core/);
    assert.match(bundle, /rxjs/);
  });
  await check('package.runtime-services-selective-entries', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    for (const [entry, symbol, bundle, idle] of [
      ['google-analytics', 'GoogleAnalyticsService', 'google-analytics', false],
      ['google-tag-manager', 'GoogleTagManagerService', 'google-tag-manager', false],
      ['manage-session', 'ManageSessionServices', 'manage-session', true],
      ['timeout-notifications', 'TimeoutNotificationsService', 'timeout-notifications', true],
    ]) {
      const key = `./ui/${entry}`;
      assert.ok(manifest.exports[key]?.types && manifest.exports[key]?.default, `Missing public selective entry ${key}`);
      const loading = await probeLoading(dist, `fesm2022/hmcts-rpx-xui-core-lib-ui-${bundle}.mjs`, symbol);
      assert.equal(loading.mediaViewer, false, `${key} must not load Media Viewer`);
      assert.equal(loading.payment, false, `${key} must not load payment components`);
      assert.ok(loading.externalImports.includes('@angular/core'), `${key} must keep Angular external`);
      assert.equal(loading.externalImports.includes('rxjs'), idle, `${key} must include RxJS only when required by its public implementation`);
      assert.equal(loading.externalImports.includes('@angular/router'), !idle, `${key} must include Router only for route tracking`);
      assert.equal(loading.externalImports.some(name => name.startsWith('@ng-idle/')), idle, `${key} must request only the idle peers it uses`);
    }
    assert.deepEqual(manifest.peerDependenciesMeta['@ng-idle/core'], { optional: true });
    assert.deepEqual(manifest.peerDependenciesMeta['@ng-idle/keepalive'], { optional: true });
  });
  await check('package.launch-darkly-selective-entry', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    const toggle = './ui/feature-toggle';
    const launchDarkly = './ui/launch-darkly';
    assert.ok(manifest.exports[launchDarkly]?.types && manifest.exports[launchDarkly]?.default);
    assert.deepEqual(manifest.peerDependenciesMeta['launchdarkly-js-client-sdk'], { optional: true });

    const contractGraph = await probeLoading(dist, 'fesm2022/hmcts-rpx-xui-core-lib-ui-feature-toggle.mjs', 'FeatureToggleService');
    assert.ok(!contractGraph.externalImports.includes('launchdarkly-js-client-sdk'), `${toggle} must not load the SDK`);
    const launchGraph = await probeLoading(dist, 'fesm2022/hmcts-rpx-xui-core-lib-ui-launch-darkly.mjs', 'LaunchDarklyService');
    assert.ok(launchGraph.externalImports.includes('launchdarkly-js-client-sdk'), `${launchDarkly} must retain the SDK as an optional external peer`);
    assert.equal(launchGraph.mediaViewer, false);
    assert.equal(launchGraph.payment, false);
  });
  await check('package.commonlib-shell-selective-entries', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    const nodeOnly = await nodeOnlyPackages();
    const shellEntries = await Promise.all([
      ['hmcts-main-wrapper', 'HmctsMainWrapperModule', 'hmcts-main-wrapper'],
      ['hmcts-primary-navigation', 'HmctsPrimaryNavigationModule', 'hmcts-primary-navigation'],
    ].map(async ([entry, symbol, bundle]) => {
      const key = `./ui/${entry}`;
      assert.ok(manifest.exports[key]?.types && manifest.exports[key]?.default, `Missing public selective entry ${key}`);
      const declaration = await readFile(join(dist, entryDeclaration(manifest, key)), 'utf8');
      assert.match(declaration, new RegExp(String.raw`\b${symbol}\b`), `${key} must publish ${symbol}`);
      const loading = await probeLoading(dist, `fesm2022/hmcts-rpx-xui-core-lib-ui-${bundle}.mjs`, symbol);
      return { key, loading };
    }));
    for (const { key, loading } of shellEntries) {
      assert.ok(loading.externalImports.includes('@angular/core'), `${key} must keep Angular external`);
      assert.ok(loading.externalImports.includes('@angular/router'), `${key} must keep Router external`);
      assert.equal(loading.mediaViewer, false, `${key} must not load Media Viewer`);
      assert.equal(loading.payment, false, `${key} must not load payment components`);
      assert.deepEqual(findForbiddenExternalImports(loading.externalImports, nodeOnly, unrelatedCorePackages), [], `${key} must exclude Node-only and unrelated Core domains`);
    }
  });
  await check('package.commonlib-aggregate-entry', async () => {
    const manifest = JSON.parse(await readFile(join(dist, 'package.json'), 'utf8'));
    const nodeOnly = await nodeOnlyPackages();
    const key = './commonlib';
    const expectedBundle = 'fesm2022/hmcts-rpx-xui-core-lib-commonlib.mjs';
    assert.ok(manifest.exports[key]?.types && manifest.exports[key]?.default, 'Core must publish the CommonLib compatibility entry');
    assert.equal(manifest.exports[key].default, `./${expectedBundle}`);
    const declarations = await readFile(join(dist, entryDeclaration(manifest, key)), 'utf8');
    assert.match(declarations, /\bExuiCommonLibModule\b/, 'The packed entry must expose ExuiCommonLibModule');
    const loading = await probeLoading(dist, expectedBundle, 'ExuiCommonLibModule');
    assert.equal(loading.mediaViewer, false, 'The CommonLib aggregate must not pull the file viewer into every consumer');
    assert.equal(loading.payment, false, 'The CommonLib aggregate must not pull payment into every consumer');
    assert.deepEqual(findForbiddenExternalImports(loading.externalImports, nodeOnly, unrelatedCorePackages), [],
      'The CommonLib aggregate must remain a browser-only package closure');
    await writeFile(join(evidence, 'commonlib-aggregate-loading.json'), JSON.stringify({ key, loading }, null, 2) + '\n');
  });
  await cp(dist, staged, { recursive: true });
  await writeFile(join(staged, 'yarn.lock'), '');
  const candidate = join(scratch, 'candidate.tgz');
  current = 'package.setup';
  const packageFiles = await run('pack', [yarn, 'pack', '--out', candidate], staged);
  assert.doesNotMatch(packageFiles, /node\/node_modules/);
  const producerAngularVersion = JSON.parse(await readFile(join(root, 'node_modules/@angular/core/package.json'), 'utf8')).version;
  const producerTypescriptVersion = JSON.parse(await readFile(join(root, 'node_modules/typescript/package.json'), 'utf8')).version;
  report.package = {
    sha256: createHash('sha256').update(await readFile(candidate)).digest('hex'),
    ...currentIdentity(root),
    sourceSnapshot: builtSnapshot,
    node: process.versions.node,
    yarn: '4.19.0',
    angular: producerAngularVersion,
    typescript: producerTypescriptVersion,
  };
  await cp(candidate, join(evidence, 'candidate.tgz'));
  for (const entry of commonlibControlLicences) {
    const path = `${entry}/LICENCE`;
    const licence = spawnSync('/usr/bin/tar', ['-xOzf', candidate, `package/${path}`], { encoding: 'utf8' });
    assert.equal(licence.status, 0, `Candidate archive is missing ${path}: ${licence.stderr}`);
    assert.equal(licence.stdout, await readFile(join(root, 'projects/core-lib', path), 'utf8'), `Candidate archive changed ${path}`);
  }

  await check('package.node-only-peer-install', async () => {
    const nodeConsumer = join(scratch, 'node-only-consumer');
    nodeOnlyConsumer = nodeConsumer;
    await mkdir(nodeConsumer, { recursive: true });
    await cp(join(root, 'tests/package/loopback-servers.cjs'), join(nodeConsumer, 'loopback-servers.cjs'));
    await cp(candidate, join(nodeConsumer, 'candidate.tgz'));
    await cp(join(root, 'tests/fixtures/package/node-only-runtime.mjs'), join(nodeConsumer, 'node-only-runtime.mjs'));
    await writeFile(join(nodeConsumer, '.yarnrc.yml'), [
      'nodeLinker: node-modules',
      ''
    ].join('\n'));
    await writeFile(join(nodeConsumer, 'package.json'), `${JSON.stringify({
      name: 'core-lib-node-only-consumer',
      version: '0.0.0',
      private: true,
      type: 'module',
      packageManager: 'yarn@4.19.0',
      dependencies: { '@hmcts/rpx-xui-core-lib': 'file:./candidate.tgz' },
    }, null, 2)}\n`);
    await run('node-only-lock', [yarn, 'install', '--mode=update-lockfile'], nodeConsumer);
    const lock = await readFile(join(nodeConsumer, 'yarn.lock'), 'utf8');
    await run('node-only-install-immutable', [yarn, 'install', '--immutable'], nodeConsumer);
    assert.equal(await readFile(join(nodeConsumer, 'yarn.lock'), 'utf8'), lock);
    for (const peer of ['@angular/common', '@angular/core', '@angular/forms', '@angular/material', '@angular/cdk', '@angular/platform-browser', 'rxjs', 'zone.js', 'launchdarkly-js-client-sdk']) {
      await assert.rejects(stat(join(nodeConsumer, 'node_modules', peer)), { code: 'ENOENT' }, `Node consumer must not install ${peer}`);
    }
    await run('node-only-runtime', ['node-only-runtime.mjs'], nodeConsumer);
    const serverDependencies = spawnSync(process.execPath, ['--input-type=commonjs', '-e', "const { createRequire } = require('node:module'); const auth = require.resolve('@hmcts/rpx-xui-core-lib/node/server/auth'); const session = require.resolve('@hmcts/rpx-xui-core-lib/node/server/session'); process.stdout.write([createRequire(auth).resolve('passport'), createRequire(session).resolve('express-session')].join('\\n'));"], { cwd: nodeConsumer, env, encoding: 'utf8' });
    const serverDependencyPaths = `${serverDependencies.stdout ?? ''}${serverDependencies.stderr ?? ''}`;
    await writeFile(join(evidence, 'node-only-server-dependencies.log'), serverDependencyPaths);
    assert.equal(serverDependencies.status, 0, `Core package must provide passport and express-session to its server entries:\n${serverDependencyPaths}`);
    assert.match(serverDependencyPaths, /node_modules[/\\]passport[/\\]/);
    assert.match(serverDependencyPaths, /node_modules[/\\]express-session[/\\]/);
    const missingUiPeer = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('@hmcts/rpx-xui-core-lib/forms/validation')"], { cwd: nodeConsumer, env, encoding: 'utf8' });
    const diagnostic = `${missingUiPeer.stdout ?? ''}${missingUiPeer.stderr ?? ''}`;
    await writeFile(join(evidence, 'node-only-ui-entry.log'), diagnostic);
    assert.equal(missingUiPeer.status, 1, 'A UI entry cannot be imported without its Angular peers');
    assert.match(diagnostic, /Cannot find package ['"]@angular\/forms['"]/);
  });

  await check('package.node-security-optional-peer', async () => {
    await assert.rejects(stat(join(nodeOnlyConsumer, 'node_modules/helmet')), { code: 'ENOENT' });
    const missing = await run('node-security-missing-peer', ['--input-type=module', '-e', "await import('@hmcts/rpx-xui-core-lib/node/server/security');"], nodeOnlyConsumer, 1);
    assert.match(missing, /Cannot find module ['"]helmet['"]/);
    const serverManifest = JSON.parse(await readFile(join(nodeOnlyConsumer, 'package.json'), 'utf8'));
    serverManifest.dependencies.express = expressMinimum;
    await writeFile(join(nodeOnlyConsumer, 'package.json'), JSON.stringify(serverManifest) + '\n');
    await run('node-server-peer-lock', [yarn, 'install', '--mode=update-lockfile'], nodeOnlyConsumer);
    const serverLock = await readFile(join(nodeOnlyConsumer, 'yarn.lock'), 'utf8');
    await run('node-server-peer-install', [yarn, 'install', '--immutable'], nodeOnlyConsumer);
    assert.equal(await readFile(join(nodeOnlyConsumer, 'yarn.lock'), 'utf8'), serverLock);
    await assert.rejects(stat(join(nodeOnlyConsumer, 'node_modules/helmet')), { code: 'ENOENT' });
    await run('server-without-helmet', ['--input-type=commonjs', '-e', "const assert=require('node:assert/strict');const {xuiNode,getLogger}=require('@hmcts/rpx-xui-core-lib/node/server');assert.ok(xuiNode);assert.equal(typeof getLogger,'function');assert.ok(!Object.keys(require.cache).some(path=>path.includes('/node_modules/helmet/')));"], nodeOnlyConsumer);
  });

  await check('package.node-public-type-closure', async () => {
    await assert.rejects(stat(join(nodeOnlyConsumer, 'node_modules/helmet')), { code: 'ENOENT' });
    const compiler = join(root, 'node_modules/typescript/bin/tsc');
    const fixtures = [
      'node-node-types.ts',
      'node-server-types.ts',
      'node-auth-types.ts',
      'node-session-types.ts',
      'node-logging-types.ts',
      'node-strategy-extension-types.ts',
    ];
    for (const fixture of fixtures) {
      await cp(join(root, 'tests/fixtures/package', fixture), join(nodeOnlyConsumer, fixture));
      await run(`node-public-types-${fixture.replaceAll('.ts', '')}`, [
        compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022',
        '--module', 'ES2022', '--moduleResolution', 'node', '--noEmit', fixture,
      ], nodeOnlyConsumer);
    }
    const serverManifest = JSON.parse(await readFile(join(nodeOnlyConsumer, 'package.json'), 'utf8'));
    serverManifest.dependencies.helmet = '^8.1.0';
    await writeFile(join(nodeOnlyConsumer, 'package.json'), JSON.stringify(serverManifest) + '\n');
    await run('node-type-peer-lock', [yarn, 'install', '--mode=update-lockfile'], nodeOnlyConsumer);
    const typeLock = await readFile(join(nodeOnlyConsumer, 'yarn.lock'), 'utf8');
    await run('node-type-peer-install', [yarn, 'install', '--immutable'], nodeOnlyConsumer);
    assert.equal(await readFile(join(nodeOnlyConsumer, 'yarn.lock'), 'utf8'), typeLock);
    await cp(join(root, 'tests/fixtures/package/node-security-type-closure.ts'), join(nodeOnlyConsumer, 'node-security-type-closure.ts'));
    await run('node-public-types-node-security-type-closure', [
      compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022',
      '--module', 'ES2022', '--moduleResolution', 'node', '--noEmit', 'node-security-type-closure.ts',
    ], nodeOnlyConsumer);
  });

  await check('package.express-5_3_0-peer', () => checkPackedExpress('node-server', nodeOnlyConsumer, ''));

  await check('package.node-public-consumer-auth-session-smoke', async () => {
    await cp(join(root, 'tests/package/node-public-consumer-smoke.cjs'), join(nodeOnlyConsumer, 'node-public-consumer-smoke.cjs'));
    await run('node-public-consumer-auth-session-smoke', ['node-public-consumer-smoke.cjs'], nodeOnlyConsumer, 0, 30_000);
  });

  await check('package.node-oidc-callback-refresh-smoke', async () => {
    await cp(join(root, 'tests/package/node-oidc-callback-refresh-consumer.cjs'), join(nodeOnlyConsumer, 'node-oidc-callback-refresh-consumer.cjs'));
    await run('node-oidc-callback-refresh-smoke', ['node-oidc-callback-refresh-consumer.cjs'], nodeOnlyConsumer, 0, 30_000);
  });

  await check('package.node-s2s-consumer-smoke', async () => {
    await cp(join(root, 'tests/package/node-s2s-consumer.cjs'), join(nodeOnlyConsumer, 'node-s2s-consumer.cjs'));
    await run('node-s2s-consumer-smoke', ['node-s2s-consumer.cjs'], nodeOnlyConsumer, 0, 30_000);
  });

  await check('package.node-redis-protocol-session-smoke', async () => {
    await cp(join(root, 'tests/package/redis-protocol-fixture.cjs'), join(nodeOnlyConsumer, 'redis-protocol-fixture.cjs'));
    await cp(join(root, 'tests/package/node-redis-protocol-consumer.cjs'), join(nodeOnlyConsumer, 'node-redis-protocol-consumer.cjs'));
    await run('node-redis-protocol-session-smoke', ['node-redis-protocol-consumer.cjs'], nodeOnlyConsumer, 0, 30_000);
  });

  const translationCounterpart = await check('package.translation-counterpart-artifact', async () => {
    const profile = JSON.parse(await readFile(join(root, 'tests/fixtures/compatibility/translation-counterpart.json'), 'utf8'));
    const source = join(root, 'tests/fixtures/compatibility/translation-counterpart');
    const counterpart = await prepareVendoredTranslationCounterpart({ profile, source, output: join(evidence, 'translation-counterpart') });
    report.package = { ...report.package, translationCounterpart: counterpart.evidence };
    await writeFile(join(evidence, 'translation-counterpart.json'), JSON.stringify(counterpart.evidence, null, 2) + '\n');
    return counterpart;
  });
  await cp(join(root, 'tests/fixtures/package'), consumer, { recursive: true });
  assert.ok(translationCounterpart, 'Translation counterpart artifact must be prepared before installation');
  await cp(translationCounterpart.tarball, join(consumer, 'translation-counterpart.tgz'));
  await cp(candidate, join(consumer, 'candidate.tgz'));
  const manifest = JSON.parse(await readFile(join(consumer, 'package.json'), 'utf8'));
  manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./candidate.tgz';
  manifest.dependencies['rpx-xui-translation'] = 'file:./translation-counterpart.tgz';
  await writeFile(join(consumer, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  // Freeze this build's tarball checksum without re-resolving the committed cohort.
  await run('candidate-lock', [yarn, 'install', '--mode=update-lockfile'], consumer);
  const locked = await readFile(join(consumer, 'yarn.lock'), 'utf8');
  report.package = { ...report.package, consumerLockSha256: createHash('sha256').update(locked).digest('hex') };
  await cp(join(consumer, 'package.json'), join(evidence, 'package.json'));
  await cp(join(consumer, 'yarn.lock'), join(evidence, 'yarn.lock'));
  await run('install-immutable', [yarn, 'install', '--immutable'], consumer);
  assert.equal(await readFile(join(consumer, 'yarn.lock'), 'utf8'), locked);

  const installed = join(consumer, 'node_modules/@hmcts/rpx-xui-core-lib');
  assert.equal((await lstat(installed)).isSymbolicLink(), false, 'Candidate must be installed, never a workspace link');
  assert.equal(await realpath(installed), installed);
  assert.ok((await stat(join(installed, declaration))).isFile());
  await check('package.workbasket-filters-v22-entry', async () => {
    const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    const key = './case/workbasket-filters-v22';
    const entry = manifest.exports[key];
    assert.equal(entry.default, './fesm2022/hmcts-rpx-xui-core-lib-case-workbasket-filters-v22.mjs');
    assert.ok((await stat(join(installed, entryDeclaration(manifest, key)))).isFile());
    assert.ok((await stat(join(installed, entry.default))).isFile());
    assert.ok((await stat(join(installed, 'case/workbasket-filters-v22/LICENCE'))).isFile());
    const declarations = await readFile(join(installed, entryDeclaration(manifest, key)), 'utf8');
    assert.match(declarations, /WorkbasketFiltersV22Module/);
    assert.match(declarations, /WorkbasketFiltersV22Component/);

    const rangeKey = './case/date-picker-range-v22';
    const rangeEntry = manifest.exports[rangeKey];
    assert.ok(rangeEntry, 'The V22 workbasket peer picker must be a public package entry');
    for (const file of [entryDeclaration(manifest, rangeKey), rangeEntry.default]) {
      assert.ok((await stat(join(installed, file))).isFile(), `Packed V22 date-range member must exist: ${file}`);
    }
    const runtime = await readFile(join(installed, entry.default), 'utf8');
    assert.match(runtime, /@hmcts\/rpx-xui-core-lib\/case\/date-picker-range-v22/,
      'Packed workbasket runtime must consume the public V22 date-range entry');
    assert.match(declarations, /@hmcts\/rpx-xui-core-lib\/case\/date-picker-range-v22/,
      'Packed workbasket declarations must consume the public V22 date-range entry');

    const resolver = join(consumer, 'workbasket-v22-package-resolution.mjs');
    await writeFile(resolver, [
      "const workbasket = import.meta.resolve('@hmcts/rpx-xui-core-lib/case/workbasket-filters-v22');",
      "const dateRange = import.meta.resolve('@hmcts/rpx-xui-core-lib/case/date-picker-range-v22');",
      "if (!workbasket.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-workbasket-filters-v22.mjs')) throw new Error(`Unexpected workbasket entry: ${workbasket}`);",
      "if (!dateRange.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-date-picker-range-v22.mjs')) throw new Error(`Unexpected date range entry: ${dateRange}`);"
    ].join('\n') + '\n');
    await run('workbasket-v22-installed-subpath-resolution', [resolver], consumer);
  });
  await check('package.angular-22_3_0-cohort-compile', async () => {
    const fixture = join(root, 'tests/fixtures/packed-loading');
    const host = join(consumer, 'loading-host');
    const angularFile = join(consumer, 'angular.json');
    const angular = JSON.parse(await readFile(join(fixture, 'angular.json'), 'utf8'));
    angular.cli = { ...angular.cli, cache: { enabled: false } };
    const output = 'angular-cohort-dist';
    angular.projects['loading-host'].architect.build.options.outputPath = output;
    const packedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    const pickerEntry = packedManifest.exports['./case/datetime-picker-v22'];
    assert.equal(pickerEntry.default, './fesm2022/hmcts-rpx-xui-core-lib-case-datetime-picker-v22.mjs');
    const pickerDeclarations = await readFile(join(installed, entryDeclaration(packedManifest, './case/datetime-picker-v22')), 'utf8');
    const pickerRuntime = await readFile(join(installed, pickerEntry.default), 'utf8');
    assert.doesNotMatch(pickerDeclarations, /@ngxmc\/datetime-picker|NgxMat/, 'Angular 22 picker declarations must exclude the Angular 20 picker');
    assert.doesNotMatch(pickerRuntime, /@ngxmc\/datetime-picker|NgxMat/, 'Angular 22 picker runtime must exclude the Angular 20 picker');
    await assert.rejects(stat(join(consumer, 'node_modules/@ngxmc/datetime-picker')), { code: 'ENOENT' });
    const angularCore = JSON.parse(await readFile(join(consumer, 'node_modules/@angular/core/package.json'), 'utf8'));
    assert.equal(angularCore.version, '22.3.0');
    try {
      await cp(fixture, host, { recursive: true });
      await writeFile(angularFile, JSON.stringify(angular));
      await writeFile(join(host, 'main.ts'), `
        import { Component, provideZonelessChangeDetection } from '@angular/core';
        import { bootstrapApplication } from '@angular/platform-browser';
        import { FormControl, FormGroup } from '@angular/forms';
        import { checkboxesBeCheckedValidator } from '@hmcts/rpx-xui-core-lib/forms/validation';
        import { DatetimePickerModule } from '@hmcts/rpx-xui-core-lib/case/datetime-picker-v22';
        @Component({
          selector: 'consumer-angular-cohort', imports: [DatetimePickerModule],
          template: '<main>{{ form.valid }}<ccd-datetime-picker [dateControl]="control"></ccd-datetime-picker></main>'
        })
        class ConsumerCohort {
          form = new FormGroup({ selected: new FormControl(false, { nonNullable: true }) }, checkboxesBeCheckedValidator());
          control = new FormControl('2024-01-15T09:10:11.000');
        }
        bootstrapApplication(ConsumerCohort, { providers: [provideZonelessChangeDetection()] });
      `);
      await run('angular-cohort-build', [join(consumer, 'node_modules/@angular/cli/bin/ng.js'), 'build', 'loading-host'], consumer);
      assert.ok((await stat(join(consumer, output, 'browser/index.html'))).isFile());
      await writeFile(join(evidence, 'angular-22-picker-entry.json'), JSON.stringify({
        angular: angularCore.version, export: pickerEntry, declarationsExcludeNgxmc: true,
        runtimeExcludesNgxmc: true, ngxmcInstalled: false, consumerCompile: 'passed', applicationBuild: 'passed'
      }, null, 2) + '\n');
    } finally {
      await rm(host, { recursive: true, force: true });
      await rm(angularFile, { force: true });
    }
  });
  await check('package.editor-source-case-viewer-api-and-loading', async () => {
    const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    assert.equal(installedManifest.exports['./case/editor-source'].default, './fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs');
    const declarations = await readFile(join(installed, entryDeclaration(installedManifest, './case/editor-source')), 'utf8');
    for (const symbol of ['CaseViewerModule', 'CaseViewerComponent', 'CaseViewComponent', 'CaseResolver', 'EventTriggerResolver', 'viewerRouting']) {
      assert.match(declarations, new RegExp(`\\b${symbol}\\b`), `Packed editor-source declarations must expose ${symbol}`);
    }
    assert.doesNotMatch(declarations, /@ngxmc\/datetime-picker|\bNgxMat/, 'The editor-source API must exclude the Angular 20 picker');
    const measured = await probeLoading(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs', 'CaseViewerModule');
    assert.ok(!measured.externalImports.some(name => /^@ngxmc\/datetime-picker(?:\/|$)/.test(name)),
      'The editor-source runtime closure must exclude the Angular 20 picker');
    assert.ok(measured.bytes <= 2_700_000 && measured.gzipBytes <= 750_000,
      `Packed viewer Core closure exceeds its measured budget: ${measured.bytes} bytes, ${measured.gzipBytes} gzip`);
    report.package.caseViewerLoading = measured;
    await writeFile(join(evidence, 'case-viewer-loading.json'), JSON.stringify(measured, null, 2) + '\n');
  });
  await check('package.file-view-read-lazy-media-viewer', async () => {
    const fileView = await readFile(join(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-file-view-read.mjs'), 'utf8');
    assert.match(fileView, /await import\(["']@hmcts\/media-viewer["']\)/,
      'File-view reader must keep Media Viewer behind a deferred module import');
    assert.doesNotMatch(fileView, /^\s*import\s+(?!\()[^\n]*["']@hmcts\/media-viewer["']/m,
      'File-view entry must not statically import Media Viewer');

    const readFields = await probeLoading(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-read-fields.mjs', 'FieldReadModule');
    assert.equal(readFields.mediaViewer, false, 'Unrelated field-read consumers must not pull Media Viewer');
  });
  await check('package.editor-tabs-selective-entry', async () => {
    const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    assert.equal(installedManifest.exports['./case/editor-tabs'].default, './fesm2022/hmcts-rpx-xui-core-lib-case-editor-tabs.mjs');
    const declarations = await readFile(join(installed, entryDeclaration(installedManifest, './case/editor-tabs')), 'utf8');
    for (const symbol of ['TabComponent', 'TabsComponent', 'TabsModule']) {
      assert.match(declarations, new RegExp(String.raw`\b${symbol}\b`), `Packed editor-tabs declarations must expose ${symbol}`);
    }
    const measured = await probeLoading(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-tabs.mjs', 'TabsModule');
    assert.ok(!measured.payment && !measured.mediaViewer, 'The Toolkit tabs entry must exclude payment and Media Viewer dependencies');
    assert.ok(!measured.editorSource, 'The Toolkit tabs entry must not depend on the full editor/viewer entry');
    report.package.editorTabsLoading = measured;
    await writeFile(join(evidence, 'editor-tabs-loading.json'), JSON.stringify(measured, null, 2) + '\n');
  });
  await cp(join(root, 'tests/package/toolkit-shell-types.ts'), join(consumer, 'toolkit-shell-types.ts'));
  await check('package.toolkit-shell-types', async () => {
    const toolkitCompiler = join(consumer, 'node_modules/typescript/bin/tsc');
    const options = [toolkitCompiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('toolkit-shell-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'toolkit-shell-types.ts'], consumer);
    await run('toolkit-shell-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'toolkit-shell-types.ts'], consumer);
  });
  await check('package.toolkit-shell-selective-entry-graphs', async () => {
    const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    const serverPackages = await nodeOnlyPackages();
    /** @type {[string, string, string[]][]} */
    const entries = [
      ['editor-body', 'BodyModule', []],
      ['editor-alert', 'AlertModule', ['@hmcts/rpx-xui-core-lib/i18n']],
      ['feedback', 'AlertService', ['@hmcts/rpx-xui-core-lib/i18n']],
      ['feedback/state', 'ErrorNotifierService', []],
      ['feedback/state', 'NavigationNotifierService', []],
      ['feedback/state', 'FocusService', []],
      ['query-qualification', 'QueryQualificationModule', [
        '@hmcts/rpx-xui-core-lib/browser/session-storage',
        '@hmcts/rpx-xui-core-lib/browser/window',
        '@hmcts/rpx-xui-core-lib/case/current-user',
        '@hmcts/rpx-xui-core-lib/case/logging',
        '@hmcts/rpx-xui-core-lib/case/models',
        '@hmcts/rpx-xui-core-lib/case/notifier',
        '@hmcts/rpx-xui-core-lib/case/read-fields',
        '@hmcts/rpx-xui-core-lib/case/reference',
        '@hmcts/rpx-xui-core-lib/i18n',
        '@hmcts/rpx-xui-core-lib/util/json',
      ]],
      ['editor-notification-banner', 'NotificationBannerModule', []],
      ['editor-footer', 'FootersModule', ['@hmcts/rpx-xui-core-lib/i18n']],
      ['editor-header', 'HeadersModule', ['@hmcts/rpx-xui-core-lib/i18n']],
    ];
    const measuredEntries = Object.fromEntries(await Promise.all(entries.map(async ([entry, symbol, allowedCoreImports]) => {
      const stem = `case-${entry.replaceAll('/', '-')}`;
      const manifestEntry = `./case/${entry}`;
      const expectedFile = `fesm2022/hmcts-rpx-xui-core-lib-${stem}.mjs`;
      assert.equal(installedManifest.exports[manifestEntry].default, `./${expectedFile}`);
      const [declarations, measured] = await Promise.all([
        readFile(join(installed, entryDeclaration(installedManifest, manifestEntry)), 'utf8'),
        probeLoading(installed, expectedFile, symbol),
      ]);
      assert.match(declarations, new RegExp(String.raw`\b${symbol}\b`), `${entry} must expose ${symbol}`);
      assert.deepEqual(measured.coreEntries, allowedCoreImports, `${entry} must load only its declared Core dependencies`);
      assert.ok(!measured.payment && !measured.mediaViewer, `${entry} must exclude payment and Media Viewer`);
      if (entry === 'editor-alert') {
        assert.ok(!measured.externalImports.includes('@angular/router'), 'The presentation-only AlertModule must exclude Angular Router');
      }
      if (entry === 'feedback/state') {
        assert.ok(measured.externalImports.includes('@angular/core'));
        assert.ok(measured.externalImports.every(name => name === '@angular/core' || name === 'rxjs'), 'Feedback state must load only Angular core and RxJS');
      }
      if (entry === 'feedback') {
        assert.ok(measured.externalImports.includes('@angular/router') && measured.externalImports.includes('dexie'), 'Translated alerts require Router and the translation store');
      }
      if (entry === 'feedback' || entry === 'feedback/state' || entry === 'query-qualification') {
        assert.ok(!measured.editorSource && !measured.ngxEditor, `${entry} must exclude the editor and rich-text writer`);
        assert.deepEqual(findForbiddenExternalImports(measured.externalImports, serverPackages, []), [], `${entry} must exclude Node dependencies`);
      }
      return [entry === 'feedback/state' ? `${entry}/${symbol}` : entry, measured];
    })));
    report.package.toolkitShellLoading = measuredEntries;
    await writeFile(join(evidence, 'toolkit-shell-loading.json'), JSON.stringify(measuredEntries, null, 2) + '\n');
  });
  assert.equal(JSON.parse(await readFile(join(installed, 'node/package.json'), 'utf8')).type, 'commonjs', 'Packed Node marker must survive installation');
  const compiler = join(consumer, 'node_modules/typescript/bin/tsc');
  await check('package.strict-node', () => run('strict-node', [compiler, '-p', 'tsconfig.node.json'], consumer));
  for (const entry of ['node', 'server', 'auth', 'session', 'security', 'logging']) {
    await check(`package.strict-node-${entry}-types`, () => run(`strict-node-${entry}-types`, [
      compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022',
      '--module', 'ES2022', '--moduleResolution', 'node', '--noEmit', ...(entry === 'node' ? ['--types', 'node'] : []), `node-${entry}-types.ts`,
    ], consumer));
  }
  await check('package.toolkit-public-contracts', async () => {
    await verifyToolkitPublicContracts({ root, consumer, installed, evidence, run });
  });
  for (const [id, fixture, resolution] of [
    ['package.strict-node-strategy-extension-types', 'node-strategy-extension-types.ts', 'node'],
    ['package.strict-commonlib-gov-ui-types', 'form-group-gov-ui-types.ts', 'bundler'],
  ]) {
    await check(id, () => run(id, [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', resolution, '--noEmit', fixture], consumer));
  }
  await check('package.strict-commonlib-shell-types', () => run('strict-commonlib-shell-types', [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'bundler', '--noEmit', 'commonlib-shell-types.ts'], consumer));
  await cp(join(root, 'tests/package/commonlib-compat-types.ts'), join(consumer, 'commonlib-compat-types.ts'));
  await check('package.strict-commonlib-compat-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--noEmit'];
    await run('commonlib-compat-types-bundler', [...options, '--module', 'ES2022', '--moduleResolution', 'bundler', 'commonlib-compat-types.ts'], consumer);
  });
  await cp(join(root, 'tests/package/commonlib-compat-runtime.mjs'), join(consumer, 'commonlib-compat-runtime.mjs'));
  await check('package.runtime-commonlib-compat-arrays', () => run('commonlib-compat-runtime', ['commonlib-compat-runtime.mjs'], consumer));
  await cp(join(root, 'tests/fixtures/package/commonlib-checkbox-types.ts'), join(consumer, 'commonlib-checkbox-types.ts'));
  await check('package.strict-commonlib-checkbox-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--noEmit'];
    await run('commonlib-checkbox-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'commonlib-checkbox-types.ts'], consumer);
    await run('commonlib-checkbox-types-bundler', [...options, '--module', 'ES2022', '--moduleResolution', 'bundler', 'commonlib-checkbox-types.ts'], consumer);
  });
  await check('package.strict-bundler', () => run('strict-bundler', [compiler, '-p', 'tsconfig.bundler.json'], consumer));
  await check('package.node-logging-isolation', async () => {
    const result = buildSync({ entryPoints: ['node-logging-types.ts'], absWorkingDir: consumer, bundle: true,
      platform: 'node', format: 'cjs', write: false, metafile: true, logLevel: 'silent' });
    const inputs = Object.keys(result.metafile.inputs).map(path => path.replaceAll('\\', '/'));
    assert.ok(!inputs.some(path => /\/node\/server\/(?:auth|session|security)\//.test(path)), 'Logging graph must exclude other server capabilities');
    assert.ok(!inputs.some(path => /\/node_modules\/(?:passport|redis|helmet|@angular)\//.test(path)), 'Logging graph must exclude unrelated dependencies');
    await writeFile(join(evidence, 'node-logging-metafile.json'), JSON.stringify(result.metafile, null, 2));
    await run('node-logging-runtime', ['node-logging-runtime.cjs'], consumer);
    const denied = await run('node-logging-browser-denied', ['--conditions=browser', 'node-logging-runtime.cjs'], consumer, 1);
    assert.match(denied, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    assert.throws(() => buildSync({ stdin: { contents: "import {getLogger} from '@hmcts/rpx-xui-core-lib/node/server/logging'; console.log(getLogger);", resolveDir: consumer },
      absWorkingDir: consumer, bundle: true, platform: 'browser', write: false, logLevel: 'silent' }), /Could not resolve/);
  });
  await check('package.node-logging-loading-fault', async () => {
    const file = join(installed, 'node/server/logging/index.js');
    const original = await readFile(file);
    try {
      await writeFile(file, Buffer.concat([original, Buffer.from("\nrequire('../auth');\n")]));
      const diagnostic = await run('node-logging-loading-fault', ['node-logging-runtime.cjs'], consumer, 1);
      assert.match(diagnostic, /Logger entry must not load authentication, session or security code/);
    } finally { await writeFile(file, original); }
    await run('node-logging-restored', ['node-logging-runtime.cjs'], consumer);
  });

  await check('package.node-security-consumer-contracts', async () => {
    const compiled = buildSync({ entryPoints: ['node-security-types.ts'], absWorkingDir: consumer, bundle: true,
      platform: 'node', format: 'cjs', packages: 'external', metafile: true, outfile: join(consumer, 'node-security-config.cjs') });
    for (const app of ['mc', 'mo', 'ao']) assert.ok(Object.keys(compiled.metafile.inputs).some(path => path.endsWith(`node-csp-config/${app}.ts`)));
    await checkPackedExpress('node-security-consumer', consumer);
    await run('node-security-consumer-runtime', ['node-security-runtime.mjs'], consumer);
  });

  for (const fault of [
    { id: 'nonce', original: "node_crypto_1.default.randomBytes(16).toString('base64')", replacement: "'reused-test-nonce'", reason: /different response nonces/ },
    { id: 'header', original: "`'nonce-${nonce}'`", replacement: JSON.stringify("'nonce-omitted'"), reason: /CSP header must contain rendered nonce/ },
    { id: 'merge', original: '[...previous, ...values]', replacement: 'values', reason: /CSP merge must retain default script sources/ },
  ]) {
    await check(`package.node-security-${fault.id}-fault`, async () => {
      const entry = join(installed, 'node/server/security/csp.js');
      const original = await readFile(entry, 'utf8');
      assert.ok(original.includes(fault.original), 'Missing intended CSP fault target');
      try {
        await writeFile(entry, original.replaceAll(fault.original, fault.replacement));
        const diagnostic = await run(`node-security-${fault.id}-fault`, ['node-security-runtime.mjs'], consumer, 1);
        assert.match(diagnostic, fault.reason);
      } finally { await writeFile(entry, original); }
    });
  }
  await check('package.node-security-restored', () => run('node-security-restored', ['node-security-runtime.mjs'], consumer));
  await check('package.node-security-browser-denied', async () => {
    const diagnostic = await run('browser-condition-security-denied', ['--conditions=browser', '--input-type=module', '-e', "await import('@hmcts/rpx-xui-core-lib/node/server/security');"], consumer, 1);
    assert.match(diagnostic, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    assert.throws(() => buildSync({ stdin: { contents: "import {csp} from '@hmcts/rpx-xui-core-lib/node/server/security'; console.log(csp);", resolveDir: consumer },
      absWorkingDir: consumer, bundle: true, platform: 'browser', write: false, logLevel: 'silent' }), /Could not resolve/);
  });

  for (const version of ['8.1.0', '8.2.0']) {
    const label = `helmet-${version.replaceAll('.', '_')}`;
    await check(`package.${label}-cohort`, async () => {
      const cohort = join(scratch, label);
      await cp(join(root, 'tests/fixtures/package'), cohort, { recursive: true });
      await cp(candidate, join(cohort, 'candidate.tgz'));
      const providers = ['@types/express', '@types/express-session', '@types/node', '@types/passport', '@types/passport-oauth2', 'express'];
      const dependencies = Object.fromEntries(providers.map(name => [name, manifest.dependencies[name]]));
      await writeFile(join(cohort, 'package.json'), JSON.stringify({ name: label.replaceAll('_', '-'), private: true, type: 'module', packageManager: 'yarn@4.19.0',
        dependencies: { ...dependencies, '@hmcts/rpx-xui-core-lib': 'file:./candidate.tgz', helmet: version } }) + '\n');
      await writeFile(join(cohort, '.yarnrc.yml'), [
        'nodeLinker: node-modules',
        ''
      ].join('\n'));
      await run(`${label}-lock`, [yarn, 'install', '--mode=update-lockfile'], cohort);
      const lock = await readFile(join(cohort, 'yarn.lock'), 'utf8');
      await run(`${label}-install`, [yarn, 'install', '--immutable', '--mode=skip-build'], cohort);
      assert.equal(await readFile(join(cohort, 'yarn.lock'), 'utf8'), lock);
      await cp(join(cohort, 'package.json'), join(evidence, `${label}-package.json`));
      await writeFile(join(evidence, `${label}-yarn.lock`), lock);
      await run(`${label}-version`, ['--input-type=commonjs', '-e', "const assert=require('node:assert/strict');const {createRequire}=require('node:module');const fromCore=createRequire(require.resolve('@hmcts/rpx-xui-core-lib/node/server/security'));assert.equal(fromCore('helmet'),require('helmet'));assert.equal(require('./node_modules/helmet/package.json').version,process.argv[1]);", version], cohort);
      await run(`${label}-types`, [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'node', '--noEmit', 'node-security-types.ts'], cohort);
      buildSync({ entryPoints: ['node-security-types.ts'], absWorkingDir: cohort, bundle: true, platform: 'node', format: 'cjs', packages: 'external', outfile: join(cohort, 'node-security-config.cjs') });
      await checkPackedExpress(label, cohort);
      await run(`${label}-http`, ['node-security-runtime.mjs'], cohort);
      await run(`${label}-audit`, [yarn, 'npm', 'audit', '--all', '--recursive', '--json'], cohort);
      const browserReport = join(evidence, `${label}-browser.json`);
      const config = { testDir: join(root, 'tests/browser/node-security'), testMatch: 'csp.spec.mjs', forbidOnly: true, workers: 1, retries: 0,
        timeout: 15000, outputDir: join(evidence, `${label}-browser-artifacts`), reporter: [['line'], ['json', { outputFile: browserReport }]],
        projects: [{ name: 'chromium', use: { browserName: 'chromium', headless: true, trace: 'retain-on-failure', video: 'off' } }] };
      const configFile = join(cohort, 'playwright.config.cjs');
      await writeFile(configFile, `process.env.CORE_CSP_HOST_MODULE=${JSON.stringify(pathToFileURL(join(cohort, 'node-security-host.mjs')).href)};\nmodule.exports=${JSON.stringify(config)};\n`);
      await run(`${label}-browser`, [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', configFile], cohort);
      const outcomes = browserOutcomes(JSON.parse(await readFile(browserReport, 'utf8')), 'packageCsp', { repository: root, configFile });
      const expected = JSON.parse(await readFile(join(root, 'tests/contracts.json'), 'utf8')).browser.required.filter(test => test.feature === 'node-security');
      assert.ok(expected.length > 0, 'CSP cohort must have required browser cases');
      assert.equal(outcomes.length, expected.length, 'CSP cohort must execute every registered browser case');
      assert.ok(outcomes.every(test => test.passed), 'CSP cohort cannot pass with skipped, retried or failed browser cases');
      for (const test of expected) {
        const matches = outcomes.filter(result => result.id === JSON.stringify([test.projectName, test.title]));
        assert.equal(matches.length, 1, 'CSP cohort required browser case missing or duplicated');
        assert.equal(matches[0].file, test.file, 'CSP cohort browser case source differs from its registered file');
      }
    });
  }

  await check('package.loading-angular-build', async () => {
    await cp(join(root, 'tests/fixtures/packed-loading'), join(consumer, 'loading-host'), { recursive: true });
    await cp(join(consumer, 'loading-host/angular.json'), join(consumer, 'angular.json'));
    await run('loading-angular-build', [join(consumer, 'node_modules/@angular/cli/bin/ng.js'), 'build', 'loading-host'], consumer, 0, 10 * 60_000);
    const directory = join(consumer, 'loading-dist/browser');
    const graph = inspectLoadingGraph(directory);
    const mapFile = join(directory, graph.date + '.map');
    const mapBytes = await readFile(mapFile);
    try { await rm(mapFile); assert.throws(() => inspectLoadingGraph(directory), /ENOENT/); } finally { await writeFile(mapFile, mapBytes); }
    await cp(join(consumer, 'loading-dist'), join(evidence, 'loading-dist'), { recursive: true });
    await writeFile(join(evidence, 'loading-graph.json'), JSON.stringify({ ...graph, ...currentIdentity(root), sourceSnapshot: builtSnapshot, candidateSha256: report.package.sha256 }) + '\n');
    for (const entry of ['forms-validation', 'case-editor-date', 'case-session-error', 'case-logging', 'case-session-guard']) {
      const name = 'fesm2022/hmcts-rpx-xui-core-lib-' + entry + '.mjs';
      const extracted = spawnSync('/usr/bin/tar', ['-xOf', candidate, 'package/' + name]);
      assert.equal(extracted.status, 0, 'Packed entry must be extractable');
      const installedBytes = await readFile(join(installed, name));
      assertPackedBytes(installedBytes, extracted.stdout);
      assert.throws(() => assertPackedBytes(Buffer.concat([installedBytes, Buffer.from('fault')]), extracted.stdout), /differ/);
    }
    env.CORE_LOADING_HOST = directory;
    env.CORE_LOADING_ID = randomUUID();
    env.CORE_LOADING_PORT = await availableLocalPort();
    env.CORE_LOADING_REPORT = join(evidence, 'loading-browser.json');
    env.CORE_LOADING_OUTPUT = join(evidence, 'loading-browser');
    env.CORE_DATE_CHUNK = graph.date;
    env.CORE_SESSION_CHUNK = graph.session;
    try {
      await run('loading-browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'loading.spec.mjs'], root);
      const outcomes = browserOutcomes(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')), 'packedLoading');
      const expected = [
        'installed package keeps date and session pages lazy and usable',
        'installed lookup uses the consuming application HTTP provider and renders results',
        'installed session guard allows a protected route when user details are absent',
        'installed session guard allows a protected route when user details are valid JSON',
        'installed session guard redirects malformed user details to the lazy error page without exposing the stored value'
      ].map(title => ({ title, file: 'tests/packed-loading/loading.spec.mjs' }));
      assert.equal(outcomes.length, expected.length, 'Every installed loading and session-guard browser case must execute once');
      for (const test of expected) {
        const matches = outcomes.filter(result => result.id === JSON.stringify(['chromium', test.title]));
        assert.equal(matches.length, 1, 'Installed browser cases cannot be missing, retried or duplicated');
        assert.equal(matches[0].passed, true, 'Installed browser cases cannot be skipped or failed');
        assert.equal(matches[0].file, test.file, 'Installed browser case source differs from the packed-loading spec');
      }
    } finally {
      for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT', 'CORE_DATE_CHUNK', 'CORE_SESSION_CHUNK']) delete env[key];
    }
  });

  await check('package.translation-counterpart-browser', async () => {
    env.CORE_LOADING_HOST = join(consumer, 'loading-dist/browser');
    env.CORE_LOADING_ID = randomUUID();
    env.CORE_LOADING_PORT = await availableLocalPort();
    env.CORE_LOADING_REPORT = join(evidence, 'translation-counterpart-browser.json');
    env.CORE_LOADING_OUTPUT = join(evidence, 'translation-counterpart-browser');
    try {
      await run('translation-counterpart-browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'translation.spec.mjs'], root);
      const outcomes = browserOutcomes(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')), 'packedLoading');
      const expected = [
        'installed Translation counterpart shares providers, requests and browser cache with Core',
        'installed Translation counterpart cancels its scoped owner without destroying the Core root',
      ].map(title => ({ title, file: 'tests/packed-loading/translation.spec.mjs' }));
      assert.equal(outcomes.length, expected.length, 'Every counterpart browser case must execute');
      for (const test of expected) {
        const matches = outcomes.filter(result => result.id === JSON.stringify(['chromium', test.title]));
        assert.equal(matches.length, 1, 'Counterpart browser cases cannot be missing, retried or duplicated');
        assert.equal(matches[0].passed, true, 'Counterpart browser cases cannot be skipped or failed');
        assert.equal(matches[0].file, test.file, 'Counterpart browser case source differs from its packed-loading spec');
      }
    } finally {
      for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT']) delete env[key];
    }
  });

  for (const split of [false, true]) {
    const name = split ? 'filter-service-identity-fault' : 'filter-service-identity';
    await check('package.' + name, async () => {
      env.CORE_LOADING_HOST = join(consumer, 'loading-dist/browser');
      env.CORE_LOADING_ID = randomUUID();
      env.CORE_LOADING_PORT = await availableLocalPort();
      env.CORE_LOADING_REPORT = join(evidence, name + '-browser.json');
      env.CORE_LOADING_OUTPUT = join(evidence, name + '-browser');
      env.CORE_FILTER_SPLIT = split ? '1' : '0';
      try {
        const diagnostic = await run(name, [join(root, 'node_modules/@playwright/test/cli.js'), 'test',
          '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'filter.spec.mjs'], root, split ? 1 : 0);
        const outcomes = browserOutcomes(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')), 'packedLoading');
        assert.equal(outcomes.length, 1, 'The installed filter probe must execute exactly once');
        assert.equal(outcomes[0].id, JSON.stringify(['chromium', 'the installed Generic Filter Apply updates the directly injected FilterService stream']));
        assert.equal(outcomes[0].passed, !split);
        assert.equal(outcomes[0].file, 'tests/packed-loading/filter.spec.mjs', 'Filter browser case source differs from the packed-loading spec');
        if (split) assert.match(diagnostic, /Generic Filter Apply must notify the directly injected FilterService stream[\s\S]*Received: null/);
      } finally {
        for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT', 'CORE_FILTER_SPLIT']) delete env[key];
      }
    });
  }

  await check('package.loading-eager-fault', async () => {
    const main = join(consumer, 'loading-host/main.ts');
    const original = await readFile(main, 'utf8');
    try {
      await writeFile(main, original + "\nimport { DateInputComponent } from '@hmcts/rpx-xui-core-lib/case/editor-date';\nconsole.log(DateInputComponent);\n");
      await run('loading-eager-mutant-build', [join(root, 'node_modules/@angular/cli/bin/ng.js'), 'build', 'loading-host', '--output-path', 'loading-mutant'], consumer);
      let detected = false;
      try { inspectLoadingGraph(join(consumer, 'loading-mutant/browser')); } catch (error) {
        assert.match(error.message, /Date entry must not be in the initial static graph/);
        detected = true;
      }
      const directory = join(consumer, 'loading-mutant/browser');
      const files = (await readdir(directory)).filter(file => file.endsWith('.js.map'));
      const findChunk = async suffix => {
        const matches = [];
        for (const file of files) {
          const map = JSON.parse(await readFile(join(directory, file), 'utf8'));
          if (map.sources.some(source => source.endsWith(suffix))) matches.push(file.slice(0, -4));
        }
        assert.equal(matches.length, 1, 'Expected exactly one mutant source map');
        return matches[0];
      };
      env.CORE_LOADING_HOST = directory;
      env.CORE_LOADING_ID = randomUUID();
      env.CORE_LOADING_PORT = await availableLocalPort();
      env.CORE_LOADING_REPORT = join(evidence, 'loading-eager-browser.json');
      env.CORE_LOADING_OUTPUT = join(evidence, 'loading-eager-browser');
      env.CORE_DATE_CHUNK = await findChunk('/hmcts-rpx-xui-core-lib-case-editor-date.mjs');
      env.CORE_SESSION_CHUNK = await findChunk('/hmcts-rpx-xui-core-lib-case-session-error.mjs');
      try {
        await run('loading-eager-browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(root, 'tests/packed-loading/playwright.config.mjs'), 'loading.spec.mjs'], root, 1);
        assertEagerDateFailure(JSON.parse(await readFile(env.CORE_LOADING_REPORT, 'utf8')));
      } finally {
        for (const key of ['CORE_LOADING_HOST', 'CORE_LOADING_ID', 'CORE_LOADING_PORT', 'CORE_LOADING_REPORT', 'CORE_LOADING_OUTPUT', 'CORE_DATE_CHUNK', 'CORE_SESSION_CHUNK']) delete env[key];
      }
      assert.equal(detected, true, 'Eager date import must fail the graph check');
      await writeFile(join(evidence, 'loading-eager-fault.json'), JSON.stringify({ detected, reason: 'Date entry must not be in the initial static graph', candidateSha256: report.package.sha256 }) + '\n');
    } finally {
      await writeFile(main, original);
    }
  });

  await verifyProductionLoading({ root, scratch, candidate, evidence, identity: { ...currentIdentity(root), sourceSnapshot: builtSnapshot }, packageSha256: report.package.sha256, env, run, check, availableLocalPort });

  await check('package.installed-runtime', async () => {
    await run('installed-runtime', ['runtime.mjs'], consumer);
    for (const entry of sourceLicenceEntries) {
      assert.equal(await readFile(join(installed, entry, 'LICENCE'), 'utf8'), await readFile(join(root, 'projects/core-lib', entry, 'LICENCE'), 'utf8'), 'Copied source licence must survive immutable installation');
    }
  });

  await check('package.validation-ao-reinvite', async () => {
    await cp(join(root, 'tests/fixtures/package/validation-ao-reinvite.mjs'), join(consumer, 'validation-ao-reinvite.mjs'));
    await run('validation-ao-reinvite', ['validation-ao-reinvite.mjs'], consumer);
  });

  const graph = () => {
    const result = buildSync({ entryPoints: ['validation-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
    assert.ok(used.some((path) => path.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-forms-validation.mjs')), 'Installed validation FESM must contribute bytes');
    assert.ok(!used.some((path) => /hmcts-rpx-xui-core-lib-i18n\.mjs|(?:^|\/)dexie(?:\/|$)|(?:^|\/)luxon(?:\/|$)|(?:^|\/)node(?:\/|$)|^node:/.test(path)), 'Validation graph must exclude i18n, Dexie, Luxon and Node');
    return result.metafile;
  };
  await cp(join(root, 'tests/loading-state/loading-state.test.mjs'), join(consumer, 'loading-state.test.mjs'));
  await check('package.loading-state-behavior', () => run('loading-state-behavior', ['--test', 'loading-state.test.mjs'], consumer));

  await check('package.loading-state-graph', async () => {
    const result = buildSync({ entryPoints: ['loading-state-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
    assert.ok(used.some(path => path.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-ui-loading-state.mjs')));
    assert.ok(!used.some(path => /hmcts-rpx-xui-core-lib-(?:ui-loading-spinner|ui-contact-details|ui-due-date|ui-accessibility|case-|forms-|i18n)|(?:^|\/)node(?:\/|$)|^node:/.test(path)));
  });

  await cp(join(root, 'tests/find-person/find-person.test.mjs'), join(consumer, 'find-person.test.mjs'));
  await cp(join(root, 'tests/find-person-component/contracts.test.mjs'), join(consumer, 'find-person-component-contracts.test.mjs'));
  await cp(join(root, 'tests/find-person-component/stale.test.mjs'), join(consumer, 'find-person-component-stale.test.mjs'));
  await cp(join(root, 'tests/find-person-component/reuse.test.mjs'), join(consumer, 'find-person-component-reuse.test.mjs'));
  await check('package.find-person-behavior', () => run('find-person-behavior', ['--test', 'find-person.test.mjs', 'find-person-component-contracts.test.mjs', 'find-person-component-stale.test.mjs', 'find-person-component-reuse.test.mjs'], consumer));

  await cp(join(root, 'tests/session-storage/session-storage.test.mjs'), join(consumer, 'session-storage.test.mjs'));
  await check('package.session-storage-behavior', () => run('session-storage-behavior', ['--test', 'session-storage.test.mjs'], consumer));
  await check('package.session-storage-graph', async () => {
    const graph = (contents) => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verifyStorageGraph = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.equal(core.length, 1, 'Storage graph must contain exactly one core module');
      assert.ok(core[0].endsWith('/fesm2022/hmcts-rpx-xui-core-lib-browser-session-storage.mjs'));
      assert.ok(!used.some(path => /(?:^|\/)node(?:\/|$)|^node:/.test(path)), 'Storage entry must not pull Node capabilities');
    };
    const source = await readFile(join(consumer, 'session-storage-graph.mjs'), 'utf8');
    verifyStorageGraph(graph(source));
    assert.throws(() => verifyStorageGraph(graph(`${source}\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);`)), /exactly one core module/);
  });

  await cp(join(root, 'tests/task-data/task-data.test.mjs'), join(consumer, 'task-data.test.mjs'));
  await check('package.task-data-behavior', () => run('task-data-behavior', ['--test', 'task-data.test.mjs'], consumer));
  await check('package.task-data-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.equal(core.length, 2, 'Task graph must contain task and storage core modules');
      assert.ok(core.some(path => path.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-ui-task-data.mjs')));
      assert.ok(core.some(path => path.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-browser-session-storage.mjs')));
      assert.ok(!used.some(path => /(?:^|\/)node(?:\/|$)|^node:/.test(path)));
    };
    const source = await readFile(join(consumer, 'task-data-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(`${source}\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);`)), /task and storage/);
  });

  await check('package.case-sharing-state-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.equal(core.length, 1, 'Case sharing state graph must contain exactly one core module');
      assert.ok(core[0].endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-sharing-state.mjs'));
      assert.ok(!used.some(path => /(?:^|\/)node(?:\/|$)|^node:/.test(path)));
    };
    const source = await readFile(join(consumer, 'case-sharing-state-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(`${source}\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);`)), /exactly one core module/);
  });

  await cp(join(root, 'tests/case-sharing/state.test.mjs'), join(consumer, 'case-sharing-state.test.mjs'));
  await check('package.case-sharing-state-behavior', () => run('case-sharing-state-behavior', ['--test', 'case-sharing-state.test.mjs'], consumer));

  await cp(join(root, 'tests/case-sharing/selected-case.test.mjs'), join(consumer, 'selected-case.test.mjs'));
  await cp(join(root, 'tests/case-sharing/share-case.test.mjs'), join(consumer, 'share-case.test.mjs'));
  await check('package.selected-case-behavior', () => run('selected-case-behavior', ['--test', 'selected-case.test.mjs'], consumer));
  await check('package.share-case-behavior', () => run('share-case-behavior', ['--test', 'share-case.test.mjs'], consumer));

  await cp(join(root, 'tests/organisation/user-details.test.mjs'), join(consumer, 'user-details.test.mjs'));
  await check('package.user-details-behavior', () => run('user-details-behavior', ['--test', 'user-details.test.mjs'], consumer));
  await cp(join(root, 'tests/organisation/user-list.test.mjs'), join(consumer, 'user-list.test.mjs'));
  await check('package.user-list-behavior', () => run('user-list-behavior', ['--test', 'user-list.test.mjs'], consumer));
  await cp(join(root, 'tests/pagination/pagination.test.mjs'), join(consumer, 'pagination.test.mjs'));
  await check('package.pagination-behavior', () => run('pagination-behavior', ['--test', 'pagination.test.mjs'], consumer));
  await cp(join(root, 'tests/form-primitives/controls.test.mjs'), join(consumer, 'gov-controls.test.mjs'));
  await cp(join(root, 'tests/form-primitives/identity.test.mjs'), join(consumer, 'form-primitives.test.mjs'));
  await check('package.gov-controls-behavior', () => run('gov-controls-behavior', ['--test', 'gov-controls.test.mjs', 'form-primitives.test.mjs'], consumer));
  await check('package.gov-controls-browser', async () => {
    await run('gov-controls-browser', [
      join(root, 'tests/form-primitives/packed-browser.mjs'), consumer, report.package.sha256, await availableLocalPort()
    ], root);
  });
  await check('package.host-foundation-packed', async () => {
    const proof = JSON.parse(await readFile(join(root, 'test-results/form-controls-packed/artifact.json'), 'utf8'));
    assert.equal(proof.sha256, report.package.sha256);
    assert.equal(proof.sourceSnapshot, builtSnapshot);
    assert.equal(proof.foundationSourceSha256, createHash('sha256').update(await readFile(join(root, 'apps/test-host/foundation.scss'))).digest('hex'));
    assert.equal(proof.govukVersion, JSON.parse(await readFile(join(root, 'node_modules/govuk-frontend/package.json'), 'utf8')).version);
  });
  await check('package.commonlib-primitives-packed-browser', async () => {
    const controlsEvidence = JSON.parse(await readFile(join(output, 'form-controls-packed/artifact.json'), 'utf8'));
    assert.equal(controlsEvidence.sha256, report.package.sha256, 'Packed controls must use the verified package artifact');
    assert.equal(controlsEvidence.sourceSnapshot, report.package.sourceSnapshot, 'Packed controls must match the package source snapshot');
    const packedReport = JSON.parse(await readFile(join(output, 'form-controls-packed/browser.json'), 'utf8'));
    const inventory = JSON.parse(await readFile(join(root, 'tests/contracts.json'), 'utf8'));
    const expected = inventory.browser.required.filter(row => row.feature === 'commonlib-primitives').map(row => row.title).sort((a, b) => a.localeCompare(b));
    function titles(suite) { return [...(suite.specs ?? []).map(spec => spec.title), ...(suite.suites ?? []).flatMap(titles)]; }
    assert.deepEqual(titles(packedReport).filter(title => expected.includes(title)).sort((a, b) => a.localeCompare(b)), expected);
    assert.equal(packedReport.stats.unexpected, 0);
    assert.equal(packedReport.stats.skipped, 0);
    assert.equal(packedReport.stats.flaky, 0);
  });
  await cp(join(root, 'tests/package/commonlib-primitives-types.ts'), join(consumer, 'commonlib-primitives-types.ts'));
  await check('package.commonlib-primitives-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('commonlib-primitives-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'commonlib-primitives-types.ts'], consumer);
    await run('commonlib-primitives-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'commonlib-primitives-types.ts'], consumer);
  });
  await cp(join(root, 'tests/package/gov-controls-types.ts'), join(consumer, 'gov-controls-types.ts'));
  await check('package.gov-controls-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('gov-controls-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'gov-controls-types.ts'], consumer);
    await run('gov-controls-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'gov-controls-types.ts'], consumer);
  });
  await check('package.gov-controls-graphs', async () => {
    const entries = ['gov-radio', 'gov-radios', 'gov-checkboxes', 'gov-textarea', 'gov-file-upload', 'form-group'];
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = (result, entry) => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const allowed = new Set(['i18n', 'ui-gov-input', 'ui-form-label', `ui-${entry}`]);
      if (['gov-radio', 'gov-radios'].includes(entry)) allowed.add('ui-form-group');
      if (entry === 'gov-radios') allowed.add('ui-gov-radio');
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/')).map(path => path.split('/').at(-1));
      assert.ok(core.includes(`hmcts-rpx-xui-core-lib-ui-${entry}.mjs`));
      assert.ok(core.every(name => allowed.has(name.replace('hmcts-rpx-xui-core-lib-', '').replace('.mjs', ''))), `Unrelated Core code in ${entry}`);
    };
    const modules = ['GovRadioModule', 'GovRadiosModule', 'GovCheckboxesModule', 'GovTextareaModule', 'GovFileUploadModule', 'FormGroupModule'];
    for (const [index, entry] of entries.entries()) verify(graph(`import '@angular/compiler'; import { ${modules[index]} } from '@hmcts/rpx-xui-core-lib/ui/${entry}'; console.log(${modules[index]});`), entry);
    assert.throws(() => verify(graph("import '@angular/compiler'; import { GovTextareaModule } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea'; import { InvitationModule } from '@hmcts/rpx-xui-core-lib/ui/invitation'; console.log(GovTextareaModule, InvitationModule);"), 'gov-textarea'), /Unrelated Core code/);
  });
  await check('package.commonlib-checkbox-graphs', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/')).map(path => path.split('/').at(-1));
      const allowed = new Set(['hmcts-rpx-xui-core-lib-i18n.mjs', 'hmcts-rpx-xui-core-lib-ui-gov-checkbox.mjs', 'hmcts-rpx-xui-core-lib-ui-gov-input.mjs', 'hmcts-rpx-xui-core-lib-ui-form-group.mjs', 'hmcts-rpx-xui-core-lib-ui-form-label.mjs']);
      assert.ok(core.includes('hmcts-rpx-xui-core-lib-ui-gov-checkbox.mjs'), 'Checkbox entry must be in the runtime graph');
      assert.ok(core.every(name => allowed.has(name)), `Checkbox entry must exclude unrelated Core entries: ${core.join(', ')}`);
    };
    const source = "import '@angular/compiler'; import { GovCheckboxModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkbox'; console.log(GovCheckboxModule);";
    verify(graph(source));
    assert.throws(() => verify(graph(`${source} import { InvitationModule } from '@hmcts/rpx-xui-core-lib/ui/invitation'; console.log(InvitationModule);`)), /exclude unrelated Core entries/);
  });
  await check('package.commonlib-checkbox-identity', async () => {
    await cp(join(root, 'tests/package/commonlib-checkbox-identity.mjs'), join(consumer, 'commonlib-checkbox-identity.mjs'));
    await run('commonlib-checkbox-identity', ['commonlib-checkbox-identity.mjs'], consumer);
  });
  await check('package.commonlib-primitives-graphs', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = (result, entry, expected) => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([path]) => path.replaceAll('\\', '/')));
      const core = used.filter(path => path.includes('/@hmcts/rpx-xui-core-lib/')).map(path => path.split('/').at(-1)).sort((left, right) => left.localeCompare(right));
      assert.deepEqual(core, expected.map(name => `hmcts-rpx-xui-core-lib-${name}.mjs`).sort((left, right) => left.localeCompare(right)), `Unexpected Core entries in ${entry} graph`);
    };
    const letGraph = graph("import '@angular/compiler'; import { LetModule } from '@hmcts/rpx-xui-core-lib/ui/let'; console.log(LetModule);");
    const tabsGraph = graph("import '@angular/compiler'; import { TabsModule } from '@hmcts/rpx-xui-core-lib/ui/tabs'; console.log(TabsModule);");
    const tableGraph = graph("import '@angular/compiler'; import { GovukTableModule } from '@hmcts/rpx-xui-core-lib/ui/gov-uk-table'; console.log(GovukTableModule);");
    const identityGraph = graph("import '@angular/compiler'; import { HmctsIdentityBarModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-identity-bar'; console.log(HmctsIdentityBarModule);");
    verify(letGraph, 'let', ['ui-let']);
    verify(tabsGraph, 'tabs', ['i18n', 'ui-tabs']);
    verify(tableGraph, 'gov-uk-table', ['i18n', 'ui-gov-uk-table']);
    verify(identityGraph, 'hmcts-identity-bar', ['i18n', 'ui-hmcts-identity-bar']);
    assert.throws(() => verify(graph("import '@angular/compiler'; import { LetModule } from '@hmcts/rpx-xui-core-lib/ui/let'; import { TabsModule } from '@hmcts/rpx-xui-core-lib/ui/tabs'; console.log(LetModule, TabsModule);"), 'let', ['ui-let']), /Unexpected Core entries in let graph/);
    assert.throws(() => verify(graph("import '@angular/compiler'; import { GovukTableModule } from '@hmcts/rpx-xui-core-lib/ui/gov-uk-table'; import { HmctsIdentityBarModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-identity-bar'; console.log(GovukTableModule, HmctsIdentityBarModule);"), 'gov-uk-table', ['i18n', 'ui-gov-uk-table']), /Unexpected Core entries in gov-uk-table graph/);
    await writeFile(join(evidence, 'commonlib-primitives-graphs.json'), JSON.stringify({ let: letGraph.metafile, tabs: tabsGraph.metafile, govukTable: tableGraph.metafile, identityBar: identityGraph.metafile }, null, 2));
  });

  await cp(join(root, 'tests/package/pagination-types.ts'), join(consumer, 'pagination-types.ts'));
  await check('package.pagination-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('pagination-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'pagination-types.ts'], consumer);
    await run('pagination-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'pagination-types.ts'], consumer);
  });
  await cp(join(root, 'tests/package/hmcts-shell-types.ts'), join(consumer, 'hmcts-shell-types.ts'));
  await check('package.hmcts-shell-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('hmcts-shell-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'hmcts-shell-types.ts'], consumer);
    await run('hmcts-shell-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'hmcts-shell-types.ts'], consumer);
  });

  await cp(join(root, 'tests/package/hmcts-main-wrapper-types.ts'), join(consumer, 'hmcts-main-wrapper-types.ts'));
  await check('package.hmcts-main-wrapper-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('hmcts-main-wrapper-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'hmcts-main-wrapper-types.ts'], consumer);
    await run('hmcts-main-wrapper-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'hmcts-main-wrapper-types.ts'], consumer);
  });

  await cp(join(root, 'tests/package/hmcts-primary-navigation-types.ts'), join(consumer, 'hmcts-primary-navigation-types.ts'));
  await check('package.hmcts-primary-navigation-types', async () => {
    const options = [compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022'];
    await run('hmcts-primary-navigation-types-node', [...options, '--module', 'Node16', '--moduleResolution', 'node16', 'hmcts-primary-navigation-types.ts'], consumer);
    await run('hmcts-primary-navigation-types-bundler', [...options, '--module', 'ESNext', '--moduleResolution', 'bundler', 'hmcts-primary-navigation-types.ts'], consumer);
  });
  await cp(join(root, 'tests/address/address.test.mjs'), join(consumer, 'address.test.mjs'));
  await cp(join(root, 'tests/address/normalization.test.mjs'), join(consumer, 'address-normalization.test.mjs'));
  await check('package.address-behavior', () => run('address-behavior', ['--test', 'address.test.mjs', 'address-normalization.test.mjs'], consumer));
  await cp(join(root, 'tests/case-list/case-list.test.mjs'), join(consumer, 'case-list.test.mjs'));
  await check('package.case-list-behavior', () => run('case-list-behavior', ['--test', 'case-list.test.mjs'], consumer));
  await cp(join(root, 'tests/browser/user-agent.test.mjs'), join(consumer, 'user-agent.test.mjs'));
  await check('package.user-agent-behavior', () => run('user-agent-behavior', ['--test', 'user-agent.test.mjs'], consumer));
  await cp(join(root, 'tests/organisation/invitation.test.mjs'), join(consumer, 'invitation.test.mjs'));
  await check('package.invitation-behavior', () => run('invitation-behavior', ['--test', 'invitation.test.mjs'], consumer));

  await cp(join(root, 'tests/cookie/cookie.test.mjs'), join(consumer, 'cookie.test.mjs'));
  await check('package.cookie-behavior', () => run('cookie-behavior', ['--test', 'cookie.test.mjs'], consumer));


  await check('package.terms-type', async () => {
    await run('terms-type-node', [compiler, '-p', 'tsconfig.terms-node.json'], consumer);
    await run('terms-type-bundler', [compiler, '-p', 'tsconfig.terms-bundler.json'], consumer);
  });
  await check('package.terms-graph', async () => {
    const result = buildSync({ entryPoints: ['terms-graph.ts'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const inputs = Object.keys(result.metafile.inputs).map(path => path.replaceAll('\\', '/'));
    assert.ok(!inputs.some(path => path.includes('@hmcts/rpx-xui-core-lib') || /(?:^|\/)node(?:\/|$)|^node:/.test(path)), 'A type-only consumer must not include Core runtime modules');
    await run('terms-runtime-empty', ['terms-runtime.mjs'], consumer);
  });

  await cp(join(root, 'tests/window/window.test.mjs'), join(consumer, 'window.test.mjs'));
  await check('package.window-behavior', () => run('window-behavior', ['--test', 'window.test.mjs'], consumer));


  await cp(join(root, 'tests/locations/location.test.mjs'), join(consumer, 'location.test.mjs'));
  await check('package.locations-behavior', () => run('locations-behavior', ['--test', 'location.test.mjs'], consumer));


  await cp(join(root, 'tests/ref-data/ref-data.test.mjs'), join(consumer, 'ref-data.test.mjs'));
  await check('package.ref-data-behavior', () => run('ref-data-behavior', ['--test', 'ref-data.test.mjs'], consumer));


  await cp(join(root, 'tests/task-lookups/stale.test.mjs'), join(consumer, 'task-lookups.test.mjs'));
  await check('package.task-lookups-behavior', () => run('task-lookups-behavior', ['--test', 'task-lookups.test.mjs'], consumer));

  /** @type {Array<[string, string, string[]]>} */
  const selectiveEntries = [
    ['user-details', 'user-details-graph.mjs', ['ui-user-details', 'i18n']],
    ['user-list', 'user-list-graph.mjs', ['ui-user-list', 'ui-hmcts-pagination', 'i18n']],
    ['pagination', 'pagination-graph.mjs', ['ui-pagination', 'i18n']],
    ['hmcts-pagination', 'hmcts-pagination-graph.mjs', ['ui-hmcts-pagination', 'i18n']],
    ['address', 'address-graph.mjs', ['ui-address', 'address-lookup', 'address-normalization']],
    ['address-lookup', 'address-lookup-graph.mjs', ['address-lookup', 'address-normalization']],
    ['case-list', 'case-list-graph.mjs', ['ui-case-list', 'ui-ccd-pagination', 'browser-user-agent', 'i18n']],
    ['ccd-pagination', 'ccd-pagination-graph.mjs', ['ui-ccd-pagination', 'i18n']],
    ['user-agent', 'user-agent-graph.mjs', ['browser-user-agent']],
    ['workbasket-filters', 'workbasket-filters-graph.mjs', ['case-workbasket-filters', 'case-logging', 'util-json', 'i18n']],
    ['invitation', 'invitation-graph.mjs', ['ui-invitation', 'ui-gov-input', 'ui-gov-checkbox', 'ui-form-group', 'ui-form-label', 'i18n']],
    ['page-wrapper', 'page-wrapper-graph.mjs', ['ui-page-wrapper', 'i18n']],
    ['hmcts-main-wrapper', 'hmcts-main-wrapper-graph.mjs', ['ui-hmcts-main-wrapper', 'ui-hmcts-error-summary', 'ui-banner', 'i18n']],
    ['hmcts-primary-navigation', 'hmcts-primary-navigation-graph.mjs', ['ui-hmcts-primary-navigation', 'i18n']],
    ['selected-case', 'selected-case-graph.mjs', ['case-selected-case', 'case-sharing-state', 'i18n']],
    ['share-case', 'share-case-graph.mjs', ['case-share-case', 'case-selected-case', 'case-sharing-state', 'case-sharing', 'ui-gov-input', 'ui-form-label', 'i18n']],
    ['find-task-name', 'find-task-name-graph.mjs', ['ui-find-task-name', 'ui-task-data', 'browser-session-storage', 'i18n']],
    ['search-work-type', 'search-work-type-graph.mjs', ['ui-search-work-type', 'ui-task-data', 'browser-session-storage', 'i18n']],
    ['find-work-type', 'find-work-type-graph.mjs', ['ui-find-work-type', 'ui-search-work-type', 'ui-task-data', 'browser-session-storage', 'i18n']],
    ['find-person', 'find-person-graph.mjs', ['ui-find-person', 'browser-session-storage', 'i18n']],
    ['cookie', 'cookie-graph.mjs', ['ui-cookie']],
    ['window', 'window-graph.mjs', ['browser-window']],
    ['json', 'json-graph.mjs', ['util-json', 'case-logging']],
    ['search-location', 'search-location-graph.mjs', ['ui-search-location', 'reference-locations', 'reference-ref-data', 'browser-session-storage', 'i18n']],
    ['search-judicials', 'search-judicials-graph.mjs', ['ui-search-judicials', 'ui-find-person', 'browser-session-storage', 'i18n']],
    ['search-venue', 'search-venue-graph.mjs', ['ui-search-venue', 'reference-locations', 'i18n']],
    ['hmcts-error-summary', 'hmcts-error-summary-graph.mjs', ['ui-hmcts-error-summary', 'i18n']],
    ['hmcts-sub-navigation', 'hmcts-sub-navigation-graph.mjs', ['ui-hmcts-sub-navigation', 'i18n']],
    ['gov-input', 'gov-input-graph.mjs', ['ui-gov-input', 'ui-form-label', 'i18n']],
    ['checkbox-list', 'checkbox-list-graph.mjs', ['ui-checkbox-list', 'i18n']],
    ['gov-date', 'gov-date-graph.mjs', ['ui-gov-date', 'ui-gov-input', 'ui-form-group', 'ui-form-label', 'i18n']],
    ['gov-select', 'gov-select-graph.mjs', ['ui-gov-select', 'ui-gov-input', 'ui-form-label', 'i18n']],
    ['locations', 'location-graph.mjs', ['reference-locations']],
    ['ref-data', 'ref-data-graph.mjs', ['reference-ref-data']],
    ['service-messages', 'service-messages-graph.mjs', ['ui-service-messages', 'ui-feature-toggle', 'ui-safe-html', 'i18n']],
    ['safe-html', 'safe-html-graph.mjs', ['ui-safe-html']],
    ['cookie-banner', 'cookie-banner-graph.mjs', ['ui-cookie-banner', 'ui-cookie', 'i18n']],
    ['feature-toggle', 'feature-toggle-graph.mjs', ['ui-feature-toggle']],
    ['feature-toggle-guard', 'feature-toggle-guard-graph.mjs', ['ui-feature-toggle-guard', 'ui-feature-toggle']],
    ['feature-directive', 'feature-directive-graph.mjs', ['ui-feature-toggle-directive', 'ui-feature-toggle']],
    ['role-state', 'role-state-graph.mjs', ['ui-role-state']],
    ['role-guard', 'role-guard-graph.mjs', ['ui-role-guard', 'ui-role-state']],
  ];
  for (const [id, file, entries] of selectiveEntries) {
    await check('package.' + id + '-graph', async () => {
      const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
      const verify = result => {
        const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
        const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
        assert.equal(core.length, entries.length, 'Unexpected Core entries in graph');
        for (const entry of entries) assert.ok(core.some(input => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-' + entry + '.mjs')));
        assert.ok(!used.some(input => /(?:^|\/)node(?:\/|$)|^node:/.test(input)));
        if (['selected-case', 'share-case', 'user-details', 'user-list', 'invitation', 'workbasket-filters'].includes(id)) {
          assert.ok(!used.some(input => /@hmcts\/(media-viewer|ccpay-web-component)|ngx-editor|hmcts-rpx-xui-core-lib-case-editor-source/.test(input)), 'Selective entries must not pull the editor, Media Viewer, payment or rich-text editor');
        }
        if (id === 'hmcts-error-summary' || id === 'hmcts-sub-navigation' || id === 'hmcts-primary-navigation' || id === 'hmcts-main-wrapper') {
          assert.ok(used.some(input => input.includes('@angular/router')), 'HMCTS navigation controls must retain their RouterLink contract');
          assert.ok(!used.some(input => /@hmcts\/(?:media-viewer|ccpay-web-component)|hmcts-rpx-xui-core-lib-(?:case-editor-source|case-notifier)/.test(input)), 'HMCTS shell entries must not pull editor, Media Viewer or payment code');
        }
        if (id === 'user-details' || id === 'invitation') assert.ok(!used.some(input => input.includes('/ngx-pagination/')));
        if (id === 'pagination') assert.ok(!used.some(input => /(?:\/ngx-pagination\/|@angular\/router|hmcts-rpx-xui-core-lib-ui-hmcts-pagination)/.test(input)), 'Generic pagination must not pull the numbered paginator or routing');
        if (id === 'hmcts-pagination') assert.ok(!used.some(input => /(?:hmcts-rpx-xui-core-lib-ui-user-list|hmcts-rpx-xui-core-lib-ui-pagination|@angular\/router|@hmcts\/(?:media-viewer|ccpay-web-component))/.test(input)), 'HMCTS pagination must not pull user-list, generic pagination, routing or heavy peers');
        if (id === 'invitation') assert.ok(!used.some(input => input.includes('@angular/router')));
        if (id === 'gov-input') assert.ok(!used.some(input => input.includes('@angular/router')));
        if (id === 'address') assert.ok(!used.some(input => /(?:hmcts-rpx-xui-core-lib-(?:case-editor-source|ui-search-location|ui-find-person)|@angular\/router|@hmcts\/(?:media-viewer|ccpay-web-component)|(?:^|\/)node(?:\/|$)|^node:)/.test(input)), 'Address UI must not pull the editor, routing, heavy peers or Node code');
        if (id === 'address-lookup') assert.ok(!used.some(input => /hmcts-rpx-xui-core-lib-(?:ui-address|i18n|ui-gov-input)|rpx-xui-translation|@angular\/(?:forms|router)|(?:^|\/)node(?:\/|$)|^node:/.test(input)), 'Address lookup must not pull Core UI, Translation, forms, routing or Node code');
        if (id === 'feature-toggle') assert.ok(!used.some(input => input.includes('@angular/router')), 'Feature service must not pull Angular Router');
        if (id === 'json') assert.ok(!used.some(input => /hmcts-rpx-xui-core-lib-(?:case-notifier|case-editor-source|node)|@hmcts\/(?:media-viewer|ccpay-web-component)/.test(input)), 'The JSON utility must not pull the case editor, notifier, Node or heavy peers');
        if (id === 'feature-toggle-guard') assert.ok(used.some(input => input.includes('@angular/router')), 'Feature guard must carry its Angular Router dependency');
        if (id === 'role-guard') {
          assert.ok(used.some(input => input.includes('@angular/router')), 'Role guard must carry its Angular Router dependency');
          assert.ok(!used.some(input => /@hmcts\/(?:media-viewer|ccpay-web-component)|hmcts-rpx-xui-core-lib-(?:case-editor-source|node)/.test(input)), 'Role guard must not pull case editing, Media Viewer, payment or Node code');
        }
      };
      const source = await readFile(join(consumer, file), 'utf8');
      verify(graph(source));
      const extra = id === 'window' ? "\nimport { CookieService } from '@hmcts/rpx-xui-core-lib/ui/cookie'; console.log(CookieService);" : "\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);";
      assert.throws(() => verify(graph(source + extra)), /Unexpected Core entries/);
    });
  }
  await check('package.filter-field-types', () => run('filter-field-types', [
    compiler, '--strict', '--allowJs', '--checkJs', '--noEmit', '--target', 'ES2022', '--module', 'ES2022',
    '--moduleResolution', 'bundler', 'filter-field-types.ts', 'search-service-graph.mjs',
  ], consumer));

  // Measure the full Angular 22 bundle and keep a separate cap for emitted Core code.
  const filterGraphEntries = [
    { name: 'filter-state', direct: [], closure: ['ui-filter-state'], limits: [460_000, 155_000], coreLimit: 2_500 },
    { name: 'capitalize', direct: [], closure: ['ui-capitalize'], limits: [460_000, 155_000], coreLimit: 1_200 },
    { name: 'search-service', direct: [], closure: ['ui-search-service'], limits: [1_100_000, 300_000], coreLimit: 8_500 },
    { name: 'find-service', direct: ['i18n', 'ui/search-service'],
      closure: ['ui-find-service', 'ui-search-service', 'i18n'], limits: [1_300_000, 360_000], coreLimit: 29_000 },
    { name: 'find-location', direct: ['ui/search-location'], closure: [
      'ui-find-location', 'ui-search-location', 'reference-locations', 'reference-ref-data', 'browser-session-storage', 'i18n',
    ], limits: [1_300_000, 360_000], coreLimit: 36_000 },
    { name: 'generic-filter', direct: [
      'i18n', 'ui/capitalize', 'ui/filter-state', 'ui/find-location', 'ui/find-person', 'ui/find-service', 'ui/find-task-name', 'ui/find-work-type',
    ], closure: [
      'ui-generic-filter', 'ui-capitalize', 'ui-filter-state', 'ui-find-location', 'ui-search-location',
      'ui-find-person', 'ui-find-service', 'ui-search-service', 'ui-find-task-name', 'ui-find-work-type',
      'ui-search-work-type', 'ui-task-data', 'reference-locations', 'reference-ref-data', 'browser-session-storage', 'i18n',
    ], limits: [1_400_000, 375_000], coreLimit: 148_000 },
  ];
  const filterGraphs = [];
  const installedExports = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8')).exports;
  const filterForbidden = /(?:^|\/)(?:node|server)(?:\/|$)|^node:|rpx-xui-common-lib|case-editor|ngx-editor|prosemirror|@hmcts\/(?:media-viewer|ccpay-web-component)/;
  for (const { name, direct, closure, limits, coreLimit } of filterGraphEntries) {
    await check('package.' + name + '-graph', async () => {
      const packedEntry = './fesm2022/hmcts-rpx-xui-core-lib-ui-' + name + '.mjs';
      assert.equal(installedExports['./ui/' + name].default, packedEntry);
      const fesm = await readFile(join(installed, packedEntry), 'utf8');
      const imports = [...fesm.matchAll(/^import (?:.*? from )?['"]([^'"]+)['"]/gm)].map(match => match[1]);
      assert.ok(imports.length, 'The installed FESM imports must be inspected');
      for (const specifier of imports) assert.doesNotMatch(specifier, filterForbidden, 'Forbidden packed FESM import');
      const corePrefix = '@hmcts/rpx-xui-core-lib/';
      const coreImports = [...new Set(imports.filter(specifier => specifier.startsWith(corePrefix)).map(specifier => specifier.slice(corePrefix.length)))].sort((a, b) => a.localeCompare(b, 'en'));
      assert.deepEqual(coreImports, direct, 'Unexpected direct Core imports in installed FESM');

      const bundle = contents => buildSync({
        stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true,
        minify: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent',
      });
      const normalize = path => path.replaceAll('\\', '/');
      const coreIds = paths => paths.map(normalize).filter(path => path.includes('/@hmcts/rpx-xui-core-lib/'))
        .map(path => path.match(/\/fesm2022\/hmcts-rpx-xui-core-lib-(.+)\.mjs$/)?.[1] ?? path).sort((a, b) => a.localeCompare(b, 'en'));
      const verify = result => {
        const inputs = Object.keys(result.metafile.inputs);
        const emittedInputs = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs)
          .filter(([, info]) => info.bytesInOutput > 0));
        const emitted = emittedInputs.map(([path]) => path);
        for (const path of inputs.map(normalize)) assert.doesNotMatch(path, filterForbidden, 'Forbidden browser input');
        const expected = [...closure].sort((a, b) => a.localeCompare(b, 'en'));
        assert.deepEqual(coreIds(inputs), expected, 'Unexpected Core source inputs in filter graph');
        assert.deepEqual(coreIds(emitted), expected, 'Unexpected emitted Core entries in filter graph');
        return emittedInputs.filter(([path]) => normalize(path).includes('/@hmcts/rpx-xui-core-lib/'))
          .reduce((total, [, input]) => total + input.bytesInOutput, 0);
      };
      const source = await readFile(join(consumer, name + '-graph.mjs'), 'utf8');
      const result = bundle(source);
      const coreBundleBytes = verify(result);
      const fault = "\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);";
      assert.throws(() => verify(bundle(source + fault)), /Unexpected Core source inputs/);
      const bytes = result.outputFiles[0].contents;
      const bundleBytes = bytes.length;
      const gzipBytes = gzipSync(bytes).length;
      assert.ok(bundleBytes <= limits[0] && gzipBytes <= limits[1], `Unexpected ${name} bundle size: ${bundleBytes} bytes, ${gzipBytes} gzip`);
      assert.ok(coreBundleBytes <= coreLimit, `Unexpected ${name} Core output size: ${coreBundleBytes} bytes`);
      filterGraphs.push({ name, coreImports, closure, bundleBytes, gzipBytes, coreBundleBytes, fesmBytes: Buffer.byteLength(fesm), fesmGzipBytes: gzipSync(fesm).length });
    });
  }
  await writeFile(join(evidence, 'filter-graphs.json'), JSON.stringify(filterGraphs, null, 2) + '\n');

  await cp(join(root, 'tests/service-messages/service-messages.test.mjs'), join(consumer, 'service-messages.test.mjs'));
  await check('package.service-messages-behavior', () => run('service-messages-behavior', ['--test', 'service-messages.test.mjs'], consumer));
  await cp(join(root, 'tests/cookie-banner/cookie-banner.test.mjs'), join(consumer, 'cookie-banner.test.mjs'));
  await check('package.cookie-banner-behavior', () => run('cookie-banner-behavior', ['--test', 'cookie-banner.test.mjs'], consumer));
  await cp(join(root, 'tests/feature-toggle/feature-toggle.test.mjs'), join(consumer, 'feature-toggle.test.mjs'));
  await check('package.feature-toggle-behavior', () => run('feature-toggle-behavior', ['--test', 'feature-toggle.test.mjs'], consumer));
  await cp(join(root, 'tests/feature-toggle/feature-toggle-guard.test.mjs'), join(consumer, 'feature-toggle-guard.test.mjs'));
  await check('package.feature-toggle-guard-behavior', () => run('feature-toggle-guard-behavior', ['--test', 'feature-toggle-guard.test.mjs'], consumer));

  await cp(join(root, 'tests/roles/role-guard.test.mjs'), join(consumer, 'role-guard.test.mjs'));
  await check('package.role-guard-behavior', () => run('role-guard-behavior', ['--test', 'role-guard.test.mjs'], consumer));
  await cp(join(root, 'tests/roles/roles.test.mjs'), join(consumer, 'roles.test.mjs'));
  await check('package.role-state-behavior', () => run('role-state-behavior', ['--test', 'roles.test.mjs'], consumer));

  await check('package.gov-input-behavior', () => run('gov-input-behavior', ['--test', 'gov-input-behavior.test.mjs'], consumer));
  await cp(join(root, 'tests/gov-date/lifecycle.test.mjs'), join(consumer, 'gov-date-lifecycle.test.mjs'));
  await check('package.gov-date-behavior', () => run('gov-date-behavior', ['--test', 'gov-date-lifecycle.test.mjs'], consumer));

  await check('package.terms-display-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.deepEqual(core.map(input => input.split('/').at(-1)).sort((a, b) => a.localeCompare(b)), ['hmcts-rpx-xui-core-lib-i18n.mjs', 'hmcts-rpx-xui-core-lib-terms-display.mjs', 'hmcts-rpx-xui-core-lib-ui-safe-html.mjs']);
      assert.ok(!used.some(input => /(?:^|\/)node(?:\/|$)|^node:|@angular\/router/.test(input)));
    };
    const source = await readFile(join(consumer, 'terms-display-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(source + "\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);")));
  });

  await check('package.terms-confirmation-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.deepEqual(core.map(input => input.split('/').at(-1)).sort((a, b) => a.localeCompare(b)), ['hmcts-rpx-xui-core-lib-i18n.mjs', 'hmcts-rpx-xui-core-lib-terms-confirmation.mjs']);
      assert.ok(!used.some(input => /(?:^|\/)node(?:\/|$)|^node:/.test(input)));
    };
    const source = await readFile(join(consumer, 'terms-confirmation-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(source + "\nimport { TermsAndConditionsComponent } from '@hmcts/rpx-xui-core-lib/terms/display'; console.log(TermsAndConditionsComponent);")));
  });

  await check('package.editor-date-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.equal(core.length, 2, 'Date graph must contain date and translation entries only');
      for (const entry of ['case-editor-date', 'i18n']) assert.ok(core.some(input => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-' + entry + '.mjs')));
      assert.ok(!used.some(input => /(?:^|\/)node(?:\/|$)|^node:/.test(input)));
    };
    const source = await readFile(join(consumer, 'editor-date-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(source + "\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);")), /date and translation entries only/);
  });

  await check('package.session-error-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
      assert.equal(core.length, 1, 'Session error graph must contain only its own Core entry');
      assert.ok(core[0].endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-session-error.mjs'));
      assert.ok(!used.some(input => /(?:^|\/)node(?:\/|$)|^node:|@angular\/router/.test(input)));
    };
    const source = await readFile(join(consumer, 'session-error-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(source + "\nimport { windowToken } from '@hmcts/rpx-xui-core-lib/browser/window'; console.log(windowToken);")), /only its own Core entry/);
  });

  await check('package.case-logging-identity', async () => {
    const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    const entries = ['case/logging', 'case/session-guard'];
    const declarations = await Promise.all(entries.map(entry => stat(join(installed, entryDeclaration(installedManifest, `./${entry}`)))));
    for (const [index, entry] of entries.entries()) {
      assert.ok(installedManifest.exports[`./${entry}`], `Packed package must export ./${entry}`);
      assert.ok(declarations[index].isFile(), `Packed ./${entry} declarations must exist`);
    }
    await run('case-logging-identity', ['case-logging-identity.mjs'], consumer);
  });

  await check('package.session-guard-types', () => run('session-guard-types', [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--module', 'Node16', '--moduleResolution', 'node16', '--noEmit', 'session-guard-types.ts'], consumer));

  await check('package.session-guard-graph', async () => {
    const graph = contents => buildSync({ stdin: { contents, resolveDir: consumer }, absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const verify = result => {
      const used = Object.values(result.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      const core = used.filter(input => input.includes('/@hmcts/rpx-xui-core-lib/'));
      const expectedEntries = ['case-session-guard', 'case-logging', 'browser-session-storage'];
      const coreEntries = core.map(input => /fesm2022\/hmcts-rpx-xui-core-lib-([^/]+)\.mjs$/.exec(input)?.[1]).filter(Boolean);
      assert.equal(coreEntries.length, expectedEntries.length, 'Session guard graph must contain exactly three Core entries');
      assert.equal(new Set(coreEntries).size, expectedEntries.length, 'Session guard graph must not contain duplicate Core entries');
      for (const entry of expectedEntries) {
        assert.ok(coreEntries.includes(entry), `Session guard graph must use ${entry}`);
        assert.ok(core.some(input => input.endsWith(`/fesm2022/hmcts-rpx-xui-core-lib-${entry}.mjs`)), `Session guard graph must include ${entry}`);
      }
      assert.ok(!used.some(input => /hmcts-rpx-xui-core-lib-(?:case-editor-source|case-notifier|node)|@hmcts\/(?:media-viewer|ccpay-web-component)|(?:^|\/)node(?:\/|$)|^node:/.test(input)), 'Session guard must exclude the editor, notifier, Node, Media Viewer and payment entries');
    };
    const source = await readFile(join(consumer, 'session-guard-graph.mjs'), 'utf8');
    verify(graph(source));
    assert.throws(() => verify(graph(source + "\nimport { SessionErrorPageComponent } from '@hmcts/rpx-xui-core-lib/case/session-error'; console.log(SessionErrorPageComponent);")), /exactly three Core entries/);
    const identitySource = await readFile(join(consumer, 'case-logging-graph.mjs'), 'utf8');
    const identityGraph = graph(identitySource);
    const identityInputs = Object.values(identityGraph.metafile.outputs).flatMap(output => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
    assert.ok(identityInputs.some(input => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-logging.mjs')));
  });

  await check('package.sharing-graph', async () => {
    const result = buildSync({ entryPoints: ['sharing-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
    assert.ok(used.some((input) => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-case-sharing.mjs')));
    assert.ok(!used.some((input) => /hmcts-rpx-xui-core-lib-(?:i18n|case-models|case-reference|ui-|forms-)|(?:^|\/)dexie(?:\/|$)|(?:^|\/)luxon(?:\/|$)|(?:^|\/)@angular(?:\/|$)/.test(input)), 'Case sharing must not pull unrelated capabilities');
    await writeFile(join(evidence, 'sharing-metafile.json'), JSON.stringify(result.metafile, null, 2));
  });
  await check('package.due-date-graph', async () => {
    const result = buildSync({ entryPoints: ['due-date-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
    assert.ok(used.some((input) => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-ui-due-date.mjs')), 'Due-date entry must contribute bytes');
    assert.ok(!used.some((input) => /hmcts-rpx-xui-core-lib-(?:ui-contact-details|ui-loading-spinner|ui-accessibility|case-|forms-)|(?:^|\/)node(?:\/|$)|^node:/.test(input)), 'Due-date graph must not pull unrelated capabilities');
    await writeFile(join(evidence, 'due-date-metafile.json'), JSON.stringify(result.metafile, null, 2));
  });
  await check('package.accessibility-graph', async () => {
    const result = buildSync({ entryPoints: ['accessibility-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
    assert.ok(used.some((input) => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-ui-accessibility.mjs')), 'Accessibility entry must contribute bytes');
    assert.ok(!used.some((input) => /hmcts-rpx-xui-core-lib-(?:ui-contact-details|ui-loading-spinner|ui-due-date|case-|forms-)|(?:^|\/)node(?:\/|$)|^node:/.test(input)), 'Accessibility graph must not pull unrelated capabilities');
    await writeFile(join(evidence, 'accessibility-metafile.json'), JSON.stringify(result.metafile, null, 2));
  });
  await check('package.session-dialog-graph', async () => {
    const result = buildSync({ entryPoints: ['session-dialog-graph.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
    const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
    assert.ok(used.some(input => input.endsWith('/fesm2022/hmcts-rpx-xui-core-lib-ui-session-dialog.mjs')));
    assert.ok(!used.some(input => /hmcts-rpx-xui-core-lib-(?:ui-contact-details|ui-loading-spinner|ui-accessibility|ui-due-date|case-|forms-)|(?:^|\/)node(?:\/|$)|^node:/.test(input)));
    await writeFile(join(evidence, 'session-dialog-metafile.json'), JSON.stringify(result.metafile, null, 2));
  });
  await check('package.primitives-entry-graphs', async () => {
    for (const entry of ['banner', 'form-label']) {
      const result = buildSync({ entryPoints: [`${entry}-graph.mjs`], absWorkingDir: consumer, bundle: true, platform: 'browser', format: 'esm', metafile: true, write: false, logLevel: 'silent' });
      const used = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([input]) => input.replaceAll('\\', '/')));
      assert.ok(used.some(input => input.endsWith(`/fesm2022/hmcts-rpx-xui-core-lib-ui-${entry}.mjs`)));
      const other = entry === 'banner' ? 'form-label' : 'banner';
      assert.ok(!used.some(input => input.endsWith(`/fesm2022/hmcts-rpx-xui-core-lib-ui-${other}.mjs`)));
      assert.ok(!used.some(input => /hmcts-rpx-xui-core-lib-(?:ui-contact-details|ui-loading-spinner|ui-accessibility|ui-due-date|ui-session-dialog|case-|forms-)|(?:^|\/)node(?:\/|$)|^node:/.test(input)));
      assert.ok(!used.some(input => /(?:^|\/)govuk-frontend(?:\/|$)/.test(input)), 'Compiled styles must not require GOV.UK frontend at runtime');
      await writeFile(join(evidence, `${entry}-metafile.json`), JSON.stringify(result.metafile, null, 2));
    }
  });
  await check('package.search-results-installed', async () => {
    await verifyInstalledSearchResults({ root, consumer, candidate, evidence, env });
  });
  await check('package.case-intake-installed', () => verifyInstalledCaseIntake({ root, consumer, candidate, evidence, env }));
  await check('package.query-qualification-installed', () => verifyInstalledQualification({ root, candidate, evidence, env, availableLocalPort }));
  await check('package.root-runtime-empty', () => run('root-runtime-empty', ['runtime-root.mjs'], consumer));
  await check('package.validation-graph', async () => {
    await writeFile(join(evidence, 'validation-metafile.json'), JSON.stringify(graph(), null, 2));
  });

  const canonicalManifest = await readFile(join(consumer, 'package.json'));
  async function faultCandidate(name, relative, mutate, probe) {
    const faulty = join(scratch, name);
    await cp(staged, faulty, { recursive: true });
    const file = join(faulty, relative);
    await writeFile(file, mutate(await readFile(file, 'utf8')));
    const archive = join(consumer, `${name}.tgz`);
    await run(`pack-${name}`, [yarn, 'pack', '--out', archive], faulty);
    await cp(archive, join(evidence, `${name}.tgz`));
    manifest.dependencies['@hmcts/rpx-xui-core-lib'] = `file:./${name}.tgz`;
    await writeFile(join(consumer, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    try {
      await run(`${name}-lock`, [yarn, 'install', '--mode=update-lockfile'], consumer);
      await run(`${name}-install`, [yarn, 'install', '--immutable'], consumer);
      await probe();
    } finally {
      await writeFile(join(consumer, 'package.json'), canonicalManifest);
      await writeFile(join(consumer, 'yarn.lock'), locked);
      await run(`${name}-restore`, [yarn, 'install', '--immutable'], consumer, 0, 10 * 60_000);
    }
  }
  await check('package.root-export-fault', () => faultCandidate('root-export-fault', 'fesm2022/hmcts-rpx-xui-core-lib.mjs', (text) => `${text}\nexport const unexpected = true;\n`, async () => {
    const diagnostic = await run('root-export-red', ['runtime-root.mjs'], consumer, 1);
    assert.match(diagnostic, /AssertionError/);
  }));
  await check('package.validation-i18n-fault', () => faultCandidate('validation-i18n-fault', 'fesm2022/hmcts-rpx-xui-core-lib-forms-validation.mjs', (text) => `import { RpxTranslationService } from './hmcts-rpx-xui-core-lib-i18n.mjs';\n${text.replace('return function validate(formGroup) {', 'return function validate(formGroup) { new RpxTranslationService();')}`, async () => {
    assert.throws(graph, /Validation graph must exclude/);
    await writeFile(join(evidence, 'validation-i18n-red.log'), 'Validation graph rejected real i18n runtime call\n');
  }));
  await check('package.restored-runtime-graph', async () => {
    await run('restored-root-runtime', ['runtime-root.mjs'], consumer);
    graph();
  });

  await check('package.translation-counterpart-types', () => run('translation-counterpart-types', [compiler, '--strict', '--skipLibCheck', 'false', '--esModuleInterop', '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'bundler', '--noEmit', 'i18n-counterpart-types.ts'], consumer));
  await check('package.translation-counterpart-identity', () => run('translation-counterpart-identity', ['i18n-runtime.mjs'], consumer));
  await check('package.angular-22-translation-counterpart-identity', async () => {
    const digest = bytes => createHash('sha256').update(bytes).digest('hex');
    const candidateSha256 = digest(await readFile(candidate));
    const counterpartSha256 = digest(await readFile(translationCounterpart.tarball));
    assert.equal(digest(await readFile(join(consumer, 'candidate.tgz'))), candidateSha256);
    assert.equal(digest(await readFile(join(consumer, 'translation-counterpart.tgz'))), counterpartSha256);
    const manifestPath = join(consumer, 'package.json');
    const consumerManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    assert.equal(consumerManifest.dependencies['@hmcts/rpx-xui-core-lib'], 'file:./candidate.tgz');
    assert.equal(consumerManifest.dependencies['rpx-xui-translation'], 'file:./translation-counterpart.tgz');
    const angularCore = JSON.parse(await readFile(join(consumer, 'node_modules/@angular/core/package.json'), 'utf8'));
    assert.equal(angularCore.version, '22.3.0');
    assert.equal(await readFile(join(consumer, 'yarn.lock'), 'utf8'), locked);
    await writeFile(join(evidence, 'angular-22-counterpart-identity.json'), JSON.stringify({
      angular: angularCore.version, candidateSha256, counterpartSha256,
      manifestSha256: digest(await readFile(manifestPath)), lockSha256: digest(locked),
      immutableInstall: true, typeClosure: true, identity: true
    }, null, 2) + '\n');
  });
  await check('package.translation-counterpart-identity-fault', async () => {
    const entry = join(consumer, 'node_modules/rpx-xui-translation/index.mjs');
    const original = await readFile(entry);
    try {
      await writeFile(entry, Buffer.concat([original, Buffer.from('\nexport class RpxTranslationService {}\n')]));
      const diagnostic = await run('translation-counterpart-identity-fault', ['i18n-runtime.mjs'], consumer, 1);
      assert.match(diagnostic, /RpxTranslationService must retain canonical identity/);
    } finally { await writeFile(entry, original); }
    await run('translation-counterpart-identity-restored', ['i18n-runtime.mjs'], consumer);
  });
  await check('package.installed-node-runtime', () => run('installed-node-runtime', ['node-runtime.cjs'], consumer));
  await check('package.installed-node-http', () => run('installed-node-http', ['node-http.cjs'], consumer));
  await check('package.node-loading-fault', async () => {
    const entry = join(installed, 'node/index.js');
    const original = await readFile(entry, 'utf8');
    const fault = join(installed, 'node/legacy/auth/loading-fault.cjs');
    await mkdir(dirname(fault), { recursive: true });
    await writeFile(fault, 'module.exports = {};\n', { flag: 'wx' });
    try {
      await writeFile(entry, `require('./legacy/auth/loading-fault.cjs');\n${original}`);
      const diagnostic = await run('node-loading-fault', ['node-runtime.cjs'], consumer, 1);
      assert.match(diagnostic, /Lightweight Node entry must not load authentication or session dependencies/);
    } finally {
      await writeFile(entry, original);
      await rm(fault, { force: true });
    }
  });
  await check('package.browser-denied', async () => {
    const diagnostic = await run('browser-condition-denied', ['--conditions=browser', 'node-runtime.cjs'], consumer, 1);
    assert.match(diagnostic, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    const httpDiagnostic = await run('browser-condition-http-denied', ['--conditions=browser', 'node-http-browser.mjs'], consumer, 1);
    assert.match(httpDiagnostic, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    try {
      buildSync({ entryPoints: ['node-http-browser.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', write: false, logLevel: 'silent' });
      assert.fail('Browser bundling must reject the Node HTTP entry');
    } catch (error) {
      await writeFile(join(evidence, 'browser-http-bundle-denied.log'), error.message);
      assert.match(error.message, /Could not resolve "@hmcts\/rpx-xui-core-lib\/node\/http"/);
      assert.match(error.errors[0].notes.map((note) => note.text).join('\n'), /blocked|disabled/);
    }
    try {
      buildSync({ entryPoints: ['node-browser.mjs'], absWorkingDir: consumer, bundle: true, platform: 'browser', write: false, logLevel: 'silent' });
      assert.fail('Browser bundling must reject the Node entry');
    } catch (error) {
      await writeFile(join(evidence, 'browser-bundle-denied.log'), error.message);
      assert.match(error.message, /Could not resolve "@hmcts\/rpx-xui-core-lib\/node"/);
      assert.match(error.errors[0].notes.map((note) => note.text).join('\n'), /blocked|disabled/);
    }
  });

  await check('package.missing-declaration-fault', async () => {
    const faulty = join(scratch, 'missing-declaration-package');
    await cp(staged, faulty, { recursive: true });
    await rm(join(faulty, declaration));
    const faultyCandidate = join(consumer, 'missing-declaration.tgz');
    await run('pack-missing-declaration', [yarn, 'pack', '--out', faultyCandidate], faulty);
    await cp(faultyCandidate, join(evidence, 'missing-declaration.tgz'));
    report.package.missingDeclarationSha256 = createHash('sha256').update(await readFile(faultyCandidate)).digest('hex');
    manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./missing-declaration.tgz';
    await writeFile(join(consumer, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    try {
      await run('fault-candidate-lock', [yarn, 'install', '--mode=update-lockfile'], consumer);
      await run('fault-install-immutable', [yarn, 'install', '--immutable'], consumer);
      await assert.rejects(stat(join(installed, declaration)), { code: 'ENOENT' });
      const diagnostic = await run('missing-declaration-fault', [compiler, '-p', 'tsconfig.node.json'], consumer, 2);
      assert.match(diagnostic, /TS7016: Could not find a declaration file for module '@hmcts\/rpx-xui-core-lib\/forms\/validation'/);
    } finally {
      await writeFile(join(consumer, 'package.json'), canonicalManifest);
      await writeFile(join(consumer, 'yarn.lock'), locked);
      await run('restore-install-immutable', [yarn, 'install', '--immutable'], consumer);
    }
  });
  await check('package.restored-node', () => run('restored-node', [compiler, '-p', 'tsconfig.node.json'], consumer));
  await check('package.missing-marker-fault', async () => {
    const faulty = join(scratch, 'missing-marker-package');
    await cp(staged, faulty, { recursive: true });
    await rm(join(faulty, 'node/package.json'));
    const faultyCandidate = join(consumer, 'missing-marker.tgz');
    await run('pack-missing-marker', [yarn, 'pack', '--out', faultyCandidate], faulty);
    await cp(faultyCandidate, join(evidence, 'missing-marker.tgz'));
    report.package.missingMarkerSha256 = createHash('sha256').update(await readFile(faultyCandidate)).digest('hex');
    manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./missing-marker.tgz';
    await writeFile(join(consumer, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    try {
      await run('marker-fault-lock', [yarn, 'install', '--mode=update-lockfile'], consumer);
      await run('marker-fault-install-immutable', [yarn, 'install', '--immutable'], consumer);
      await assert.rejects(stat(join(installed, 'node/package.json')), { code: 'ENOENT' });
      const diagnostic = await run('missing-marker-fault', ['node-runtime.cjs'], consumer, 1);
      assert.match(diagnostic, /exports is not defined in ES module scope/);
    } finally {
      await writeFile(join(consumer, 'package.json'), canonicalManifest);
      await writeFile(join(consumer, 'yarn.lock'), locked);
      await run('marker-restore-install-immutable', [yarn, 'install', '--immutable'], consumer);
    }
  });
  await check('package.restored-node-runtime', () => run('restored-node-runtime', ['node-runtime.cjs'], consumer));
} catch (error) {
  report.tests.push({ id: current, status: 'failed', details: error.message });
  console.error(error);
  process.exitCode = 1;
} finally {
  await writeFile(join(output, 'package.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (scratch) await rm(scratch, { recursive: true, force: true });
}
