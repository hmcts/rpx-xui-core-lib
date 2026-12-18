import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { sourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = join(root, 'tests/translation-side-by-side');
const output = join(root, 'test-results/translation-side-by-side', `${new Date().toISOString().replaceAll(':', '-')}-${process.pid}`);
const yarn = join(root, '.yarn/releases/yarn-4.19.0.cjs');
const safePath = '/usr/bin:/bin:/usr/sbin:/sbin';
const safeCommandEnv = { PATH: safePath };
const packageEvidence = join(root, 'test-results/package-evidence');
const provenance = JSON.parse(await readFile(join(fixture, 'legacy-package.json'), 'utf8'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const logDir = join(output, 'logs');
let scratch;

await mkdir(logDir, { recursive: true });
const run = async (name, executable, args, cwd, env = process.env, timeout = 10 * 60_000) => {
  const result = spawnSync(executable, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 20 * 1024 * 1024 });
  const content = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}${result.signal ? `\nchild signal: ${result.signal}` : ''}`;
  await writeFile(join(logDir, `${name}.log`), content);
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${name} failed with ${result.status ?? result.signal}:\n${content}`);
  return content;
};

async function linkMissingModules(source, destination) {
  for (const entry of await readdir(source)) {
    if (entry.startsWith('@')) {
      const scope = join(destination, entry);
      await mkdir(scope, { recursive: true });
      await linkMissingModules(join(source, entry), scope);
      continue;
    }
    try {
      await symlink(join(source, entry), join(destination, entry));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

async function sourceMapSources(directory) {
  const sources = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) sources.push(...await sourceMapSources(path));
    else if (entry.name.endsWith('.map')) {
      const map = JSON.parse(await readFile(path, 'utf8'));
      sources.push(...(map.sources ?? []));
    }
  }
  return sources;
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, () => resolve(undefined));
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return address.port;
}

