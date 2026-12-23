import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';

const root = process.cwd();
const output = resolve('.angular/cache-upgrade');
const tarball = resolve('test-results/package-evidence/candidate.tgz');
const sha256 = (/** @type {string} */ file) => createHash('sha256').update(readFileSync(file)).digest('hex');
function run(/** @type {string} */ command, /** @type {string[]} */ args, /** @type {string} */ cwd, env = process.env) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env });
  if (result.status !== 0) throw new Error(`${command} failed: ${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
const packaged = JSON.parse(readFileSync(resolve('test-results/package.json'), 'utf8'));
assert.equal(sourceSnapshot(root), packaged?.package?.sourceSnapshot,
  'Cache baseline source snapshot differs from the verified package');
assert.equal(sha256(tarball), packaged.package.sha256, 'Cache lane must use the verified package artifact');

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
const candidate = join(output, 'candidate');
mkdirSync(candidate);
run('tar', ['-xzf', tarball, '-C', candidate], root);
const corePackage = join(candidate, 'package');
const legacyFixture = join(root, 'tests/translation-side-by-side');
const legacyProvenance = JSON.parse(readFileSync(join(legacyFixture, 'legacy-package.json'), 'utf8')).package;
const legacyArchive = join(legacyFixture, legacyProvenance.archive);
assert.equal(sha256(legacyArchive), legacyProvenance.sha256, 'Cache baseline legacy archive differs from its provenance');
const legacyPackage = join(output, 'legacy/node_modules/rpx-xui-translation');
mkdirSync(legacyPackage, { recursive: true });
run('tar', ['-xzf', legacyArchive, '--strip-components=1', '-C', legacyPackage], root);
assert.equal(JSON.parse(readFileSync(join(legacyPackage, 'package.json'), 'utf8')).version, '1.2.19');
assert.equal(sha256(join(legacyPackage, 'fesm2022/rpx-xui-translation.mjs')), 'f854d1473690dab7d45c5ad9dcc82297101ae00d9777b37b0e8640b209b2a5a5');
const coreDexie = JSON.parse(readFileSync(resolve('node_modules/dexie/package.json'), 'utf8')).version;
const legacyDexie = createRequire(join(legacyPackage, 'package.json'))('dexie/package.json').version;
assert.equal(coreDexie, '4.4.7');
assert.equal(legacyDexie, '4.4.7');
const baselineDexie = JSON.parse(readFileSync(resolve('node_modules/dexie-baseline/package.json'), 'utf8')).version;
assert.equal(baselineDexie, '4.4.4');
// Rebuild the identical core source with the historical Dexie dependency in an isolated stage.
const baselineStage = join(output, 'baseline-source');
mkdirSync(join(baselineStage, 'projects'), { recursive: true });
cpSync(join(root, 'projects/core-lib'), join(baselineStage, 'projects/core-lib'), { recursive: true });
mkdirSync(join(baselineStage, 'scripts'));
copyFileSync(join(root, 'scripts/build.mjs'), join(baselineStage, 'scripts/build.mjs'));
for (const file of ['tsconfig.json', 'LICENCE']) copyFileSync(join(root, file), join(baselineStage, file));
const baselineManifest = join(baselineStage, 'projects/core-lib/package.json');
const baselinePackage = JSON.parse(readFileSync(baselineManifest, 'utf8'));
assert.equal(baselinePackage.dependencies.dexie, coreDexie);
baselinePackage.dependencies.dexie = baselineDexie;
writeFileSync(baselineManifest, JSON.stringify(baselinePackage, null, 2));
mkdirSync(join(baselineStage, 'node_modules/@hmcts'), { recursive: true });
for (const entry of readdirSync(join(root, 'node_modules'))) {
  if (entry === '@hmcts') continue;
  symlinkSync(join(root, 'node_modules', entry), join(baselineStage, 'node_modules', entry));
}
run(process.execPath, [join(baselineStage, 'scripts/build.mjs')], baselineStage);
const baselineCorePackage = join(baselineStage, 'dist/core-lib');
assert.equal(JSON.parse(readFileSync(join(baselineCorePackage, 'package.json'), 'utf8')).dependencies.dexie, '4.4.4');
assert.equal(sha256(join(baselineCorePackage, 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs')), sha256(join(corePackage, 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs')), 'Baseline source must match packaged core');
function lstatExists(/** @type {string} */ path) { try { lstatSync(path); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } }
const sources = {};
let installedCoreFesm;
let installedLockSha256;
const yarn = join(root, '.yarn/releases/yarn-4.19.0.cjs');
for (const name of ['legacy', 'core', 'core-baseline']) {
  const host = join(output, name);
  const sourceHost = name === 'core-baseline' ? 'core' : name;
  cpSync(join(root, 'tests/cache-upgrade/hosts', sourceHost), host, { recursive: true });
  if (name === 'core-baseline') {
    const index = join(host, 'app/index.html');
    const html = readFileSync(index, 'utf8');
    assert.ok(html.includes('href="/core/"'));
    writeFileSync(index, html.replace('href="/core/"', 'href="/core-baseline/"'));
  }
  const modules = join(host, 'node_modules');
  if (name === 'core') {
    cpSync(join(root, 'tests/fixtures/package'), host, { recursive: true });
    copyFileSync(tarball, join(host, 'candidate.tgz'));
    const manifestPath = join(host, 'package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.dependencies['@hmcts/rpx-xui-core-lib'] = 'file:./candidate.tgz';
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const lockLog = run(process.execPath, [yarn, 'install', '--mode=update-lockfile'], host);
    const lock = readFileSync(join(host, 'yarn.lock'));
    const installLog = run(process.execPath, [yarn, 'install', '--immutable'], host);
    assert.doesNotMatch(lockLog + installLog, /YN0002|YN0060|YN0086/, 'Installed host has unmet peer dependencies');
    assert.deepEqual(readFileSync(join(host, 'yarn.lock')), lock);
    writeFileSync(join(output, 'core-install.log'), lockLog + installLog);
    installedLockSha256 = sha256(join(host, 'yarn.lock'));
    const installed = join(modules, '@hmcts/rpx-xui-core-lib');
    assert.equal(lstatSync(installed).isSymbolicLink(), false, 'Core package must be installed');
    assert.equal(realpathSync(installed), installed, 'Core package must resolve in the isolated host');
    installedCoreFesm = join(installed, 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs');
    const files = (/** @type {string} */ directory, prefix = '') => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      if (entry.name === 'node_modules') return [];
      const relative = join(prefix, entry.name);
      if (entry.isDirectory()) return files(join(directory, entry.name), relative);
      assert.ok(entry.isFile(), `Unexpected installed package link: ${relative}`);
      return [relative];
    }).sort();
    const expectedFiles = files(corePackage);
    const verify = () => {
      assert.deepEqual(files(installed), expectedFiles, 'Installed package files differ from candidate');
      for (const file of expectedFiles) assert.equal(sha256(join(installed, file)), sha256(join(corePackage, file)), `Installed core file differs: ${file}`);
    };
    verify();
    const original = readFileSync(installedCoreFesm);
    try {
      writeFileSync(installedCoreFesm, Buffer.concat([original, Buffer.from('\n// controlled fault\n')]));
      assert.throws(verify, /Installed core file differs/);
      writeFileSync(join(output, 'core-integrity-fault.log'), 'Altered installed FESM rejected by candidate digest comparison\n');
    } finally {
      writeFileSync(installedCoreFesm, original);
    }
    verify();
  } else mkdirSync(modules, { recursive: true });
  for (const entry of readdirSync(join(root, 'node_modules'))) {
    if (entry === '@hmcts' || (name === 'core-baseline' && entry === 'dexie')) continue;
    const destination = join(modules, entry);
    if (name === 'core' && entry === '@angular') {
      for (const child of readdirSync(join(root, 'node_modules', entry))) {
        const target = join(destination, child);
        if (!lstatExists(target)) symlinkSync(join(root, 'node_modules', entry, child), target);
      }
    } else if (!lstatExists(destination)) symlinkSync(join(root, 'node_modules', entry), destination);
  }
  if (name === 'core-baseline') {
    symlinkSync(join(root, 'node_modules/dexie-baseline'), join(modules, 'dexie'));
    mkdirSync(join(modules, '@hmcts'));
    symlinkSync(baselineCorePackage, join(modules, '@hmcts/rpx-xui-core-lib'));
  }
  run(process.execPath, [join(root, 'node_modules/@angular/cli/bin/ng.js'), 'build'], host);
  const map = JSON.parse(readFileSync(join(host, 'dist/browser/main.js.map'), 'utf8'));
  sources[name] = map.sources;
  const old = map.sources.some((/** @type {string} */ source) => source.includes('rpx-xui-translation/fesm2022/rpx-xui-translation.mjs'));
  const current = map.sources.some((/** @type {string} */ source) => source.includes('rpx-xui-core-lib/fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs'));
  assert.equal(old, name === 'legacy', `${name} bundle legacy implementation`);
  assert.equal(current, name !== 'legacy', `${name} bundle core implementation`);
  const dexieIndex = map.sources.findIndex((/** @type {string} */ source) => source.endsWith('dexie/dist/dexie.js'));
  assert.notEqual(dexieIndex, -1, `${name} bundle includes Dexie`);
  const expectedDexie = name === 'core-baseline' ? baselineDexie : '4.4.7';
  assert.ok(map.sourcesContent[dexieIndex].includes(`DEXIE_VERSION = '${expectedDexie}'`), `${name} bundle Dexie version`);
}
writeFileSync(join(output, 'receipt.json'), JSON.stringify({
  coreTarSha256: sha256(tarball),
  coreFesmSha256: sha256(installedCoreFesm),
  installedCoreRealpath: realpathSync(installedCoreFesm),
  manager: 'yarn@4.19.0', installedLockSha256, immutableInstallNetwork: 'inherited',
  coreMapSha256: sha256(join(output, 'core/dist/browser/main.js.map')),
  legacyMapSha256: sha256(join(output, 'legacy/dist/browser/main.js.map')),
  baselineCoreFesmSha256: sha256(join(baselineCorePackage, 'fesm2022/hmcts-rpx-xui-core-lib-i18n.mjs')),
  baselineCoreManifestSha256: sha256(join(baselineCorePackage, 'package.json')),
  legacyVersion: '1.2.19', coreDexie, legacyDexie, baselineDexie,
  legacyArchiveSha256: legacyProvenance.sha256,
  legacyFesmSha256: sha256(join(legacyPackage, 'fesm2022/rpx-xui-translation.mjs')),
  legacyBundleSha256: sha256(join(output, 'legacy/dist/browser/main.js')),
  coreBundleSha256: sha256(join(output, 'core/dist/browser/main.js')),
  baselineBundleSha256: sha256(join(output, 'core-baseline/dist/browser/main.js')),
  sources,
}, null, 2));

copyFileSync(join(output, 'receipt.json'), resolve('test-results/cache-upgrade-receipt.json'));
