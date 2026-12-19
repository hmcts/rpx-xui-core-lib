import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { constructProfiles } from '../../../scripts/check-compatibility.mjs';

const repositories = {
  core: 'hmcts/rpx-xui-core-lib',
  'rpx-xui-webapp': 'hmcts/rpx-xui-webapp',
  'rpx-xui-manage-organisations': 'hmcts/rpx-xui-manage-organisations',
  'rpx-xui-approve-org': 'hmcts/rpx-xui-approve-org',
};
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function validateSourceInventory(contract) {
  assert.deepEqual(Object.keys(contract.sources).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), Object.keys(repositories).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), 'Invalid source repository inventory');
  for (const [id, repository] of Object.entries(repositories)) {
    const source = contract.sources[id];
    assert.match(source.gitHead, /^[a-f0-9]{40}$/, `Invalid source SHA: ${id}`);
    assert.equal(source.repository, repository, `Invalid source repository: ${id}`);
    const managerFiles = Object.keys(source.files).filter(path => /^\.yarn\/releases\/yarn-\d+\.\d+\.\d+\.cjs$/.test(path));
    assert.equal(managerFiles.length, 1, `Invalid Yarn manager file inventory: ${id}`);
    const paths = ['package.json', 'yarn.lock', '.yarnrc.yml', managerFiles[0], id === 'core' ? 'projects/core-lib/ng-package.json' : 'angular.json'];
    if (id === 'rpx-xui-webapp') paths.push('api/package.json', 'api/webpack-node.config.js');
    assert.deepEqual(Object.keys(source.files).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), paths.sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), `Invalid source file inventory: ${id}`);
  }
}

export function verifySourceHashes(contract, readSource, managerBytes) {
  validateSourceInventory(contract);
  for (const [id, source] of Object.entries(contract.sources)) {
    for (const [path, expected] of Object.entries(source.files)) {
      assert.match(expected, /^[a-f0-9]{64}$/, `Invalid source hash: ${id}:${path}`);
      assert.equal(hash(readSource(id, source.gitHead, path)), expected, `Source hash mismatch: ${id}:${path}`);
    }
  }
  assert.equal(hash(managerBytes), contract.harness.standalone_api_manager.sha256, 'Standalone API manager hash mismatch');
}

export function compareSourceProjection(profile, source, projection) {
  for (const [field, value] of Object.entries(projection)) {
    assert.deepEqual(profile[field], value, `Profile differs from source: ${profile.id ?? ''} ${field}`);
    assert.deepEqual(source[field], value, `Contract differs from source: ${profile.id ?? ''} ${field}`);
  }
}

function lockedVersion(lock, name, declaration) {
  const descriptor = `${name}@npm:${declaration}`;
  const versions = new Set(Object.entries(lock).filter(([key]) => key.split(', ').includes(descriptor)).map(([, row]) => String(row.version)));
  assert.equal(versions.size, 1, `Missing or ambiguous source lock descriptor: ${descriptor}`);
  return [...versions][0];
}

export function deriveCoreToolchain(manifest, lock) {
  const declaration = manifest.devDependencies?.['@angular/compiler'];
  assert.ok(declaration, 'Pinned Core source must declare the Angular compiler used by translation identity checks');
  return { '@angular/compiler': lockedVersion(lock, '@angular/compiler', declaration) };
}

const cohortSnapshotRoot = join(fileURLToPath(new URL('.', import.meta.url)), 'cohorts/angular22-approve-org');

