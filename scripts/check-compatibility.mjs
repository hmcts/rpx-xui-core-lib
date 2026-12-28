import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, realpath, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { readArchiveMetadata } from './check-release-set.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import yaml from 'js-yaml';
import semver from 'semver';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixtures = join(root, 'tests/fixtures/compatibility');
const json = async (name) => JSON.parse(await readFile(join(fixtures, name), 'utf8'));
export const legacyLibraryPackages = Object.freeze([
  '@hmcts/rpx-xui-common-lib',
  '@hmcts/ccd-case-ui-toolkit',
  'rpx-xui-translation',
  '@hmcts/rpx-xui-node-lib',
]);

export function validateManifest(manifest, ledger) {
  assert.equal(manifest.name, '@hmcts/rpx-xui-core-lib');
  assert.equal(manifest.private, true);
  assert.ok(!manifest.resolutions && !manifest.overrides, 'No peer override is an acceptance path');
  const modules = ledger.modules.filter((entry) => ['dependency', 'peerDependency'].includes(entry.classification));
  for (const row of modules) {
    const field = row.classification === 'dependency' ? 'dependencies' : 'peerDependencies';
    const corePackageSelection = row.corePackageSelection ?? row.selection;
    assert.equal(manifest[field]?.[row.name], corePackageSelection, `Unclassified or missing provider: ${row.name}`);
    if (field === 'dependencies') {
      assert.match(String(corePackageSelection), /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/, `Freeze exact dependency version: ${row.name}`);
      if (row.corePackageSelection !== undefined) {
        assert.match(String(row.selection), /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/, `Freeze exact source dependency selection: ${row.name}`);
        for (const source of row.declared_by ?? []) {
          assert.ok(semver.satisfies(row.selection, source.range), `Source dependency selection for ${row.name} must satisfy ${source.package} range ${source.range}`);
        }
      }
    } else {
      assert.equal(row.corePackageSelection, undefined, `Core package selection override only applies to owned dependencies: ${row.name}`);
      assert.ok(semver.validRange(String(row.selection)) && String(row.selection) !== '*', `Invalid or unrestricted peer range: ${row.name}`);
      assert.equal(manifest.peerDependenciesMeta?.[row.name]?.optional === true, row.optional === true, `Optional peer lacks ledger evidence: ${row.name}`);
      if (row.optional) assert.ok(typeof row.optionalReason === 'string' && row.optionalReason.trim(), `Optional peer requires entrypoint evidence: ${row.name}`);
    }
  }
  for (const [name, meta] of Object.entries(manifest.peerDependenciesMeta ?? {})) {
    assert.ok(name in manifest.peerDependencies && meta.optional === true, `Invalid optional peer metadata: ${name}`);
    assert.ok(modules.some((row) => row.name === name && row.classification === 'peerDependency' && row.optional === true), `Optional peer is not justified by the dependency ledger: ${name}`);
  }
  for (const [name, version] of Object.entries({ ...manifest.dependencies, ...manifest.peerDependencies })) {
    assert.ok(ledger.modules.some((entry) => entry.name === name && ['dependency', 'peerDependency'].includes(entry.classification)), `Unclassified module: ${name}`);
    if (name in manifest.dependencies) assert.match(String(version), /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/, `Freeze exact dependency version: ${name}`);
    else assert.ok(semver.validRange(String(version)), `Invalid peer range: ${name}`);
    assert.ok(!(name in manifest.dependencies && name in manifest.peerDependencies), `Duplicated ownership: ${name}`);
    assert.ok(!['@hmcts/rpx-xui-common-lib', '@hmcts/ccd-case-ui-toolkit', 'rpx-xui-translation', '@hmcts/rpx-xui-node-lib'].includes(name), `Duplicate implementation: ${name}`);
  }
}

export function checkInstallResult(result) {
  assert.equal(result.status, 0, `Native install failed: ${result.status}`);
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  assert.doesNotMatch(output, /YN0002|YN0060|YN0086/, 'Native peer errors block compatibility even when Yarn exits zero');
  assert.deepEqual(peerDiagnostics(output), [], 'Native peer errors block compatibility even when Yarn exits zero');
}

export function peerDiagnostics(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    try {
      const item = JSON.parse(line);
      if (item.type !== 'warning' || ![2, 60, 86].includes(item.name)) return [];
      return [String(item.data).replace(/\s*\(p[a-z0-9]+\)/gi, '').trim()];
    } catch {
      return [];
    }
  });
}

export function newPeerDiagnostics(candidateOutput, baselineOutput) {
  const remaining = new Map();
  for (const diagnostic of peerDiagnostics(baselineOutput)) remaining.set(diagnostic, (remaining.get(diagnostic) ?? 0) + 1);
  return peerDiagnostics(candidateOutput).filter((diagnostic) => {
    const count = remaining.get(diagnostic) ?? 0;
    if (count > 0) {
      remaining.set(diagnostic, count - 1);
      return false;
    }
    return true;
  });
}

export function hostDependencies(_manifest, profile, peerProviders = {}, { removeLegacyLibraries = false } = {}) {
  const hasLockedMarkedProvider = Boolean(profile.locked_peer_versions?.marked);
  const dependencies = {
    ...(hasLockedMarkedProvider ? peerProviders : {}),
    ...profile.actual_requirements,
    ...profile.locked_peer_versions,
    ...profile.locked_toolchain
  };
  if (removeLegacyLibraries) {
    for (const name of legacyLibraryPackages) delete dependencies[name];
  }
  return dependencies;
}