let initialSource;
try {
  const requiredNodeVersion = (await readFile(join(root, '.nvmrc'), 'utf8')).trim();
  assert.equal(process.versions.node, requiredNodeVersion, `Run with Node ${requiredNodeVersion} from .nvmrc`);
  initialSource = sourceSnapshot(root);

  const legacyArchive = await readFile(join(fixture, provenance.package.archive));
  assert.equal(digest(legacyArchive), provenance.package.sha256, 'Pinned legacy package archive changed');
  assert.equal(`sha512-${createHash('sha512').update(legacyArchive).digest('base64')}`, provenance.package.integrity);

  scratch = await realpath(await mkdtemp(join(tmpdir(), 'core-translation-side-by-side-')));
  const yarnCache = join(scratch, 'yarn-cache');
  const yarnGlobal = join(scratch, 'yarn-global');
  const env = {
    ...process.env,
    PATH: safePath,
    YARN_IGNORE_PATH: '1',
    YARN_ENABLE_TELEMETRY: '0',
    YARN_ENABLE_GLOBAL_CACHE: 'false',
    YARN_NODE_LINKER: 'node-modules',
    YARN_CACHE_FOLDER: yarnCache,
    YARN_GLOBAL_FOLDER: yarnGlobal,
    NG_BUILD_MAX_WORKERS: '1',
    NG_BUILD_PARALLEL_TS: 'false'
  };

  const packageReport = JSON.parse(await readFile(join(root, 'test-results/package.json'), 'utf8'));
  const sourceSha = execFileSync('/usr/bin/git', ['-c', `safe.directory=${root}`, 'rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', env: safeCommandEnv }).trim();
  assert.equal(packageReport.package.sourceSha, sourceSha, 'The packed Core candidate must come from this branch head');
  assert.ok(packageReport.tests.length > 0 && packageReport.tests.every(item => item.status === 'passed'),
    'A successful `yarn test:package` report is required before side-by-side browser validation');
  const coreBytes = await readFile(join(packageEvidence, 'candidate.tgz'));
  assert.equal(digest(coreBytes), packageReport.package.sha256, 'Packed Core bytes differ from their package report');
  const coreArchive = join(scratch, 'core-candidate.tgz');
  await writeFile(coreArchive, coreBytes);
  const coreManifest = JSON.parse(execFileSync('/usr/bin/tar', ['-xOzf', coreArchive, 'package/package.json'], { encoding: 'utf8', env: safeCommandEnv }));
  assert.equal(coreManifest.name, '@hmcts/rpx-xui-core-lib');
  const coreI18nEntry = coreManifest.exports?.['./i18n']?.default;
  assert.ok(coreI18nEntry, 'Packed Core must export its canonical i18n entry');
  const packedCoreI18nPath = coreI18nEntry.replace(/^\.\//, '');

  const consumer = join(scratch, 'consumer');
  await mkdir(consumer);
  await cp(join(root, 'tests/fixtures/package/.yarnrc.yml'), join(consumer, '.yarnrc.yml'));
  const manifest = JSON.parse(await readFile(join(root, 'tests/fixtures/package/package.json'), 'utf8'));
  manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./core-candidate.tgz';
  manifest.dependencies['rpx-xui-translation'] = 'file:./legacy-translation-1.2.19.tgz';
  await writeFile(join(consumer, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await cp(coreArchive, join(consumer, 'core-candidate.tgz'));
  await cp(join(fixture, provenance.package.archive), join(consumer, 'legacy-translation-1.2.19.tgz'));

  await run('consumer-lock', process.execPath, [yarn, 'install', '--mode=update-lockfile'], consumer, env);
  const consumerLock = await readFile(join(consumer, 'yarn.lock'), 'utf8');
  await writeFile(join(output, 'consumer.package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(join(output, 'consumer.yarn.lock'), consumerLock);
  await run('consumer-install-immutable', process.execPath, [yarn, 'install', '--immutable'], consumer, env);
  assert.equal(await readFile(join(consumer, 'yarn.lock'), 'utf8'), consumerLock, 'Immutable install changed the consumer lock');

  const installedCore = join(consumer, 'node_modules/@hmcts/rpx-xui-core-lib');
  const installedLegacy = join(consumer, 'node_modules/rpx-xui-translation');
  assert.equal(await realpath(installedCore), installedCore, 'Core must be a physically installed package');
  assert.equal(await realpath(installedLegacy), installedLegacy, 'Legacy must be a physically installed package');
  const installedCoreManifest = JSON.parse(await readFile(join(installedCore, 'package.json'), 'utf8'));
  const installedLegacyManifest = JSON.parse(await readFile(join(installedLegacy, 'package.json'), 'utf8'));
  assert.equal(installedCoreManifest.name, '@hmcts/rpx-xui-core-lib');
  assert.equal(installedLegacyManifest.name, 'rpx-xui-translation');
  assert.equal(installedLegacyManifest.version, provenance.package.version);
  const packedCoreI18nBytes = execFileSync('/usr/bin/tar', ['-xOzf', coreArchive, `package/${packedCoreI18nPath}`], { env: safeCommandEnv });
  assert.equal(digest(await readFile(join(installedCore, packedCoreI18nPath))), digest(packedCoreI18nBytes));
  const legacyEntry = installedLegacyManifest.exports['.'].default.replace(/^\.\//, '');
  const packedLegacyEntry = execFileSync('/usr/bin/tar', ['-xOzf', join(fixture, provenance.package.archive), `package/${legacyEntry}`], { env: safeCommandEnv });
  assert.equal(digest(await readFile(join(installedLegacy, legacyEntry))), digest(packedLegacyEntry));

  await linkMissingModules(join(root, 'node_modules'), join(consumer, 'node_modules'));
  const host = join(consumer, 'host');
  await cp(join(fixture, 'host'), host, { recursive: true });
  const buildProject = (browser, outputPath, baseHref) => ({
    projectType: 'application',
    root: 'host',
    sourceRoot: 'host',
    architect: {
      build: {
        builder: '@angular/build:application',
        options: {
          browser: `host/${browser}`,
          index: 'host/index.html',
          tsConfig: 'host/tsconfig.json',
          outputPath,
          baseHref,
          polyfills: ['zone.js'],
          styles: [],
          assets: [],
          optimization: false,
          sourceMap: true,
          statsJson: true
        }
      }
    }
  });
  await writeFile(join(consumer, 'angular.json'), `${JSON.stringify({
    version: 1,
    projects: {
      'translation-legacy': buildProject('legacy.ts', 'legacy-dist', '/legacy/'),
      'translation-core': buildProject('core.ts', 'core-dist', '/core/')
    }
  }, null, 2)}\n`);

  const ng = join(consumer, 'node_modules/@angular/cli/bin/ng.js');
  await run('legacy-app-build', process.execPath, [ng, 'build', 'translation-legacy'], consumer, env);
  await run('core-app-build', process.execPath, [ng, 'build', 'translation-core'], consumer, env);

  const legacyDist = join(consumer, 'legacy-dist/browser');
  const coreDist = join(consumer, 'core-dist/browser');
  const legacyInputs = await sourceMapSources(legacyDist);
  const coreInputs = await sourceMapSources(coreDist);
  assert.ok(legacyInputs.some(path => path.includes('rpx-xui-translation')), 'Legacy build must bundle the real legacy package');
  assert.ok(coreInputs.some(path => path.includes(packedCoreI18nPath)), 'Core build must bundle its real packed i18n entry');
  assert.equal(legacyInputs.some(path => path.includes('@hmcts/rpx-xui-core-lib/')), false,
    'Legacy host must not bundle Core translation');
  assert.equal(coreInputs.some(path => path.includes('rpx-xui-translation')), false,
    'Core host must not bundle legacy translation');

  const port = await availablePort();
  const browserReport = join(output, 'playwright.json');
  const browserArtifacts = join(output, 'browser-artifacts');
  const browserEnv = {
    ...env,
    CORE_TRANSLATION_COMPARE_PORT: String(port),
    CORE_TRANSLATION_COMPARE_LEGACY_DIST: legacyDist,
    CORE_TRANSLATION_COMPARE_CORE_DIST: coreDist,
    CORE_TRANSLATION_COMPARE_REPORT: browserReport,
    CORE_TRANSLATION_COMPARE_OUTPUT: browserArtifacts
  };
  await run('browser-comparison', process.execPath, [
    join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(fixture, 'playwright.config.mjs')
  ], root, browserEnv, 10 * 60_000);
  const browser = JSON.parse(await readFile(browserReport, 'utf8'));
  const collectTests = suites => suites.flatMap(suite => [
    ...(suite.specs ?? []).flatMap(spec => spec.tests ?? []),
    ...collectTests(suite.suites ?? [])
  ]);
  const outcomes = collectTests(browser.suites);
  assert.equal(outcomes.length, 2, 'Both side-by-side contracts must execute');
  assert.ok(outcomes.every(item => item.results.some(result => result.status === 'passed')), 'Both side-by-side contracts must pass');

  await cp(legacyDist, join(output, 'legacy-build'), { recursive: true });
  await cp(coreDist, join(output, 'core-build'), { recursive: true });
  const receipt = {
    schemaVersion: 1,
    runId: randomUUID(),
    source: provenance.source,
    legacyPackage: { name: installedLegacyManifest.name, version: installedLegacyManifest.version, sha256: provenance.package.sha256 },
    corePackage: { name: installedCoreManifest.name, version: installedCoreManifest.version, sha256: digest(coreBytes), i18nEntry: coreI18nEntry },
    installs: { realPackageDirectories: true, immutableConsumerLock: digest(Buffer.from(consumerLock)) },
    builds: { legacyInputs: legacyInputs.filter(path => path.includes('rpx-xui-translation')), coreInputs: coreInputs.filter(path => path.includes(packedCoreI18nPath)) },
    browser: { report: 'playwright.json', executed: outcomes.length, passed: outcomes.filter(item => item.results.some(result => result.status === 'passed')).length },
    comparison: {
      success: 'language selection, request payload, cookie preference and persisted cache agree in separate contexts; each packed reader also refreshes its own expired Welsh row after reload',
      failure: 'both render test-mode fallback; legacy persists it and Core deliberately does not'
    },
    acceptanceBoundary: 'Synthetic packed-consumer comparison only; does not prove registry publication, live endpoint, real application integration, document language, assistive-technology acceptance, or release approval.'
  };
  await writeFile(join(output, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
  const suiteIdentity = JSON.parse(await readFile(join(root, 'test-results/lane-provenance/run.json'), 'utf8'));
  const browserBytes = await readFile(browserReport);
  await mkdir(join(root, 'test-results/translation-side-by-side'), { recursive: true });
  await writeFile(join(root, 'test-results/translation-side-by-side/comparison.json'), `${JSON.stringify({
    schemaVersion: 1,
    completed: true,
    suiteIdentity,
    receipt,
    browserReport: `translation-side-by-side/${output.split('/').at(-1)}/playwright.json`,
    browserReportSha256: digest(browserBytes),
    executed: outcomes.length,
    passed: outcomes.filter(item => item.results.some(result => result.status === 'passed')).length
  }, null, 2)}\n`);
  assert.equal(sourceSnapshot(root), initialSource, 'Repository source changed during comparison');
  console.log(`Translation comparison passed: ${output}`);
} finally {
  if (scratch) await rm(scratch, { recursive: true, force: true });
}
