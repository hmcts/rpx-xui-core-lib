import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { browserOutcomes } from '../../../scripts/check-contracts.mjs';
import { currentIdentity } from '../../../scripts/evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from '../../../scripts/evidence-source-snapshot.mjs';
import { assertPackedBytes } from '../../packed-loading/graph.mjs';

const core = '@hmcts/rpx-xui-core-lib';
const publicEntry = core + '/case/query-qualification';
const omitted = ['ngx-editor', '@hmcts/media-viewer', '@hmcts/ccpay-web-component', '@ngrx/store', '@ngrx/effects'];
const cases = [
  'public qualification controls raise the required error and restore the stored selection',
  'public qualification Markdown responds to Welsh and preserves the English-only fallback'
];
const sha256 = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));

/** @param {ReadonlyArray<{ id: string, file: string, passed: boolean }>} outcomes */
export function assertQualificationOutcomes(outcomes) {
  const expected = cases.map(title => ({
    id: JSON.stringify(['chromium', title]),
    file: 'tests/package/query-qualification/browser.spec.mjs',
    passed: true
  }));
  const byId = (left, right) => left.id.localeCompare(right.id);
  assert.deepEqual([...outcomes].sort(byId), expected.sort(byId));
}

export async function verifyInstalledQualification({ root, candidate, evidence, env, availableLocalPort }) {
  const identity = currentIdentity(root);
  const sourceSnapshot = requireBuiltSourceSnapshot(root);
  const archiveSha256 = await sha256(candidate);
  const fixture = join(root, 'tests/package/query-qualification');
  const template = join(root, 'tests/fixtures/packed-loading');
  const output = join(evidence, 'query-qualification');
  await mkdir(output, { recursive: true });
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'core-installed-qualification-')));
  const modules = join(workspace, 'node_modules');
  const app = join(workspace, 'loading-host');
  const yarn = join(root, '.yarn/releases/yarn-4.19.0.cjs');
  const run = async (label, args, expected = 0, environment = env) => {
    const result = spawnSync(process.execPath, args, {
      cwd: workspace, env: environment, encoding: 'utf8', timeout: 600_000, maxBuffer: 20 * 1024 * 1024
    });
    const log = (result.stdout ?? '') + (result.stderr ?? '');
    await writeFile(join(output, label + '.log'), log);
    if (result.error) throw result.error;
    assert.equal(result.status, expected, log);
    return log;
  };
  try {
    await cp(candidate, join(workspace, 'candidate.tgz'));
    for (const file of ['package.json', 'yarn.lock']) await cp(join(fixture, file), join(workspace, file));
    await cp(join(root, 'tests/fixtures/package/.yarnrc.yml'), join(workspace, '.yarnrc.yml'));
    const manifestPath = join(workspace, 'package.json');
    const manifest = await readJson(manifestPath);
    manifest.dependencies[core] = 'file:./candidate.tgz';
    await writeFile(manifestPath, JSON.stringify(manifest) + '\n');
    await run('resolve-candidate', [yarn, 'install', '--mode=update-lockfile']);
    const lock = join(workspace, 'yarn.lock');
    const lockSha256 = await sha256(lock);
    await cp(lock, join(output, 'yarn.lock'));
    const install = await run('install-immutable', [yarn, 'install', '--immutable']);
    assert.doesNotMatch(install, /YN0002|YN0060|YN0086/, 'Qualification host must provide all required peers');
    for (const name of omitted) await assert.rejects(access(join(modules, name)), { code: 'ENOENT' });

    const installed = join(modules, core);
    const packageFile = join(installed, 'package.json');
    const installedManifest = await readJson(packageFile);
    const entry = installedManifest.exports['./case/query-qualification'];
    const jsFile = createRequire(join(workspace, 'package.json')).resolve(publicEntry);
    assert.equal(await realpath(jsFile), resolve(installed, entry.default));
    const memberHashes = {};
    for (const member of [entry.default, entry.types, 'case/query-qualification/LICENCE']) {
      const path = resolve(installed, member);
      const archived = execFileSync('/usr/bin/tar', ['-xOzf', candidate, 'package/' + member.replace(/^\.\//, '')]);
      assertPackedBytes(await readFile(path), archived);
      memberHashes[member] = await sha256(path);
    }

    await cp(join(fixture, 'public-types.ts'), join(workspace, 'public-types.ts'));
    const compiler = join(modules, 'typescript/bin/tsc');
    for (const [resolution, module] of [['node16', 'Node16'], ['bundler', 'ESNext']]) {
      await run('qualification-types-' + resolution, [
        compiler, '--strict', '--skipLibCheck', 'false', '--noEmit', '--target', 'ES2022',
        '--module', module, '--moduleResolution', resolution, 'public-types.ts'
      ]);
    }

    await mkdir(app);
    const source = join(root, 'apps/test-host/query-qualification.ts');
    const staged = join(app, 'query-qualification.ts');
    await cp(source, staged);
    assert.equal(await sha256(staged), await sha256(source));
    await cp(join(fixture, 'index.html'), join(app, 'index.html'));
    await writeFile(join(app, 'main.ts'), "import { startQualificationGallery } from './query-qualification';\nvoid startQualificationGallery();\n");
    const tsconfig = await readJson(join(template, 'tsconfig.json'));
    tsconfig.compilerOptions.skipLibCheck = false;
    await writeFile(join(app, 'tsconfig.json'), JSON.stringify(tsconfig));
    const angular = await readJson(join(template, 'angular.json'));
    Object.assign(angular.projects['loading-host'].architect.build.options, { optimization: true, statsJson: true, polyfills: ['zone.js'] });
    await writeFile(join(workspace, 'angular.json'), JSON.stringify(angular));

    const original = await readFile(packageFile);
    delete installedManifest.exports['./case/query-qualification'];
    try {
      await writeFile(packageFile, JSON.stringify(installedManifest));
      const missing = await run('missing-public-entry', [compiler, '--noEmit', '-p', 'loading-host/tsconfig.json'], 2);
      assert.match(missing, /TS2307: Cannot find module '@hmcts\/rpx-xui-core-lib\/case\/query-qualification'/);
    } finally {
      await writeFile(packageFile, original);
    }
    await run('angular-build', [join(modules, '@angular/cli/bin/ng.js'), 'build', 'loading-host']);
    const declarations = await run('type-inputs', [compiler, '--listFilesOnly', '-p', 'loading-host/tsconfig.json']);
    for (const name of declarations.trim().split(/\r?\n/)) assert.ok((await realpath(name)).startsWith(workspace + sep), name);
    const statsFile = join(workspace, 'loading-dist/browser-stats.json');
    const stats = await readJson(statsFile);
    for (const name of Object.keys(stats.inputs)) {
      if (!name.startsWith('angular:')) assert.ok((await realpath(resolve(workspace, name))).startsWith(workspace + sep), name);
    }
    const emitted = Object.entries(stats.outputs).filter(([file]) => file.endsWith('.js'))
      .flatMap(([, record]) => Object.entries(record.inputs).filter(([, input]) => input.bytesInOutput > 0).map(([name]) => name));
    assert.ok(emitted.includes('node_modules/' + core + '/' + entry.default.replace(/^\.\//, '')));
    assert.deepEqual(emitted.filter(file => file.includes('hmcts-rpx-xui-core-lib-case-editor') ||
      omitted.some(pkg => file.includes('node_modules/' + pkg + '/'))), []);
    await cp(statsFile, join(output, 'angular-stats.json'));

    const invocation = randomUUID();
    const browserReport = join(output, 'browser.json');
    await run('browser', [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(fixture, 'playwright.config.mjs')], 0, {
      ...env, CORE_LOADING_ID: invocation, CORE_LOADING_PORT: await availableLocalPort(), CORE_LOADING_REPORT: browserReport,
      CORE_LOADING_OUTPUT: join(output, 'browser-artifacts'), CORE_LOADING_HOST: join(workspace, 'loading-dist/browser')
    });
    const report = await readJson(browserReport);
    assert.equal(report.config.metadata.qualificationInvocation, invocation);
    assertQualificationOutcomes(browserOutcomes(report, 'packageQualification'));
    assert.equal(await sha256(candidate), archiveSha256);
    assert.equal(await sha256(join(workspace, 'candidate.tgz')), archiveSha256);
    assert.equal(await sha256(lock), lockSha256);
    assert.equal(requireBuiltSourceSnapshot(root), sourceSnapshot);
    await writeFile(join(output, 'receipt.json'), JSON.stringify({
      ...identity, sourceSnapshot, archiveSha256, memberHashes, gallerySourceSha256: await sha256(staged),
      seedLockSha256: await sha256(join(fixture, 'yarn.lock')), lockSha256,
      immutableInstallLogSha256: await sha256(join(output, 'install-immutable.log')), omitted,
      statsSha256: await sha256(statsFile), invocation, cases, browserReportSha256: await sha256(browserReport)
    }, null, 2) + '\n');
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}