const angular22ProfileIds = ['core-angular22', 'mc-api-standalone', 'rpx-xui-approve-org', 'rpx-xui-manage-organisations', 'rpx-xui-webapp'];

const compareProfileIds = (left, right) => left.localeCompare(right, 'en');

export function checkProfileInventory(profiles) {
  assert.deepEqual(profiles.map(({ id }) => id).sort(compareProfileIds), angular22ProfileIds, 'Missing or duplicated required profile');
}

export function constructProfiles(profiles, sourceContract) {
  const matrix = [profiles.core_angular22, ...profiles.profiles, profiles.standalone_mc_api];
  checkProfileInventory(matrix);
  assert.deepEqual(Object.keys(sourceContract.profiles).sort(compareProfileIds), angular22ProfileIds, 'Invalid active source profile inventory');
  for (const profile of matrix) validateHostProfile(profile, sourceContract);
  return matrix;
}

const commonProfileFields = ['id', 'gitHead', 'manager', 'manager_sha256', 'manifest_packageManager', 'engine', 'builder_family', 'actual_requirements', 'locked_peer_versions', 'locked_toolchain', 'install_settings', 'host_resolutions'];
const consumerFields = [...commonProfileFields, 'manager_source_url', 'lock_source_url', 'lock_sha256', 'requirement_scope', 'resolution_scope', 'source_contract'];
const profileFields = {
  'core-angular22': [...commonProfileFields, 'manager_source_url', 'lock_source_url', 'lock_sha256', 'cohort_source', 'cohort_gitHead', 'scope'],
  'rpx-xui-webapp': consumerFields,
  'rpx-xui-manage-organisations': consumerFields,
  'rpx-xui-approve-org': consumerFields,
  'mc-api-standalone': [...commonProfileFields, 'manager_source_url', 'scope', 'lock_source', 'source_contract'],
};

export function validateHostProfile(profile, sourceContract) {
  const expectedFields = profileFields[profile.id];
  assert.ok(expectedFields, `Unknown profile: ${profile.id}`);
  assert.deepEqual(Object.keys(profile).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), [...expectedFields].sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), `Invalid profile fields: ${profile.id}`);
  const source = sourceContract.profiles[profile.id];
  assert.ok(source, `Missing source contract: ${profile.id}`);
  assert.deepEqual(Object.keys(source).sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), [...expectedFields].sort((left, right) => { if (left < right) return -1; return left > right ? 1 : 0; }), `Invalid source contract fields: ${profile.id}`);
  let sourceId = profile.id;
  if (profile.id === 'core-angular22') {
    sourceId = 'core';
  } else if (profile.id === 'mc-api-standalone') {
    sourceId = 'rpx-xui-webapp';
  }
  const metadata = sourceContract.sources[sourceId];
  assert.ok(metadata, `Missing source metadata: ${profile.id}`);
  assert.equal(profile.gitHead, metadata.gitHead, 'Host source head differs from its frozen contract');
  const managerPath = `.yarn/releases/yarn-${profile.manager}.cjs`;
  if (profile.id === 'core-angular22') {
    const cohort = sourceContract.cohorts?.[profile.cohort_source];
    assert.ok(cohort, 'Missing pinned Angular 22 cohort source');
    assert.equal(profile.manager_sha256, cohort.manager_sha256, 'Consumer cohort manager hash differs from its source');
    assert.equal(profile.manager_source_url, cohort.manager_source_url, 'Consumer cohort manager URL differs from its source');
    assert.equal(profile.lock_source_url, cohort.lock_source_url, 'Consumer cohort lock URL differs from its source');
    assert.equal(profile.lock_sha256, cohort.files?.['yarn.lock'], 'Consumer cohort lock hash differs from its source');
    assert.equal(profile.cohort_gitHead, cohort.gitHead, 'Consumer cohort source head differs from its pin');
    assert.equal(cohort.gitHead, sourceContract.sources['rpx-xui-approve-org'].gitHead, 'Synthetic Angular 22 host must pin the active AO source');
    assert.equal(profile.gitHead, metadata.gitHead, 'Synthetic Core profile must remain bound to the Core candidate');
  } else if (profile.id === 'mc-api-standalone') {
    assert.equal(profile.manager_sha256, sourceContract.harness.standalone_api_manager.sha256, 'Synthetic manager hash differs from evidence');
    assert.equal(profile.manager_source_url, sourceContract.harness.standalone_api_manager.url, 'Synthetic manager URL differs from evidence');
  } else {
    const sourceUrl = `https://raw.githubusercontent.com/${metadata.repository}/${metadata.gitHead}`;
    assert.equal(profile.manager_source_url, `${sourceUrl}/${managerPath}`, 'Host manager URL differs from source');
    assert.equal(profile.manager_sha256, metadata.files[managerPath], 'Host manager hash differs from source');
    assert.equal(profile.lock_source_url, `${sourceUrl}/yarn.lock`, 'Host lock URL differs from source');
    assert.equal(profile.lock_sha256, metadata.files['yarn.lock'], 'Host lock hash differs from source');
  }
  if (profile.id !== 'mc-api-standalone') {
    assert.match(profile.lock_sha256, /^[a-f0-9]{64}$/, 'Missing frozen host lock hash');
    assert.equal(semver.major(profile.locked_peer_versions['@angular/core']), 22, 'Active UI profile must use Angular 22');
    assert.ok(profile.actual_requirements['rpx-xui-translation'], 'Active UI profile must declare Translation');
  }
  const fields = new Set([...Object.keys(profile), ...Object.keys(source)]);
  for (const field of fields) {
    assert.deepEqual(profile[field], source[field], `Host ${field.replaceAll('_', ' ')} differs from source contract`);
  }
}