export function deriveAngular22CoreProfile(coreSource, cohort, prospective, providers) {
  assert.equal(cohort.id, 'angular22-approve-org-pr1312', 'Unexpected Angular 22 cohort source');
  assert.match(cohort.gitHead, /^[a-f0-9]{40}$/, 'Invalid Angular 22 cohort source head');
  const files = Object.fromEntries(['package.json', 'yarn.lock', '.yarnrc.yml'].map((name) => {
    const bytes = readFileSync(join(cohortSnapshotRoot, name));
    assert.equal(hash(bytes), cohort.files[name], `Angular 22 cohort snapshot changed: ${name}`);
    return [name, bytes];
  }));
  const hostManifest = JSON.parse(files['package.json'].toString('utf8'));
  const hostLock = yaml.load(files['yarn.lock'].toString('utf8'));
  const hostConfig = yaml.load(files['.yarnrc.yml'].toString('utf8'));
  const managerPath = hostConfig.yarnPath;
  const manager = /^\.yarn\/releases\/yarn-(.+)\.cjs$/.exec(managerPath)?.[1];
  assert.ok(manager, 'Invalid Angular 22 cohort Yarn path');
  const declarations = { ...hostManifest.dependencies, ...hostManifest.devDependencies, ...hostManifest.peerDependencies };
  const names = new Set([...Object.keys(prospective.dependencies), ...Object.keys(prospective.peerDependencies), ...Object.keys(providers), '@ngrx/router-store', 'rpx-xui-translation']);
  const actualRequirements = {};
  const lockedPeerVersions = {};
  for (const name of [...names].sort((left, right) => left.localeCompare(right))) {
    const declaration = declarations[name];
    if (!declaration) continue;
    actualRequirements[name] = declaration;
    lockedPeerVersions[name] = lockedVersion(hostLock, name, declaration);
  }
  const toolchainNames = ['@angular-devkit/build-angular', '@angular/cli', '@angular/compiler', '@angular/compiler-cli', 'typescript'];
  const lockedToolchain = Object.fromEntries(toolchainNames.map((name) => {
    const declaration = declarations[name];
    assert.ok(declaration, `Angular 22 cohort is missing toolchain package: ${name}`);
    return [name, lockedVersion(hostLock, name, declaration)];
  }));
  const installSettings = { ...hostConfig };
  delete installSettings.yarnPath;
  const coreManagerPath = '.yarn/releases/yarn-4.19.0.cjs';
  assert.equal(cohort.manager_sha256, coreSource.files[coreManagerPath], 'Angular 22 cohort Yarn binary differs from the pinned Core Yarn manager');
  return {
    id: 'core-angular22', gitHead: coreSource.gitHead, cohort_gitHead: cohort.gitHead, manager,
    manager_sha256: cohort.manager_sha256,
    manifest_packageManager: hostManifest.packageManager,
    engine: hostManifest.engines,
    builder_family: 'ng-packagr',
    actual_requirements: actualRequirements,
    locked_peer_versions: lockedPeerVersions,
    locked_toolchain: lockedToolchain,
    install_settings: installSettings,
    host_resolutions: hostManifest.resolutions ?? {},
    manager_source_url: cohort.manager_source_url,
    lock_source_url: cohort.lock_source_url,
    lock_sha256: cohort.files['yarn.lock'],
    cohort_source: cohort.id,
    scope: `Synthetic Core consumer host from the pinned Angular 22.3 AO cohort at ${cohort.gitHead}; absent providers and candidate peer conflicts remain visible; not AO adoption evidence.`
  };
}

export function deriveAngular20CoreProfile(coreSource, webappProjection) {
  return {
    id: 'core',
    gitHead: coreSource.gitHead,
    manager: webappProjection.manager,
    manager_source_url: webappProjection.manager_source_url,
    manager_sha256: webappProjection.manager_sha256,
    manifest_packageManager: webappProjection.manifest_packageManager,
    engine: webappProjection.engine,
    builder_family: webappProjection.builder_family,
    actual_requirements: webappProjection.actual_requirements,
    locked_peer_versions: webappProjection.locked_peer_versions,
    locked_toolchain: webappProjection.locked_toolchain,
    install_settings: webappProjection.install_settings,
    host_resolutions: webappProjection.host_resolutions,
    lock_source_url: webappProjection.lock_source_url,
    lock_sha256: webappProjection.lock_sha256,
    cohort_source: 'rpx-xui-webapp',
    cohort_gitHead: webappProjection.gitHead,
    scope: `Synthetic Core host from the pinned Angular 20 Webapp master cohort at ${webappProjection.gitHead}; exact current consumer versions are used and candidate peer conflicts remain visible.`
  };
}