export function currentCoreProjection(manifest, library, ngPackage, config, lock, nodeWorkspace) {
  const names = Object.keys(manifest.devDependencies).filter((name) => name.startsWith('@angular/') || ['typescript', 'rxjs', 'zone.js', 'ng-packagr', 'govuk-frontend', 'prosemirror-commands', 'prosemirror-history', 'prosemirror-model', 'prosemirror-schema-list', 'prosemirror-state'].includes(name));
  const devCohort = Object.fromEntries(names.map((name) => [name, manifest.devDependencies[name]]));
  const lockedVersions = {};
  for (const [name, version] of Object.entries({ ...devCohort, ...library.dependencies })) {
    const descriptor = `${name}@${String(version).startsWith('patch:') ? version : `npm:${version}`}`;
    const exact = Object.entries(lock).filter(([key]) => key.split(', ').includes(descriptor));
    const candidates = exact.length ? exact : Object.entries(lock).filter(([key, row]) =>
      key.split(', ').some((part) => part.startsWith(`${name}@npm:`)) &&
      semver.valid(String(row.version)) && semver.satisfies(String(row.version), String(version))
    );
    const matches = new Set(candidates.map(([, row]) => String(row.version)));
    assert.equal(matches.size, 1, `Missing or ambiguous current core lock selection: ${descriptor}`);
    lockedVersions[name] = [...matches][0];
  }
  return { packageManager: manifest.packageManager, engine: manifest.engines, rootWorkspaces: manifest.workspaces ?? [], nodeWorkspace, devCohort, resolutions: manifest.resolutions ?? {}, overrides: manifest.overrides ?? {}, libraryPeerDependencies: library.peerDependencies, libraryPeerDependenciesMeta: library.peerDependenciesMeta ?? {}, libraryDependencies: library.dependencies, libraryResolutions: library.resolutions ?? {}, libraryOverrides: library.overrides ?? {}, ngPackage, yarnConfig: config, lockedVersions };
}

export function validateCurrentCore(actual, expected, prospective, dependencyLedger) {
  const { scope, ...projection } = expected;
  assert.ok(typeof scope === 'string' && scope.trim(), 'Missing current core scope');
  assert.deepEqual(actual, projection, 'Current core cohort differs from its contract');
  if (prospective) {
    for (const [name, version] of Object.entries(actual.libraryPeerDependencies)) {
      const selected = prospective.peerDependencies[name];
      assert.ok(selected === version || (typeof selected === 'string' && semver.valid(selected) && semver.satisfies(selected, version)), `Prospective peer differs from current core: ${name}`);
    }
    for (const [name, version] of Object.entries(actual.libraryDependencies)) {
      const selected = prospective.dependencies[name];
      const corePackageSelection = dependencyLedger?.modules.find((module) => module.name === name)?.corePackageSelection;
      const explicitlyPlanned = typeof selected === 'string' && semver.valid(selected) && selected === corePackageSelection;
      assert.ok(explicitlyPlanned || (typeof selected === 'string' && semver.valid(selected) && semver.validRange(String(version)) && semver.satisfies(selected, String(version))), `Prospective dependency differs from current core: ${name}`);
    }
  }
}

export function checkManagerBytes(bytes, expected) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, 'Frozen manager hash differs from source');
}

export async function hostLockBytes(profile, fetcher = fetch) {
  if (!profile.lock_source_url) return null;
  const response = await fetcher(profile.lock_source_url);
  assert.equal(response.ok, true, 'Missing frozen host lock');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'), profile.lock_sha256, 'Frozen host lock bytes changed');
  return bytes;
}

export function checkLockedTelemetry(lock, expected) {
  const versions = {};
  for (const [, descriptors, version] of lock.matchAll(/^"([^"\n]+)":\n  version: ([^\n]+)/gm)) {
    const name = descriptors.split(', ')[0].split('@npm:')[0];
    if (!name.startsWith('@opentelemetry/') && !name.startsWith('@azure/monitor') && !name.startsWith('@azure/opentelemetry')) continue;
    assert.ok(expected[name]?.includes(version), `Host telemetry lock drift: ${name}@${version}`);
    versions[name] ??= [];
    if (!versions[name].includes(version)) versions[name].push(version);
  }
  assert.deepEqual(versions['@opentelemetry/core']?.sort((left, right) => left.localeCompare(right)), expected['@opentelemetry/core'], 'Missing or changed OpenTelemetry core descriptors');
  return versions;
}

export function scratchInstallCommands(manager) {
  return {
    // CI defaults to immutable installs. Only the first pass may write the disposable host lock.
    initial: [manager, 'install', '--no-immutable', '--json'],
    replay: [manager, 'install', '--immutable', '--json']
  };
}

export function hostInstallSettings(profile, cacheFolder, globalFolder) {
  return { ...profile.install_settings, nodeLinker: 'node-modules', enableGlobalCache: false, cacheFolder, globalFolder, enableTelemetry: false };
}

export function hostManifest(manifest, profile, peerProviders = {}, includeCandidate = true, options = {}) {
  return {
    name: `compatibility-${profile.id}`, version: '0.0.0', private: true, type: 'module', packageManager: `yarn@${profile.manager}`,
    dependencies: { ...hostDependencies(manifest, profile, peerProviders, options), ...(includeCandidate ? { '@hmcts/rpx-xui-core-lib': 'file:./prospective.tgz' } : {}) },
    ...(Object.keys(profile.host_resolutions ?? {}).length ? { resolutions: profile.host_resolutions } : {}),
  };
}

export function validateReplacementArtifact(manifest) {
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.ok(manifest[field] === undefined || (manifest[field] && typeof manifest[field] === 'object' && !Array.isArray(manifest[field])),
      `Core replacement artifact ${field} must be a package map`);
  }
  for (const field of ['bundledDependencies', 'bundleDependencies']) {
    assert.ok(manifest[field] === undefined || (Array.isArray(manifest[field]) && manifest[field].every(name => typeof name === 'string')),
      `Core replacement artifact ${field} must be an array of package names`);
  }
  const declaredPackages = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
    ...(manifest.bundledDependencies ?? []),
    ...(manifest.bundleDependencies ?? []),
  ]);
  const retainedLegacyPackages = legacyLibraryPackages.filter(name => declaredPackages.has(name));
  assert.deepEqual(retainedLegacyPackages, [], 'Core replacement artifact must not depend on or peer-require the legacy libraries');
}

export function validateDecisions(decisions, expected) {
  assert.ok(Array.isArray(decisions), 'Decisions must be a collection');
  assert.match(expected.sourceSha, /^[a-f0-9]{40}$/, 'Missing expected source SHA');
  assert.match(expected.artifactSha256, /^[a-f0-9]{64}$/, 'Missing expected artifact hash');
  const requiredIds = ['pagination', 'translation', 'helmet', 'zone', 'editor', 'fsm-version', 'host-angular', 'ngrx-router-store', 'payment-metadata', 'viewer-metadata', 'node-types', 'moment-timezone', 'legacy-name-registry', 'mutable-div', 'marked'];
  const ids = new Set();
  for (const decision of decisions) {
    assert.ok(typeof decision.id === 'string' && decision.id.trim() && !ids.has(decision.id), 'Missing or duplicate decision id');
    assert.ok(requiredIds.includes(decision.id), `Unknown decision id: ${decision.id}`);
    ids.add(decision.id);
    for (const field of ['selection', 'conflict', 'required_proof']) {
      assert.ok(typeof decision[field] === 'string' && decision[field].trim(), `Missing decision ${field}: ${decision.id}`);
    }
    assert.ok(['accepted', 'blocked'].includes(decision.status), `Unknown decision status: ${decision.id}`);
    if (decision.status !== 'accepted') continue;
    for (const field of ['owner', 'reviewer', 'evidence', 'sourceSha', 'artifactSha256']) {
      assert.ok(typeof decision[field] === 'string' && decision[field].trim(), `Missing accepted decision ${field}: ${decision.id}`);
    }
    assert.equal(decision.sourceSha, expected.sourceSha, `Decision source mismatch: ${decision.id}`);
    assert.equal(decision.artifactSha256, expected.artifactSha256, `Decision artifact mismatch: ${decision.id}`);
  }
  assert.equal(ids.size, requiredIds.length, 'Missing required compatibility decisions');
}

export function validateReviews(decisions, reviews, expected) {
  validateDecisions(reviews, expected);
  for (const review of reviews) {
    const decision = decisions.find(entry => entry.id === review.id);
    const { owner, reviewer, evidence } = review;
    assert.ok(isDeepStrictEqual(review, { ...decision, status: 'accepted', owner, reviewer, evidence, ...expected }),
      `Approval must accept the exact tracked decision: ${review.id}`);
  }
}

async function releaseApprovals(path, decisions, expected) {
  const external = await realpath(path);
  assert.ok(!external.startsWith(root), 'Approval file must be outside the checkout');
  const results = join(root, 'test-results');
  const completion = JSON.parse(await readFile(join(results, 'lane-provenance/completion.json'), 'utf8'));
  const receipt = JSON.parse(await readFile(join(results, 'package.json'), 'utf8'));
  assert.ok(completion.schemaVersion === 1 && completion.scope === 'test:all' && completion.completed === true,
    'Missing full suite completion');
  assert.ok(receipt.schemaVersion === 1 && receipt.package?.sha256 === expected.artifactSha256, 'Tested artifact mismatch');
  assert.ok(completion.dirty === false && completion.sourceSha === expected.sourceSha, 'Full suite requires the clean candidate HEAD');
  assert.equal(completion.sourceSnapshot, sourceSnapshot(root), 'Full suite source snapshot differs from the checkout');
  assert.equal(receipt.package.dirty, false, 'Package receipt requires a clean checkout');
  for (const key of ['sourceSha', 'sourceSnapshot', 'runId', 'attempt', 'invocationId']) {
    assert.ok(typeof completion[key] === 'string' && completion[key].trim() && receipt.package[key] === completion[key],
      `Package receipt differs from suite completion: ${key}`);
  }
  const bytes = await readFile(external);
  validateReviews(decisions, JSON.parse(bytes.toString('utf8')), expected);
  return createHash('sha256').update(bytes).digest('hex');
}