export function deriveConsumerProjection(id, sha, manifest, lock, config, angular, prospective, providers, managerBytes) {
  const dependencies = { ...manifest.dependencies, ...manifest.devDependencies };
  const graph = new Set([...Object.keys(prospective.dependencies), ...Object.keys(prospective.peerDependencies), ...Object.keys(providers), 'rpx-xui-translation', '@ngrx/router-store']);
  if (id === 'rpx-xui-webapp') { graph.add('applicationinsights'); graph.add('global-agent'); }
  const names = [...graph].filter((name) => name in dependencies).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; });
  const toolchain = ['@angular-devkit/build-angular', '@angular/cli', '@angular/compiler', '@angular/compiler-cli', 'typescript'];
  if (id === 'rpx-xui-webapp') toolchain.push('webpack', 'webpack-cli', 'webpack-node-externals', 'ts-loader', 'terser-webpack-plugin');
  const managerPath = config.yarnPath;
  const manager = /^\.yarn\/releases\/yarn-(.+)\.cjs$/.exec(managerPath)?.[1];
  assert.ok(manager, `Invalid source yarnPath: ${id}`);
  const settings = { ...config }; delete settings.yarnPath;
  const builders = Object.values(angular.projects).map((project) => project.architect?.build?.builder);
  const builder = builders.includes('@angular-devkit/build-angular:application') ? 'application' : builders.includes('@angular-devkit/build-angular:browser') ? 'webpack' : null;
  assert.ok(builder, `Unknown source builder: ${id}`);
  const baseScope = 'All direct production or development requirements shared with the prospective graph, including root peer providers and public types; actual versions take precedence over fixture defaults';
  const projection = {
    requirement_scope: id === 'rpx-xui-webapp' ? `${baseScope}; retained host telemetry/proxy runtime and production API webpack toolchain` : baseScope,
    resolution_scope: id === 'rpx-xui-webapp' ? 'Exact pre-existing host-owned resolutions; applied graph is not unmodified and native peer errors remain blockers' : 'Exact committed host-owned resolutions; native peer errors remain blockers',
    id, gitHead: sha, manager, manager_source_url: `https://raw.githubusercontent.com/hmcts/${id}/${sha}/${managerPath}`,
    manager_sha256: hash(managerBytes), manifest_packageManager: manifest.packageManager, engine: manifest.engines, builder_family: builder,
    actual_requirements: Object.fromEntries(names.map((name) => [name, dependencies[name]])),
    locked_peer_versions: Object.fromEntries(names.map((name) => [name, lockedVersion(lock, name, dependencies[name])])),
    locked_toolchain: Object.fromEntries(toolchain.map((name) => [name, lockedVersion(lock, name, dependencies[name])])),
    install_settings: settings, host_resolutions: manifest.resolutions ?? {}, source_contract: 'source-contract.json',
  };
  if (id === 'rpx-xui-webapp') {
    projection.lock_source_url = `https://raw.githubusercontent.com/hmcts/${id}/${sha}/yarn.lock`;
  }
  return projection;
}