export function checkProfileHostLocks(profiles) {
  for (const profile of profiles) {
    if (profile.id === 'mc-api-standalone') {
      assert.equal(profile.hostLockSource, null, 'Standalone API must not seed a UI lock');
      assert.equal(profile.hostLockSha256, null, 'Standalone API must not claim a seeded UI lock');
      assert.equal(profile.hostLockVerified, false, 'Standalone API has no independent source lock');
    } else {
      assert.ok(profile.hostLockSource, `${profile.id} missing frozen host lock URL`);
      assert.match(profile.hostLockSha256, /^[a-f0-9]{64}$/, `${profile.id} missing frozen host lock hash`);
      assert.equal(profile.hostLockVerified, true, `${profile.id} frozen host lock verification failed or skipped`);
    }
    if (profile.id === 'rpx-xui-webapp') {
      assert.equal(profile.lockedTelemetryVerified, true, `${profile.id} host telemetry lock check failed or skipped`);
    }
  }
}

export function checkMatrixReport(report) {
  assert.match(report.candidateSourceSha, /^[a-f0-9]{40}$/, 'Missing candidate source SHA');
  assert.equal(report.candidateWorktreeClean, true, 'Candidate source worktree was not clean');
  assert.match(report.artifactSha256, /^[a-f0-9]{64}$/, 'Missing candidate artifact hash');
  checkProfileInventory(report.profiles);
  checkProfileHostLocks(report.profiles);
  assert.equal(report.unresolvedDecisions.length, 0, 'Unresolved compatibility decision blocks support');
  assert.match(report.approvalsSha256, /^[a-f0-9]{64}$/, 'Missing reviewed approval file digest');
  for (const profile of report.profiles) {
    assert.ok(profile.baselineNativeStatus === 0 && profile.baselineImmutableNativeStatus === 0, `${profile.id} no-Core baseline install failed`);
    assert.ok(profile.nativeStatus === 0 && profile.immutableNativeStatus === 0 && profile.cleanInstall && profile.immutableInstall, `${profile.id} native peer/install acceptance failed`);
    assert.deepEqual(profile.newPeerDiagnostics, [], `${profile.id} adds peer diagnostics absent from its no-Core baseline`);
    const identityRequired = report.artifactMode === 'replacement' ? false : profile.id !== 'mc-api-standalone';
    assert.equal(profile.translationIdentityRequired, identityRequired, `${profile.id} must declare whether translation identity applies`);
    if (profile.translationIdentityRequired) assert.equal(profile.identity, true, `${profile.id} canonical identity probe failed or skipped`);
    else assert.equal(profile.identity, null, `${profile.id} has an unexpected translation identity result`);
    if (report.artifactMode === 'replacement') {
      assert.match(report.scope, /synthetic replacement dependency graph from frozen host snapshots/i, 'Replacement report must identify its synthetic scope');
      assert.match(report.scope, /live PR head\/base, app source build and runtime\/provider cutover are unverified/i, 'Replacement report must state that app and provider cutover are unverified');
      assert.ok(Array.isArray(profile.legacyPackagesInBaseline), `${profile.id} replacement report must record its baseline legacy packages`);
      assert.deepEqual(profile.legacyPackagesRemoved, profile.legacyPackagesInBaseline, `${profile.id} removed-package report must match the baseline declarations`);
      assert.deepEqual(profile.legacyPackagesStillPresent, [], `${profile.id} retains a legacy implementation package in its replacement manifest`);
      assert.equal(profile.corePackagePresent, true, `${profile.id} replacement manifest must include Core`);
      assert.equal(profile.translationIdentityStatus, 'not-run; prove imports and provider identity in the real app branch', `${profile.id} replacement must not imply app identity proof`);
    }
  }
}

export function matrixArtifactManifest(built, prospective, mode) {
  assert.ok(['current', 'prospective', 'replacement'].includes(mode), 'Unknown artifact mode');
  return mode === 'prospective' ? { ...built, ...prospective } : { ...built };
}

async function runMatrix(mode, candidatePath, approvalsPath) {
  const outputName = mode === 'prospective' ? 'compatibility' : `compatibility-${mode}`;
  const output = join(root, `test-results/${outputName}`);
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  const requiredNodeVersion = (await readFile(join(root, '.nvmrc'), 'utf8')).trim();
  assert.equal(process.versions.node, requiredNodeVersion, `Use Node ${requiredNodeVersion} from .nvmrc`);
  const manifest = await json('prospective-package.json');
  const ledger = await json('dependency-ledger.json');
  const profiles = await json('profiles.json');
  const decisions = await json('decisions.json');
  const peerProviders = await json('peer-providers.json');
  const sourceContract = await json('source-contract.json');
  const currentCore = await json('core-current-contract.json');
  validateManifest(manifest, ledger);
  const coreRoot = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const coreLibrary = JSON.parse(await readFile(join(root, 'projects/core-lib/package.json'), 'utf8'));
  const ngPackage = JSON.parse(await readFile(join(root, 'projects/core-lib/ng-package.json'), 'utf8'));
  const coreConfig = yaml.load(await readFile(join(root, '.yarnrc.yml'), 'utf8'));
  const coreLock = yaml.load(await readFile(join(root, 'yarn.lock'), 'utf8'));
  const nodeWorkspace = JSON.parse(await readFile(join(root, 'projects/core-lib/node/package.json'), 'utf8'));
  validateCurrentCore(currentCoreProjection(coreRoot, coreLibrary, ngPackage, coreConfig, coreLock, nodeWorkspace), currentCore, manifest, ledger);
  const scratch = await mkdtemp(join(tmpdir(), 'core-compatibility-'));
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH}` };
  for (const name of Object.keys(env)) if (name === 'NODE_PATH' || name === 'NODE_OPTIONS' || name.startsWith('YARN_')) delete env[name];
  env.YARN_IGNORE_PATH = '1';
  const scopes = {
    current: 'Current Core package added to frozen host dependency projections; not full migrated runtime or application adoption',
    prospective: 'Prospective Core package added to frozen host dependency projections; not full migrated runtime or application adoption',
    replacement: 'Synthetic replacement dependency graph from frozen host snapshots removes declared legacy library requirements and adds current Core bytes; live PR head/base, app source build and runtime/provider cutover are unverified',
  };
  const report = { schemaVersion: 1, status: 'running', artifactMode: mode, scope: scopes[mode], scratch, candidateSourceSha: '', candidateWorktreeClean: false, artifactSha256: '', approvalsSha256: null, profiles: [], unresolvedDecisions: decisions };
  async function command(name, args, cwd) {
    const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout: 6 * 60_000 });
    await writeFile(join(output, `${name}.log`), `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`);
    return result;
  }
  try {
    const matrix = constructProfiles(profiles, sourceContract);
    const candidate = join(scratch, 'prospective.tgz');
    const coreYarn = join(root, coreConfig.yarnPath);
    checkManagerBytes(await readFile(coreYarn), sourceContract.sources.core.files[coreConfig.yarnPath]);
    let artifactManifest;
    let candidateBytes;
    if (candidatePath) {
      candidateBytes = await readFile(candidatePath);
      artifactManifest = readArchiveMetadata(candidateBytes, candidatePath);
      for (const key of ['name', 'version', 'dependencies', 'peerDependencies', 'peerDependenciesMeta']) {
        assert.deepEqual(artifactManifest[key], coreLibrary[key], `Candidate archive differs from current Core: ${key}`);
      }
    } else {
      const staged = join(scratch, 'prospective-package');
      await cp(join(root, 'dist/core-lib'), staged, { recursive: true });
      const built = JSON.parse(await readFile(join(staged, 'package.json'), 'utf8'));
      artifactManifest = matrixArtifactManifest(built, manifest, mode);
      await writeFile(join(staged, 'package.json'), `${JSON.stringify(artifactManifest, null, 2)}\n`);
      await writeFile(join(staged, 'yarn.lock'), '');
      const packed = await command('pack-prospective', [coreYarn, 'pack', '--out', candidate], staged);
      assert.equal(packed.status, 0, 'Prospective artifact pack failed');
      candidateBytes = await readFile(candidate);
    }
    if (mode === 'replacement') validateReplacementArtifact(artifactManifest);
    // Every host receives the same bytes, even if the source path changes during the matrix.
    report.artifactSha256 = createHash('sha256').update(candidateBytes).digest('hex');
    const source = spawnSync('/usr/bin/git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
    assert.equal(source.status, 0, 'Cannot identify candidate source');
    report.candidateSourceSha = source.stdout.trim();
    const worktree = spawnSync('/usr/bin/git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
    assert.equal(worktree.status, 0, 'Cannot identify candidate worktree state');
    report.candidateWorktreeClean = worktree.stdout.trim() === '';
    const expected = { sourceSha: report.candidateSourceSha, artifactSha256: report.artifactSha256 };
    validateDecisions(decisions, expected);
    assert.ok(decisions.every(entry => entry.status === 'blocked'), 'Tracked compatibility decisions cannot grant release approval');
    if (approvalsPath) {
      assert.ok(report.candidateWorktreeClean, 'Release approvals require a clean checkout');
      report.approvalsSha256 = await releaseApprovals(approvalsPath, decisions, expected);
      report.unresolvedDecisions = [];
    }
    await writeFile(join(output, 'prospective.tgz'), candidateBytes);
    for (const name of ['prospective-package.json', 'profiles.json', 'decisions.json', 'peer-providers.json', 'source-contract.json', 'core-current-contract.json']) await cp(join(fixtures, name), join(output, name));
    const translationProbe = join(output, 'translation-identity.mjs');
    await cp(join(root, 'tests/fixtures/package/i18n-runtime.mjs'), translationProbe);
    async function runProfile(profile) {
      const { cwd, manager, baseline, baselineImmutable, baselineWarnings, baselineImmutableWarnings, hostLockVerified } = await prepareProfile();
      async function prepareProfile() {
        const cwd = join(scratch, profile.id);
        await mkdir(cwd, { recursive: true });
        const manager = profile.manager_source_url ? join(scratch, `yarn-${profile.manager}.cjs`) : coreYarn;
        if (profile.manager_source_url) {
          const response = await fetch(profile.manager_source_url);
          assert.equal(response.ok, true, `Missing frozen manager ${profile.id}`);
          const bytes = Buffer.from(await response.arrayBuffer());
          checkManagerBytes(bytes, profile.manager_sha256);
          await writeFile(manager, bytes);
        }
        const hostLock = await hostLockBytes(profile);

        const baselineCwd = join(scratch, `${profile.id}-baseline`);
        await mkdir(baselineCwd, { recursive: true });
        await writeFile(join(baselineCwd, 'package.json'), `${JSON.stringify(hostManifest(artifactManifest, profile, peerProviders, false), null, 2)}\n`);
        const yarnrc = Object.entries(hostInstallSettings(profile, join(root, 'test-results/compatibility-cache'), join(scratch, 'global'))).map(([key, value]) => `${key}: ${JSON.stringify(value)}\n`).join('');
        await writeFile(join(baselineCwd, '.yarnrc.yml'), yarnrc);
        if (hostLock) await writeFile(join(baselineCwd, 'yarn.lock'), hostLock);
        const baseline = await command(`${profile.id}-baseline-install`, scratchInstallCommands(manager).initial, baselineCwd);
        const baselineWarnings = `${baseline.stdout ?? ''}${baseline.stderr ?? ''}`;
        const baselineImmutable = baseline.status === 0 ? await command(`${profile.id}-baseline-immutable`, scratchInstallCommands(manager).replay, baselineCwd) : { status: null, stdout: '', stderr: '' };
        const baselineImmutableWarnings = `${baselineImmutable.stdout ?? ''}${baselineImmutable.stderr ?? ''}`;
        await cp(join(baselineCwd, 'package.json'), join(output, `${profile.id}-baseline-package.json`));
        if (await readFile(join(baselineCwd, 'yarn.lock')).then(() => true, () => false)) await cp(join(baselineCwd, 'yarn.lock'), join(output, `${profile.id}-baseline-yarn.lock`));

        await writeFile(join(cwd, 'package.json'), `${JSON.stringify(hostManifest(artifactManifest, profile, peerProviders, true, { removeLegacyLibraries: mode === 'replacement' }), null, 2)}\n`);
        await writeFile(join(cwd, '.yarnrc.yml'), yarnrc);
        await writeFile(join(cwd, 'prospective.tgz'), candidateBytes);
        if (hostLock) await writeFile(join(cwd, 'yarn.lock'), hostLock);
        const version = await command(`${profile.id}-manager`, [manager, '--version'], cwd);
        assert.equal(version.stdout.trim(), profile.manager);
        console.log(`Checking ${profile.id}: Yarn${profile.manager}`);
        return { cwd, manager, baseline, baselineImmutable, baselineWarnings, baselineImmutableWarnings, hostLockVerified: Boolean(hostLock) };
      }
      const started = Date.now();
      const installed = await command(`${profile.id}-install`, scratchInstallCommands(manager).initial, cwd);
      const translationIdentityRequired = mode === 'replacement' ? false : profile.id !== 'mc-api-standalone';
      const baselineHost = hostManifest(artifactManifest, profile, peerProviders, false);
      const candidateHost = hostManifest(artifactManifest, profile, peerProviders, true, { removeLegacyLibraries: mode === 'replacement' });
      const legacyPackagesInBaseline = mode === 'replacement' ? legacyLibraryPackages.filter(name => name in baselineHost.dependencies) : [];
      const legacyPackagesRemoved = mode === 'replacement' ? legacyLibraryPackages.filter(name => name in baselineHost.dependencies && !(name in candidateHost.dependencies)) : [];
      const legacyPackagesStillPresent = mode === 'replacement' ? legacyLibraryPackages.filter(name => name in candidateHost.dependencies) : [];
      if (mode === 'replacement') {
        assert.deepEqual(legacyPackagesStillPresent, [], `${profile.id} replacement manifest retains legacy libraries`);
        assert.ok('@hmcts/rpx-xui-core-lib' in candidateHost.dependencies, `${profile.id} replacement manifest must include Core`);
      }
      const row = {
        id: profile.id,
        manager: profile.manager,
        gitHead: profile.gitHead ?? null,
        cohortSource: profile.cohort_source ?? null,
        cohortGitHead: profile.cohort_gitHead ?? null,
        hostResolutionCount: Object.keys(profile.host_resolutions ?? {}).length,
        hostResolutionSource: profile.source_contract ?? null,
        hostLockSource: profile.lock_source_url ?? null,
        hostLockSha256: profile.lock_sha256 ?? null,
        hostLockVerified,
        lockedTelemetryVerified: null,
        baselineNativeStatus: baseline.status,
        baselineImmutableNativeStatus: baselineImmutable.status,
        baselinePeerDiagnostics: peerDiagnostics(baselineWarnings),
        nativeStatus: installed.status,
        immutableNativeStatus: null,
        elapsedMs: Date.now() - started,
        candidatePeerDiagnostics: peerDiagnostics(`${installed.stdout ?? ''}${installed.stderr ?? ''}`),
        newPeerDiagnostics: [],
        cleanInstall: false,
        immutableInstall: false,
        translationIdentityRequired,
        identity: translationIdentityRequired ? false : null,
        translationIdentityStatus: mode === 'replacement' ? 'not-run; prove imports and provider identity in the real app branch' : translationIdentityRequired ? 'pending synthetic probe' : 'not applicable to MC API install projection',
        corePackagePresent: mode === 'replacement' ? '@hmcts/rpx-xui-core-lib' in candidateHost.dependencies : null,
        legacyPackagesInBaseline,
        legacyPackagesRemoved,
        legacyPackagesStillPresent,
        issues: [],
      };
      if (baseline.status !== 0 || baselineImmutable.status !== 0) row.issues.push('No-Core source-host baseline did not install immutably');
      try {
        row.newPeerDiagnostics = newPeerDiagnostics(`${installed.stdout ?? ''}${installed.stderr ?? ''}`, baselineWarnings);
        assert.deepEqual(row.newPeerDiagnostics, [], 'Candidate adds peer diagnostics not present in the no-Core baseline');
        checkInstallResult(baseline);
        checkInstallResult(installed);
        row.cleanInstall = true;
      } catch (error) { row.issues.push(error.message); }
      await verifyInstalled();
      async function verifyInstalled() {
        if (installed.status === 0) {
          await cp(join(cwd, 'package.json'), join(output, `${profile.id}-package.json`));
          await command(`${profile.id}-peer-requirements`, [manager, 'explain', 'peer-requirements'], cwd);
          const lock = await readFile(join(cwd, 'yarn.lock'));
          await writeFile(join(output, `${profile.id}-yarn.lock`), lock);
          const expectedTelemetry = sourceContract.locked_telemetry_versions[profile.id];
          await verifyTelemetry();
          async function verifyTelemetry() {
            if (expectedTelemetry) {
              try {
                const versions = checkLockedTelemetry(lock.toString('utf8'), expectedTelemetry);
                await writeFile(join(output, `${profile.id}-telemetry-versions.json`), `${JSON.stringify(versions, null, 2)}\n`);
                row.lockedTelemetryVerified = true;
              } catch (error) { row.lockedTelemetryVerified = false; row.cleanInstall = false; row.issues.push(error.message); }
            }
          }
          const immutable = await command(`${profile.id}-immutable`, scratchInstallCommands(manager).replay, cwd);
          row.immutableNativeStatus = immutable.status;
          try {
            checkInstallResult(baselineImmutable);
            checkInstallResult(immutable);
            const immutableNewPeerDiagnostics = newPeerDiagnostics(`${immutable.stdout ?? ''}${immutable.stderr ?? ''}`, baselineImmutableWarnings);
            assert.deepEqual(immutableNewPeerDiagnostics, [], 'Immutable candidate adds peer diagnostics not present in the no-Core baseline');
            row.immutableInstall = true;
          } catch (error) { row.issues.push(error.message); }
          assert.deepEqual(await readFile(join(cwd, 'yarn.lock')), lock);
          if (translationIdentityRequired) {
            await cp(translationProbe, join(cwd, 'translation-identity.mjs'));
            const identity = await command(`${profile.id}-identity`, ['translation-identity.mjs'], cwd);
            row.identity = identity.status === 0;
            row.translationIdentityStatus = identity.status === 0 ? 'passed synthetic legacy/core facade identity probe' : 'failed synthetic legacy/core facade identity probe';
            if (!row.identity) row.issues.push(`Published legacy/core import or identity probe failed; inspect ${profile.id}-identity.log before accepting a registry counterpart or direct cutover`);
          }
        }
      }
      report.profiles.push(row);
      console.log(`${profile.id}: clean=${row.cleanInstall}, immutable=${row.immutableInstall}, canonicalIdentity=${row.identity}`);
    }
    // Host installs share local resources; keep them sequential.
    await matrix.reduce(async (previous, profile) => {
      await previous;
      await runProfile(profile);
    }, Promise.resolve());
    try { checkMatrixReport(report); report.status = 'passed'; } catch { report.status = 'blocked'; process.exitCode = 1; }
  } finally {
    if (report.status === 'running') report.status = 'failed';
    await writeFile(join(output, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Retained compatibility evidence: ${output}; scratch: ${scratch}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [mode, candidateFlag, candidate, approvalsFlag, approvals] = args;
  const validPath = value => value?.trim() && !value.startsWith('--');
  const artifactMode = mode === '--current' ? 'current' : mode === '--replacement' ? 'replacement' : null;
  const current = artifactMode && (args.length === 1 || (candidateFlag === '--candidate' && validPath(candidate)
    && (args.length === 3 || (args.length === 5 && approvalsFlag === '--approvals' && validPath(approvals)))));
  if (args.length && !current) {
    console.error('Usage: check-compatibility.mjs [--current|--replacement [--candidate ARCHIVE.tgz [--approvals FILE.json]]]');
    process.exitCode = 1;
  } else {
    try { await runMatrix(artifactMode ?? 'prospective', candidate, approvals); }
    catch (error) { console.error(error); process.exitCode = 1; }
  }
}