export function verifySourceProjections(contract, profiles, prospective, providers, readSource, managerBytes) {
  const sourceSha = id => contract.sources[id].gitHead;
  const json = (id, path) => JSON.parse(readSource(id, sourceSha(id), path));
  const yml = (id, path) => yaml.load(readSource(id, sourceSha(id), path).toString('utf8'));
  const byId = Object.fromEntries(constructProfiles(profiles, contract).map((profile) => [profile.id, profile]));
  let webappProjection;
  for (const id of ['rpx-xui-webapp', 'rpx-xui-manage-organisations', 'rpx-xui-approve-org']) {
    const config = yml(id, '.yarnrc.yml');
    const sha = sourceSha(id);
    const projection = deriveConsumerProjection(id, sha, json(id, 'package.json'), yml(id, 'yarn.lock'), config, json(id, 'angular.json'), prospective, providers, readSource(id, sha, config.yarnPath));
    if (id === 'rpx-xui-webapp') projection.lock_sha256 = hash(readSource(id, sha, 'yarn.lock'));
    if (id === 'rpx-xui-webapp') webappProjection = projection;
    compareSourceProjection(byId[id], contract.profiles[id], projection);
  }
  const ngPackage = json('core', 'projects/core-lib/ng-package.json');
  assert.match(ngPackage.$schema, /ng-packagr/);
  assert.ok(webappProjection, 'Missing exact Webapp current Angular20 host projection');
  compareSourceProjection(byId.core, contract.profiles.core, deriveAngular20CoreProfile(contract.sources.core, webappProjection));
  const cohort = contract.cohorts?.['angular22-approve-org-pr1312'];
  assert.ok(cohort, 'Missing pinned Angular 22 synthetic-host cohort source');
  for (const path of ['package.json', 'yarn.lock', '.yarnrc.yml']) {
    const sourceBytes = readSource('rpx-xui-approve-org', cohort.gitHead, path);
    const snapshotBytes = readFileSync(join(cohortSnapshotRoot, path));
    assert.equal(hash(sourceBytes), cohort.files[path], `Angular 22 source hash mismatch: ${path}`);
    assert.deepEqual(snapshotBytes, sourceBytes, `Angular 22 cohort fixture differs from its pinned source: ${path}`);
  }
  const cohortManagerPath = '.yarn/releases/yarn-4.19.0.cjs';
  assert.equal(hash(readSource('rpx-xui-approve-org', cohort.gitHead, cohortManagerPath)), cohort.manager_sha256, 'Angular 22 Yarn manager differs from its pinned source');
  const coreAngular22 = deriveAngular22CoreProfile(contract.sources.core, cohort, prospective, providers);
  compareSourceProjection(byId['core-angular22'], contract.profiles['core-angular22'], coreAngular22);
  assert.equal(hash(managerBytes), '293632d8a095d8ea4786eb2c5798c83c37544abed17ed31186a3ec4549a07c06', 'Unapproved synthetic manager hash');
  const api = json('rpx-xui-webapp', 'api/package.json');
  const lock = yml('rpx-xui-webapp', 'yarn.lock');
  for (const path of ['api/yarn.lock', 'api/.yarnrc.yml']) {
    let present = true;
    try { readSource('rpx-xui-webapp', sourceSha('rpx-xui-webapp'), path); } catch { present = false; }
    assert.equal(present, false, `Unexpected standalone API source: ${path}`);
  }
  const telemetry = {};
  for (const [descriptors, row] of Object.entries(lock)) {
    const name = descriptors.split(', ')[0].split('@npm:')[0];
    if (!name.startsWith('@opentelemetry/') && !name.startsWith('@azure/monitor') && !name.startsWith('@azure/opentelemetry')) continue;
    telemetry[name] ??= [];
    if (!telemetry[name].includes(String(row.version))) telemetry[name].push(String(row.version));
  }
  for (const versions of Object.values(telemetry)) versions.sort((left, right) => left.localeCompare(right));
  assert.deepEqual(contract.locked_telemetry_versions, { 'rpx-xui-webapp': telemetry }, 'Telemetry contract differs from source lock');
  assert.match(api.scripts.build, /webpack --config/);
  const apiManager = /^yarn@(.+)$/.exec(api.packageManager)?.[1];
  assert.ok(apiManager, 'Missing API manager declaration');
  const apiProjection = { id: 'mc-api-standalone', gitHead: sourceSha('rpx-xui-webapp'), manager: apiManager, manager_source_url: `https://repo.yarnpkg.com/${apiManager}/packages/yarnpkg-cli/bin/yarn.js`, manager_sha256: hash(managerBytes), manifest_packageManager: api.packageManager, engine: api.engines, builder_family: 'webpack', actual_requirements: api.dependencies, locked_peer_versions: Object.fromEntries(Object.entries(api.dependencies).map(([name, declaration]) => [name, lockedVersion(lock, name, declaration)])), locked_toolchain: {}, install_settings: {}, host_resolutions: {}, scope: 'Standalone api/package.json declared runtime dependencies and manager4.7.0, constrained to inherited root-lock selections for reproducibility; there is no standalone api lock/config. In-tree commands inherit root yarnPath4.17.1. This prospective-core installation rehearsal does not build/start the real API deployment artifact.', lock_source: 'yarn.lock (root); no api/yarn.lock exists', source_contract: 'source-contract.json' };
  compareSourceProjection(byId['mc-api-standalone'], contract.profiles['mc-api-standalone'], apiProjection);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [workspace, core, apiManager] = process.argv.slice(2);
  assert.ok(workspace && core && apiManager && process.argv.length === 5, 'Usage: node verify-source-contract.mjs WORKSPACE CORE_REPOSITORY YARN_4_7_BINARY');
  const json = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
  const contract = json('source-contract.json');
  const readSource = (id, sha, path) => execFileSync('/usr/bin/git', ['-C', id === 'core' ? core : join(workspace, id), 'show', `${sha}:${path}`], { maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const managerBytes = readFileSync(apiManager);
  verifySourceHashes(contract, readSource, managerBytes);
  verifySourceProjections(contract, json('profiles.json'), json('prospective-package.json'), json('peer-providers.json'), readSource, managerBytes);
  console.log('All pinned source hashes and independently derived profile projections match.');
}
