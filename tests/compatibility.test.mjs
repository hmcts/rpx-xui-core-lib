import assert from 'node:assert/strict';
import yaml from 'js-yaml';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import * as compatibility from '../scripts/check-compatibility.mjs';
import { sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifySourceHashes } from './fixtures/compatibility/verify-source-contract.mjs';
import * as sourceVerification from './fixtures/compatibility/verify-source-contract.mjs';
import { verifyFirstAlphaApprovalEnvironments, verifyPublishEnvironment } from '../scripts/verify-npm-publish-environment.mjs';
import { createHash } from 'node:crypto';
import { bodyParserRange, checkNodeHttpDependencies, expressMinimum } from './package/node-http-dependencies.mjs';
import { checkInstallResult, validateManifest, hostDependencies, checkMatrixReport, validateHostProfile, hostManifest, hostInstallSettings, hostLockBytes, checkLockedTelemetry, newPeerDiagnostics } from '../scripts/check-compatibility.mjs';

const require = createRequire(import.meta.url);
const semver = require('semver');
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/compatibility/${name}`, import.meta.url), 'utf8'));
const manifest = fixture('prospective-package.json');
const ledger = fixture('dependency-ledger.json');

test('the release candidate declares its proposed prerelease and Angular 22 peer ranges without claiming install compatibility', () => {
  const core = require('../projects/core-lib/package.json');
  assert.equal(core.name, '@hmcts/rpx-xui-core-lib');
  assert.equal(core.version, '0.1.0-alpha.1');
  assert.equal(Object.hasOwn(core, 'private'), false);
  assert.deepEqual(core.publishConfig, {
    access: 'public',
    registry: 'https://registry.npmjs.org/',
    tag: 'next'
  });

  const angularPeerRanges = {
    '@angular/common': ['^22.3.0', '20.3.35', '22.3.0'],
    '@angular/core': ['^22.3.0', '20.3.35', '22.3.0'],
    '@angular/forms': ['^22.3.0', '20.3.35', '22.3.0'],
    '@angular/platform-browser': ['^22.3.0', '20.3.35', '22.3.0'],
    '@angular/router': ['^22.3.0', '20.3.35', '22.3.0'],
    '@angular/material': ['~22.3.0', '20.2.14', '22.3.0'],
    '@angular/cdk': ['~22.3.0', '20.2.14', '22.3.0'],
    '@angular/material-moment-adapter': ['~22.3.0', '20.2.14', '22.3.0']
  };
  for (const [name, [range, angular20, angular22]] of Object.entries(angularPeerRanges)) {
    assert.equal(core.peerDependencies[name], range, `${name} must declare the proposed peer range`);
    assert.equal(semver.satisfies(angular20, range), false, `${name} must reject the prior cohort`);
    assert.ok(semver.satisfies(angular22, range), `${name} declared ranges must accept ${angular22}`);
    assert.ok(!semver.satisfies('21.0.0', range), `${name} must not imply unselected Angular 21 support`);
  }
  assert.equal(core.peerDependencies['ngx-editor'], '19.1.1');
  assert.ok(semver.satisfies('19.1.1', core.peerDependencies['ngx-editor']));
  assert.equal(core.peerDependencies['ngx-markdown'], '^22.1.1');
  assert.equal(semver.satisfies('20.1.0', core.peerDependencies['ngx-markdown']), false);
  assert.ok(semver.satisfies('22.1.1', core.peerDependencies['ngx-markdown']));
});

test('the proposed Translation facade peer range accepts current and prerelease Core versions', () => {
  const counterpart = fixture('translation-counterpart.json');
  assert.equal(counterpart.corePeerRange, '0.0.0 || ^0.1.0-alpha.1');
  assert.equal(counterpart.status.includes('unmerged and unpublished'), true);
  assert.ok(semver.satisfies('0.0.0', counterpart.corePeerRange));
  assert.ok(semver.satisfies('0.1.0-alpha.1', counterpart.corePeerRange));
  assert.ok(!semver.satisfies('0.2.0', counterpart.corePeerRange));
});

test('npm OIDC publication waits for the full verification gate and names its GitHub environment', () => {
  const workflow = yaml.load(readFileSync(new URL('../.github/workflows/publish-core-npm.yml', import.meta.url), 'utf8'));
  const releaseDocs = readFileSync(new URL('../docs/package-release.md', import.meta.url), 'utf8');
  assert.deepEqual(workflow.on.release.types, ['published']);
  assert.match(workflow.jobs['verify-release'].if, /release\.prerelease/);
  assert.deepEqual(workflow.jobs.publish.needs,
    ['verify-release', 'approve_core_alpha', 'approve_security_alpha', 'approve_translation_alpha']);
  for (const [job, environment] of [['approve_core_alpha', 'core-alpha-approval'],
    ['approve_security_alpha', 'security-alpha-approval'], ['approve_translation_alpha', 'translation-alpha-approval']]) {
    assert.equal(workflow.jobs[job].environment, environment);
    assert.equal(workflow.jobs[job].needs, 'verify-release');
    assert.equal(workflow.jobs[job].permissions['id-token'], undefined);
    assert.match(workflow.jobs.publish.if, new RegExp(`needs\\.${job}\\.result == 'success'`));
  }
  assert.equal(workflow.jobs.publish.environment.name, 'npm-publish');
  assert.equal(workflow.jobs.publish.permissions['id-token'], 'write');
  assert.equal(workflow.jobs.publish.permissions.actions, 'read');
  assert.equal(workflow.jobs['verify-release'].permissions.actions, 'read');
  assert.equal(workflow.permissions.actions, undefined);
  const verification = workflow.jobs['verify-release'];
  const ci = yaml.load(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  assert.match(verification.container.image, /^mcr\.microsoft\.com\/playwright:.*@sha256:[0-9a-f]{64}$/);
  assert.equal(verification.container.image, ci.jobs.build.container.image);
  assert.equal(verification.defaults.run.shell, 'bash');
  const verifySteps = verification.steps;
  const checkout = verifySteps.findIndex(step => step.uses?.startsWith('actions/checkout@'));
  const trustCheckout = verifySteps.findIndex(step => step.run === 'git config --global --add safe.directory "$GITHUB_WORKSPACE"');
  const verifyTag = verifySteps.findIndex(step => step.id === 'release-source');
  assert.ok(checkout >= 0 && checkout < trustCheckout && trustCheckout < verifyTag);
  const installPython = verifySteps.findIndex(step => step.run?.includes('apt-get install -y --no-install-recommends python3'));
  const fullSuite = verifySteps.findIndex(step => step.run?.includes('test:all'));
  assert.ok(installPython >= 0 && installPython < fullSuite);
  const verifyCommands = verifySteps.map((step) => step.run ?? '').join('\n');
  assert.match(verifyCommands, /verify-npm-publish-environment\.mjs/);
  assert.match(verifyCommands, /verify-npm-publish-environment\.mjs --first-alpha/);
  const publishSteps = workflow.jobs.publish.steps;
  const publishEnvironmentCheck = publishSteps.findIndex((step) => step.name?.includes('Recheck protected npm publication environment'));
  const publishAction = publishSteps.findIndex((step) => step.name === 'Publish prerelease using OIDC provenance');
  assert.ok(publishEnvironmentCheck >= 0 && publishEnvironmentCheck < publishAction);
  assert.match(publishSteps[publishEnvironmentCheck].run, /verify-npm-publish-environment\.mjs/);
  assert.match(publishSteps[publishEnvironmentCheck].run, /verify-npm-publish-environment\.mjs --first-alpha/);
  assert.match(verifyCommands, /CORE_NPM_PUBLISH_ENABLED/);
  assert.match(verifyCommands, /test:all/);
  assert.match(verifyCommands, /check-compatibility\.mjs --current/);
  assert.match(verifyCommands, /npm audit/);
  assert.match(releaseDocs, /A missing `CORE_NPM_PUBLISH_ENABLED` stops the release-verification job/);
  assert.match(releaseDocs, /A missing GitHub environment does not provide an approval gate/);
  assert.match(releaseDocs, /XUI Admins and ExUI team as eligible required reviewers/);
  assert.match(releaseDocs, /administrator bypass disabled/);
  assert.match(releaseDocs, /One listed reviewer\/team approval is sufficient/);
  assert.match(releaseDocs, /E404/);
  assert.match(releaseDocs, /does not prove that the name is unclaimed/);
  assert.match(releaseDocs, /verify the package state and scope ownership/);
  const publishCommands = workflow.jobs.publish.steps.map((step) => step.run ?? '').join('\n');
  assert.match(publishCommands, /sha256sum --check/);
  assert.match(publishCommands, /unset NODE_AUTH_TOKEN/);
  assert.match(publishCommands, /npm install --global --ignore-scripts --no-audit --no-fund npm@11\.21\.2/);
  assert.match(publishCommands, /test \"\$\(npm --version\)\" = \"11\.21\.2\"/);
  assert.match(publishCommands, /npm publish .*--provenance/);
});

test('release staging requires the passed matrix for the same source, package and review file', context => {
  const workflow = yaml.load(readFileSync(new URL('../.github/workflows/publish-core-npm.yml', import.meta.url), 'utf8'));
  const steps = workflow.jobs['verify-release'].steps;
  const verification = steps.find(step => step.run?.includes('check-compatibility.mjs'));
  assert.equal(verification.env.CORE_COMPATIBILITY_APPROVALS, '${{ vars.CORE_COMPATIBILITY_APPROVALS }}');
  assert.match(verification.run, /printf '%s' "\$CORE_COMPATIBILITY_APPROVALS" > "\$RUNNER_TEMP\/core-approvals.json"/);
  assert.match(verification.run, /check-compatibility\.mjs --current --candidate test-results\/package-evidence\/candidate\.tgz --approvals "\$RUNNER_TEMP\/core-approvals.json"/);
  const stage = steps.find(step => step.run?.includes('sha256sum core-lib-release.tgz'));
  assert.ok(steps.indexOf(verification) > steps.findIndex(step => step.run?.includes('test:all')));
  assert.ok(steps.indexOf(stage) > steps.indexOf(verification));
  const script = stage.run.match(/node - "\$RUNNER_TEMP\/core-lib-release.tgz" "\$review_record" <<'NODE'\n([\s\S]*?)\nNODE/);
  assert.ok(script, 'Release digest verification must run before staging');
  const cwd = mkdtempSync(join(tmpdir(), 'release-stage-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  const output = join(cwd, 'test-results/compatibility-current');
  mkdirSync(output, { recursive: true });
  const digest = data => createHash('sha256').update(data).digest('hex');
  writeFileSync(join(cwd, 'candidate.tgz'), 'fixture');
  writeFileSync(join(cwd, 'reviews.json'), '[]');
  const report = { status: 'passed', candidateSourceSha: 'c'.repeat(40), artifactSha256: digest('fixture'), approvalsSha256: digest('[]') };
  const profile = { id: 'core', cleanInstall: true, immutableInstall: true, identity: true };
  report.profiles = [{ ...profile, details: 'private diagnostics' }];
  const provenance = join(cwd, 'test-results/lane-provenance');
  mkdirSync(provenance);
  const suite = { sourceSha: report.candidateSourceSha, runId: '71', attempt: '2', invocationId: 'invocation', sourceSnapshot: 'a'.repeat(64) };
  const verify = (change, suiteChange = {}) => {
    writeFileSync(join(provenance, 'completion.json'), JSON.stringify({ ...suite, completed: true, ...suiteChange }));
    writeFileSync(join(output, 'report.json'), JSON.stringify({ ...report, ...change }));
    return spawnSync(process.execPath, ['-', 'candidate.tgz', 'reviews.json'], {
      cwd, input: script[1], env: { ...process.env, RELEASE_VERIFICATION_MODE: 'strict', RUNNER_TEMP: cwd, GITHUB_SHA: report.candidateSourceSha,
        GITHUB_RUN_ID: suite.runId, GITHUB_RUN_ATTEMPT: suite.attempt }
    }).status;
  };
  assert.equal(verify({}), 0);
  const receipt = JSON.parse(readFileSync(join(cwd, 'core-lib-verification.json'), 'utf8'));
  assert.deepEqual(receipt, { ...suite, artifactSha256: report.artifactSha256, approvalsSha256: report.approvalsSha256,
    status: 'passed', matrixStatus: 'passed', profiles: [profile] });
  const upload = steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.match(upload.with.path, /core-lib-verification\.json/);
  assert.doesNotMatch(upload.with.path, /core-approvals/);
  for (const change of [{ runId: '72' }, { attempt: '1' }, { completed: false }, { sourceSha: 'd'.repeat(40) }]) {
    assert.equal(verify({}, change), 1);
  }
  for (const change of [{ status: 'blocked' }, { candidateSourceSha: 'd'.repeat(40) }, { artifactSha256: digest('other') }, { approvalsSha256: digest('changed') }]) {
    assert.equal(verify(change), 1);
  }

  writeFileSync(join(cwd, 'bootstrap-record.json'), 'requested');
  const recordSha256 = digest('requested');
  const bootstrap = { status: 'passed', mode: 'first-alpha-bootstrap', ...suite,
    artifactSha256: report.artifactSha256, recordSha256, matrixStatus: 'blocked' };
  writeFileSync(join(cwd, 'test-results/first-alpha-bootstrap.json'), JSON.stringify(bootstrap));
  const verifyBootstrap = (change = {}) => {
    writeFileSync(join(provenance, 'completion.json'), JSON.stringify({ ...suite, completed: true }));
    writeFileSync(join(output, 'report.json'), JSON.stringify({ ...report, status: 'blocked', ...change }));
    return spawnSync(process.execPath, ['-', 'candidate.tgz', 'bootstrap-record.json'], {
      cwd, input: script[1], env: { ...process.env, RELEASE_VERIFICATION_MODE: 'first-alpha-bootstrap',
        RUNNER_TEMP: cwd, GITHUB_SHA: report.candidateSourceSha,
        GITHUB_RUN_ID: suite.runId, GITHUB_RUN_ATTEMPT: suite.attempt }
    }).status;
  };
  assert.equal(verifyBootstrap(), 0);
  const bootstrapReceipt = JSON.parse(readFileSync(join(cwd, 'core-lib-verification.json'), 'utf8'));
  assert.equal(bootstrapReceipt.recordSha256, recordSha256);
  assert.equal(bootstrapReceipt.approvalsSha256, undefined);
  assert.equal(bootstrapReceipt.status, 'first-alpha-bootstrap');
  assert.equal(bootstrapReceipt.matrixStatus, 'blocked');
  assert.equal(verifyBootstrap({ status: 'passed' }), 1);
  writeFileSync(join(cwd, 'bootstrap-record.json'), 'changed');
  assert.equal(verifyBootstrap(), 1);
});

test('publish environment verification configures both eligible reviewer teams and the exact tag policy', async () => {
  const environment = {
    name: 'npm-publish',
    can_admins_bypass: false,
    protection_rules: [{
      type: 'required_reviewers',
      prevent_self_review: true,
      reviewers: [
        { type: 'Team', reviewer: { id: 3534647 } },
        { type: 'Team', reviewer: { id: 16408344 } }
      ]
    }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
  };
  const policies = { branch_policies: [{ name: 'v*', type: 'tag' }] };
  const requests = [];
  const result = await verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib',
    token: 'test-token',
    apiUrl: 'https://api.github.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, status: 200, json: async () => requests.length === 1 ? environment : policies };
    }
  });
  assert.deepEqual(result, { environment: 'npm-publish', configuredTeamsVerified: true, administratorBypassDisabled: true, tagPolicy: 'v*' });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].options.headers.Authorization, 'Bearer test-token');
});

test('first-alpha approvals require three distinct protected owner environments', async () => {
  const teams = new Map([
    ['core-alpha-approval', 3534647], ['security-alpha-approval', 3328044],
    ['translation-alpha-approval', 16408344]
  ]);
  const options = (change = {}) => ({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async (url) => {
      const name = [...teams.keys()].find(value => url.includes(`/environments/${value}`));
      const environment = { name, can_admins_bypass: false,
        protection_rules: [{ type: 'required_reviewers', prevent_self_review: true,
          reviewers: [{ type: 'Team', reviewer: { id: teams.get(name) } }] }],
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
      Object.assign(environment, change[name] ?? {});
      return { ok: true, status: 200, json: async () => url.endsWith('deployment-branch-policies')
        ? { branch_policies: [{ name: 'v*', type: 'tag' }] } : environment };
    }
  });
  const result = await verifyFirstAlphaApprovalEnvironments(options());
  assert.deepEqual(result.map(value => value.environment), [...teams.keys()]);
  await assert.rejects(verifyFirstAlphaApprovalEnvironments(options({ 'security-alpha-approval': { can_admins_bypass: true } })), /administrator bypass/);
  await assert.rejects(verifyFirstAlphaApprovalEnvironments(options({ 'translation-alpha-approval': {
    protection_rules: [{ type: 'required_reviewers', prevent_self_review: true,
      reviewers: [{ type: 'Team', reviewer: { id: 3534647 } }] }]
  } })), /required reviewer team 16408344/);
  await assert.rejects(verifyFirstAlphaApprovalEnvironments(options({ 'core-alpha-approval': {
    protection_rules: [{ type: 'required_reviewers', prevent_self_review: true,
      reviewers: [{ type: 'Team', reviewer: { id: 3534647 } }, { type: 'Team', reviewer: { id: 16408344 } }] }]
  } })), /exactly one owner-team/);
});

test('publish environment verification rejects missing reviewer protection', async () => {
  const environment = { name: 'npm-publish', can_admins_bypass: false, protection_rules: [], deployment_branch_policy: { custom_branch_policies: true } };
  await assert.rejects(verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => environment })
  }), /required reviewer protection/);
});

test('publish environment verification rejects administrator bypass or missing bypass evidence', async () => {
  for (const canAdminsBypass of [true, undefined]) {
    const environment = { name: 'npm-publish', ...(canAdminsBypass === undefined ? {} : { can_admins_bypass: canAdminsBypass }) };
    await assert.rejects(verifyPublishEnvironment({
      repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => environment })
    }), /administrator bypass is enabled or could not be verified/);
  }
});

test('publish environment verification rejects a missing required team', async () => {
  const environment = {
    name: 'npm-publish',
    can_admins_bypass: false,
    protection_rules: [{
      type: 'required_reviewers',
      prevent_self_review: true,
      reviewers: [{ type: 'Team', reviewer: { id: 3534647 } }]
    }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
  };
  await assert.rejects(verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => environment })
  }), /required reviewer team 16408344 is missing/);
});

test('publish environment verification rejects a branch policy in place of a tag policy', async () => {
  const environment = {
    name: 'npm-publish',
    can_admins_bypass: false,
    protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [
      { type: 'Team', reviewer: { id: 3534647 } }, { type: 'Team', reviewer: { id: 16408344 } }
    ] }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
  };
  const policies = { branch_policies: [{ name: 'v*', type: 'branch' }] };
  let calls = 0;
  await assert.rejects(verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ++calls === 1 ? environment : policies })
  }), /exactly one v\* tag policy/);
});

test('publish environment verification rejects extra deployment policies', async () => {
  const environment = {
    name: 'npm-publish',
    can_admins_bypass: false,
    protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [
      { type: 'Team', reviewer: { id: 3534647 } }, { type: 'Team', reviewer: { id: 16408344 } }
    ] }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
  };
  const policies = { branch_policies: [{ name: 'v*', type: 'tag' }, { name: '*', type: 'branch' }] };
  let calls = 0;
  await assert.rejects(verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ++calls === 1 ? environment : policies })
  }), /exactly one v\* tag policy/);
});

test('publish environment verification fails closed on API authorization or lookup errors', async () => {
  await assert.rejects(verifyPublishEnvironment({
    repository: 'hmcts/rpx-xui-core-lib', token: 'test-token', apiUrl: 'https://api.github.test',
    fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) })
  }), /HTTP 404/);
});

test('Core Node metadata and the packed consumer use the current Express minimum', () => {
  const core = require('../projects/core-lib/package.json');
  const nodeWorkspace = require('../projects/core-lib/node/package.json');
  assert.equal(core.dependencies.axios, '^1.21.1');
  assert.equal(core.dependencies.joi, '^18.3.2');
  assert.equal(nodeWorkspace.devDependencies.axios, core.dependencies.axios);
  assert.equal(nodeWorkspace.devDependencies.joi, core.dependencies.joi);
  assert.equal(core.peerDependencies.express, `^${expressMinimum}`);
  assert.equal(core.peerDependenciesMeta.express.optional, true);
  assert.equal(nodeWorkspace.devDependencies.express, core.peerDependencies.express);
  assert.equal(manifest.dependencies.axios, '1.21.1');
  assert.equal(manifest.dependencies.joi, '18.3.2');
});

test('the packed Node server cohort exercises the advertised Express minimum', () => {
  const consumer = require('./fixtures/package/package.json');
  assert.equal(consumer.dependencies.express, expressMinimum);
});

test('the installed Core Node workspace resolves the parser dependency floors from Express', (t) => {
  const fromWorkspace = createRequire(new URL('../projects/core-lib/node/package.json', import.meta.url));
  t.diagnostic(JSON.stringify(checkNodeHttpDependencies(fromWorkspace)));
});

test('the Core Yarn resolution targets the selected Express locator and applies to its body-parser edge', () => {
  const root = require('../package.json');
  const nodeWorkspace = require('../projects/core-lib/node/package.json');
  const lock = yaml.load(readFileSync(new URL('../yarn.lock', import.meta.url), 'utf8'));
  const descriptor = `express@npm:${nodeWorkspace.devDependencies.express}`;
  const express = Object.entries(lock).find(([key]) => key.split(', ').includes(descriptor))?.[1];
  assert.ok(express?.resolution, `Missing Express lock selection for ${descriptor}`);
  const locator = `${express.resolution}/body-parser`;
  assert.equal(root.resolutions[locator], bodyParserRange, `Missing root resolution for ${locator}`);
  // Yarn retains the package's declared dependency in the Express record. The override changes the selected descriptor.
  const parserDescriptor = `body-parser@npm:${bodyParserRange}`;
  assert.ok(Object.keys(lock).some(key => key.split(', ').includes(parserDescriptor)),
    `Missing effective Express body-parser descriptor ${parserDescriptor}`);
});

test('the locked engine.io-client and Vitest browser locators resolve the scoped ws version', () => {
  const root = require('../package.json');
  const lock = yaml.load(readFileSync(new URL('../yarn.lock', import.meta.url), 'utf8'));
  const parents = [
    ['engine.io-client', 'engine.io-client@npm:~6.6.1', 'engine.io-client@npm:6.6.8'],
    ['@vitest/browser', '@vitest/browser@npm:4.1.12', '@vitest/browser@npm:4.1.12'],
  ];
  for (const [name, descriptor, locator] of parents) {
    const selection = lock[descriptor];
    assert.equal(selection?.resolution, locator, `Unexpected locked ${name} selection`);
    assert.equal(root.resolutions[`${locator}/ws`], '8.23.4');
    assert.equal(require(`${name}/package.json`).version, selection.version);
    const parent = createRequire(require.resolve(`${name}/package.json`));
    assert.equal(parent('ws/package.json').version, '8.23.4');
  }
  const ws = Object.entries(lock).find(([key]) => key.split(', ').includes('ws@npm:8.23.4'))?.[1];
  assert.equal(ws?.resolution, 'ws@npm:8.23.4', 'Missing patched ws lock entry');
});

test('current core projection resolves a Yarn patched package without changing its locked version', () => {
  const patch = 'patch:@angular/build@npm%3A20.3.43#~/.yarn/patches/build.patch';
  const projection = compatibility.currentCoreProjection(
    { devDependencies: { '@angular/build': patch } },
    { dependencies: {}, peerDependencies: {} },
    {}, {},
    { [`@angular/build@${patch}`]: { version: '20.3.43' } },
    {}
  );
  assert.equal(projection.devCohort['@angular/build'], patch);
  assert.equal(projection.lockedVersions['@angular/build'], '20.3.43');
});

test('current core projection resolves a dual major library dependency from one locked provider', () => {
  const projection = compatibility.currentCoreProjection(
    { devDependencies: { marked: '18.4.4' } },
    { dependencies: { marked: '^16.4.2 || ^18.4.4' }, peerDependencies: {} },
    {}, {}, { 'marked@npm:18.4.4': { version: '18.4.4' } }, {}
  );
  assert.equal(projection.lockedVersions.marked, '18.4.4');
  assert.equal(projection.libraryDependencies.marked, '^16.4.2 || ^18.4.4');
});

test('the current Core projection keeps local ProseMirror selections when the library declares peers', () => {
  const dependencies = {
    'prosemirror-commands': '1.7.2',
    'prosemirror-history': '1.5.3',
    'prosemirror-model': '1.25.13',
    'prosemirror-schema-list': '1.6.1',
    'prosemirror-state': '1.4.4'
  };
  const lock = Object.fromEntries(Object.entries(dependencies).map(([name, version]) => [`${name}@npm:${version}`, { version }]));
  const projection = compatibility.currentCoreProjection({ devDependencies: dependencies }, { dependencies: {}, peerDependencies: {} }, {}, {}, lock, {});
  assert.deepEqual(projection.devCohort, dependencies);
  assert.deepEqual(projection.lockedVersions, dependencies);
});

test('source identity cannot execute a Git replacement from PATH', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'core-untrusted-git-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const marker = join(directory, 'executed');
  writeFileSync(join(directory, 'git'), '#!/bin/sh\nprintf called > "$POISON_MARKER"\nprintf "poisoned\\n"\n', { mode: 0o755 });
  const root = fileURLToPath(new URL('../', import.meta.url));
  const module = new URL('../scripts/evidence-identity.mjs', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `import { currentIdentity } from ${JSON.stringify(module)}; console.log(JSON.stringify(currentIdentity(process.cwd())));`], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, PATH: directory, POISON_MARKER: marker, GITHUB_SHA: '', GITHUB_RUN_ID: '', GITHUB_RUN_ATTEMPT: '' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(marker), false, 'A caller-controlled Git executable was run');
  const actual = spawnSync('/usr/bin/git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  assert.equal(actual.status, 0, actual.stderr);
  assert.equal(JSON.parse(result.stdout).sourceSha, actual.stdout.trim());
});

test('source projections retain canonical UTF-16 dependency ordering', () => {
  const names = ['é-package', 'package-2', '.dot-package', 'Z-package', 'package-10', 'a-package'];
  const requested = Object.fromEntries(names.map(name => [name, '1.0.0']));
  const dependencies = { ...requested, '@angular-devkit/build-angular': '20.3.35', '@angular/cli': '20.3.35', '@angular/compiler': '20.3.35', '@angular/compiler-cli': '20.3.35', typescript: '5.9.3' };
  const projection = sourceVerification.deriveConsumerProjection({
    id: 'rpx-xui-manage-organisations', sha: 'source', manifest: { dependencies },
    lock: Object.fromEntries(Object.entries(dependencies).map(([name, version]) => [`${name}@npm:${version}`, { version }])),
    config: { yarnPath: '.yarn/releases/yarn-4.19.0.cjs' },
    angular: { projects: { host: { architect: { build: { builder: '@angular-devkit/build-angular:application' } } } } },
    prospective: { dependencies: requested, peerDependencies: {} }, providers: {},
    managerBytes: Buffer.from('manager'), lockBytes: Buffer.from('lock')
  });
  assert.deepEqual(Object.keys(projection.actual_requirements), ['.dot-package', 'Z-package', 'a-package', 'package-10', 'package-2', 'é-package']);
});

test('the complete prospective manifest classifies each required module without duplicated implementations', () => {
  validateManifest(manifest, ledger);
});

test('Core-owned dependency versions can differ from a legacy source dependency selection', () => {
  const prospective = fixture('prospective-package.json');
  const dependencyLedger = fixture('dependency-ledger.json');
  const fsm = dependencyLedger.modules.find((entry) => entry.name === '@edium/fsm');
  assert.equal(fsm.selection, '3.0.2');
  assert.equal(fsm.corePackageSelection, '5.0.0');
  assert.equal(prospective.dependencies['@edium/fsm'], '5.0.0');
  assert.doesNotThrow(() => compatibility.validateManifest(prospective, dependencyLedger));

  const current = fixture('core-current-contract.json');
  const actual = structuredClone(current);
  delete actual.scope;
  assert.equal(actual.libraryDependencies['@edium/fsm'], '3.0.2');
  assert.doesNotThrow(() => compatibility.validateCurrentCore(actual, current, prospective, dependencyLedger));
  assert.throws(() => compatibility.validateCurrentCore(actual, current, prospective), /Prospective dependency differs from current core: @edium\/fsm/);
  const wrongCoreSelection = structuredClone(dependencyLedger);
  wrongCoreSelection.modules.find((entry) => entry.name === '@edium/fsm').corePackageSelection = '5.0.1';
  assert.throws(() => compatibility.validateCurrentCore(actual, current, prospective, wrongCoreSelection), /Prospective dependency differs from current core: @edium\/fsm/);

  const unsupported = structuredClone(dependencyLedger);
  delete unsupported.modules.find((entry) => entry.name === '@edium/fsm').corePackageSelection;
  assert.throws(() => compatibility.validateManifest(prospective, unsupported), /Unclassified or missing provider: @edium\/fsm/);

  const wrongCoreVersion = structuredClone(prospective);
  wrongCoreVersion.dependencies['@edium/fsm'] = '3.0.2';
  assert.throws(() => compatibility.validateManifest(wrongCoreVersion, dependencyLedger), /Unclassified or missing provider: @edium\/fsm/);

  const wrongSourceSelection = structuredClone(dependencyLedger);
  wrongSourceSelection.modules.find((entry) => entry.name === '@edium/fsm').selection = '5.0.0';
  assert.throws(() => compatibility.validateManifest(prospective, wrongSourceSelection), /Source dependency selection.*@edium\/fsm|Source dependency selection.*Toolkit/);
});

test('CI scratch installs create a baseline lock, update a seeded candidate lock and replay both immutably offline', (t) => {
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'compatibility-ci-')));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manager = fileURLToPath(new URL('../.yarn/releases/yarn-4.19.0.cjs', import.meta.url));
  const { initial, replay } = compatibility.scratchInstallCommands(manager);
  assert.ok(replay.includes('--immutable'), 'Replay must also be immutable outside CI');
  const env = { CI: 'true', HOME: scratch, PATH: process.env.PATH, YARN_ENABLE_NETWORK: '0', YARN_IGNORE_PATH: '1' };
  mkdirSync(join(scratch, 'provider'));
  writeFileSync(join(scratch, 'provider/package.json'), JSON.stringify({ name: 'local-provider', version: '1.0.0' }));

  for (const name of ['baseline', 'candidate']) {
    const cwd = join(scratch, name);
    mkdirSync(cwd);
    const lock = join(cwd, 'yarn.lock');
    const dependencies = name === 'candidate' ? { 'local-provider': 'file:../provider' } : {};
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'scratch-host', private: true, dependencies }));
    writeFileSync(join(cwd, '.yarnrc.yml'), 'nodeLinker: node-modules\nenableTelemetry: false\n');
    if (name === 'candidate') cpSync(join(scratch, 'baseline/yarn.lock'), lock);
    const run = (args) => spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
    const first = run(initial);
    assert.equal(first.status, 0, `${name} initial install: ${first.stdout}${first.stderr}`);
    const frozen = readFileSync(lock, 'utf8');
    assert.equal(frozen.includes('local-provider'), name === 'candidate');
    checkInstallResult(run(replay));
    assert.equal(readFileSync(lock, 'utf8'), frozen);

    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'changed-host', private: true, dependencies }));
    const drift = run(replay);
    assert.notEqual(drift.status, 0);
    assert.match(drift.stdout + drift.stderr, /YN0028/);
    assert.equal(readFileSync(lock, 'utf8'), frozen);
  }
});

for (const code of ['YN0002', 'YN0060', 'YN0086']) {
  test(`a zero-exit native Yarn install still fails for ${code}`, () => {
    assert.throws(() => checkInstallResult({ status: 0, stdout: `{"displayName":"${code}"}`, stderr: '' }), /peer/);
  });
}
test('a failed or missing native Yarn process cannot pass', () => {
  for (const status of [1, null]) assert.throws(() => checkInstallResult({ status, stdout: '', stderr: 'failed' }), /install/);
});
test('a complete warning-free native Yarn result passes', () => {
  checkInstallResult({ status: 0, stdout: '{"displayName":"YN0000"}', stderr: '' });
});
test('required peers cannot be marked optional or silently overridden', () => {
  for (const change of [{ peerDependenciesMeta: { helmet: { optional: true } } }, { resolutions: { helmet: '8.1.0' } }]) {
    assert.throws(() => validateManifest({ ...manifest, ...change }, ledger), /optional|override|ledger/);
  }
});
test('a missing required public type provider fails the manifest check', () => {
  const broken = structuredClone(manifest);
  delete broken.dependencies['@types/express-serve-static-core'];
  assert.throws(() => validateManifest(broken, ledger), /classif|provider/);
});
test('actual host requirements retain their real conflicting versions', () => {
  const dependencies = hostDependencies(manifest, { id: 'rpx-xui-approve-org', actual_requirements: { 'zone.js': '0.16.3', 'ngx-editor': '19.1.1' }, locked_toolchain: { typescript: '5.9.2' } });
  assert.equal(dependencies['zone.js'], '0.16.3');
  assert.equal(dependencies['ngx-editor'], '19.1.1');
  assert.equal(dependencies.typescript, '5.9.2');
  assert.equal('@angular/upgrade' in dependencies, false);
  assert.equal('rxjs-compat' in dependencies, false);
});

test('the Core22 synthetic host uses pinned AO Angular22 providers and leaves absent Core peers absent', () => {
  const profile = fixture('profiles.json').core_angular22;
  const dependencies = hostDependencies(manifest, profile, fixture('peer-providers.json'));
  assert.equal(profile.id, 'core-angular22');
  assert.equal(profile.cohort_gitHead, '1de257ed5d4b77bf7489884b18107a645b5e9b19');
  assert.equal(dependencies['@angular/core'], '22.3.0');
  assert.equal(dependencies['@angular/compiler'], '22.3.0');
  assert.equal(dependencies['@angular/compiler-cli'], '22.3.0');
  assert.equal(dependencies['@ngrx/store'], '22.0.1');
  assert.equal(dependencies['@ngrx/router-store'], '22.0.1');
  assert.equal(dependencies['ngx-editor'], '19.1.1');
  assert.equal(dependencies['zone.js'], '0.16.3');
  assert.equal(dependencies['rpx-xui-translation'], '1.2.20-angular-22-upgrade');
  assert.equal('@ngxmc/datetime-picker' in dependencies, false);
  assert.equal('@hmcts/media-viewer' in dependencies, false);
  assert.equal('@angular/upgrade' in dependencies, false);
  assert.equal(profile.locked_toolchain['@angular/compiler'], '22.3.0');
});

test('active release inputs exclude Angular 20 while preserving the standalone API profile', () => {
  const profiles = fixture('profiles.json');
  const source = fixture('source-contract.json');
  const active = compatibility.constructProfiles(profiles, source);
  assert.deepEqual(active.map(({ id }) => id).sort(), ['core-angular22', 'mc-api-standalone', 'rpx-xui-approve-org', 'rpx-xui-manage-organisations', 'rpx-xui-webapp']);
  assert.equal(profiles.core, undefined);
  assert.equal(source.profiles.core, undefined);
  const older = structuredClone(profiles);
  const profile = older.profiles.find(({ id }) => id === 'rpx-xui-webapp');
  profile.locked_peer_versions['@angular/core'] = '20.3.35';
  source.profiles[profile.id].locked_peer_versions['@angular/core'] = '20.3.35';
  assert.throws(() => compatibility.constructProfiles(older, source), /must use Angular 22/i);
});

test('the standalone API profile receives no undeclared UI test dependencies', () => {
  const profile = fixture('profiles.json').standalone_mc_api;
  const dependencies = hostDependencies(manifest, profile, fixture('peer-providers.json'));
  assert.equal('rpx-xui-translation' in dependencies, false);
  assert.equal('typescript' in dependencies, false);
  assert.equal('marked' in dependencies, false);
  assert.equal(Object.keys(dependencies).some(name => name.startsWith('@angular/')), false);
});

test('a consumer without a locked marked dependency does not receive the synthetic markdown provider', () => {
  const profile = fixture('profiles.json').profiles.find(entry => entry.id === 'rpx-xui-approve-org');
  assert.equal('marked' in profile.locked_peer_versions, false);
  const dependencies = hostDependencies(manifest, profile, fixture('peer-providers.json'));
  assert.equal('marked' in dependencies, false);
});

test('replacement host manifests remove only the four legacy libraries and retain the Core candidate', () => {
  const profiles = fixture('profiles.json');
  const matrix = compatibility.constructProfiles(profiles, fixture('source-contract.json'));
  for (const profile of matrix) {
    const baseline = hostManifest(manifest, profile, fixture('peer-providers.json'), false);
    const replacement = hostManifest(manifest, profile, fixture('peer-providers.json'), true, { removeLegacyLibraries: true });
    const expected = { ...baseline.dependencies };
    for (const name of compatibility.legacyLibraryPackages) delete expected[name];
    expected['@hmcts/rpx-xui-core-lib'] = 'file:./prospective.tgz';
    assert.deepEqual(replacement.dependencies, expected, `${profile.id} must preserve every non-legacy host requirement`);
    assert.deepEqual(compatibility.legacyLibraryPackages.filter(name => name in replacement.dependencies), [], `${profile.id} must not retain an old implementation package`);
    assert.equal(replacement.dependencies['@hmcts/rpx-xui-core-lib'], 'file:./prospective.tgz');
  }
});

test('a Core replacement artifact cannot retain a legacy library dependency or peer', () => {
  compatibility.validateReplacementArtifact({ dependencies: { rxjs: '^7.8.0' }, peerDependencies: { '@angular/core': '^22.3.0' } });
  for (const name of compatibility.legacyLibraryPackages) {
    assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: { [name]: '^1.0.0' }, peerDependencies: {} }), /must not depend on or peer-require/i);
    assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: {}, peerDependencies: { [name]: '^1.0.0' } }), /must not depend on or peer-require/i);
    assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: {}, optionalDependencies: { [name]: '^1.0.0' }, peerDependencies: {} }), /must not depend on or peer-require/i);
    assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: {}, peerDependencies: {}, bundledDependencies: [name] }), /must not depend on or peer-require/i);
    assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: {}, peerDependencies: {}, bundledDependencies: [], bundleDependencies: [name] }), /must not depend on or peer-require/i);
  }
  assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: [], peerDependencies: {} }), /dependencies must be a package map/i);
  assert.throws(() => compatibility.validateReplacementArtifact({ dependencies: {}, peerDependencies: {}, bundleDependencies: 'rpx-xui-node-lib' }), /bundleDependencies must be an array/i);
});

test('an unowned prospective dependency cannot evade the closure ledger', () => {
  assert.throws(() => validateManifest({ ...manifest, dependencies: { ...manifest.dependencies, 'unowned-module': '1.0.0' } }, ledger), /Unclassified/);
});

function completeReport() {
  const profiles = compatibility.constructProfiles(fixture('profiles.json'), fixture('source-contract.json'));
  return { candidateSourceSha: 'c'.repeat(40), candidateWorktreeClean: true, artifactSha256: 'a'.repeat(64), approvalsSha256: 'b'.repeat(64), unresolvedDecisions: [], profiles: profiles.map(profile => ({
    id: profile.id, nativeStatus: 0, immutableNativeStatus: 0, baselineNativeStatus: 0, baselineImmutableNativeStatus: 0,
    newPeerDiagnostics: [], cleanInstall: true, immutableInstall: true,
    translationIdentityRequired: profile.id !== 'mc-api-standalone', identity: profile.id === 'mc-api-standalone' ? null : true,
    hostLockSource: profile.lock_source_url ?? null, hostLockSha256: profile.lock_sha256 ?? null, hostLockVerified: Boolean(profile.lock_source_url),
    lockedTelemetryVerified: profile.id === 'rpx-xui-webapp' ? true : null,
  })) };
}
function completeReplacementReport() {
  const report = completeReport();
  const sourceProfiles = compatibility.constructProfiles(fixture('profiles.json'), fixture('source-contract.json'));
  return {
    ...report,
    artifactMode: 'replacement',
    scope: 'Synthetic replacement dependency graph from frozen host snapshots removes declared legacy library requirements and adds current Core bytes; live PR head/base, app source build and runtime/provider cutover are unverified',
    profiles: report.profiles.map(profile => ({
      ...profile,
      translationIdentityRequired: false,
      identity: null,
      translationIdentityStatus: 'not-run; prove imports and provider identity in the real app branch',
      corePackagePresent: true,
      legacyPackagesInBaseline: compatibility.legacyLibraryPackages.filter(name => name in hostManifest(manifest,
        sourceProfiles.find(sourceProfile => sourceProfile.id === profile.id), fixture('peer-providers.json'), false).dependencies),
      legacyPackagesRemoved: compatibility.legacyLibraryPackages.filter(name => name in hostManifest(manifest,
        sourceProfiles.find(sourceProfile => sourceProfile.id === profile.id), fixture('peer-providers.json'), false).dependencies),
      legacyPackagesStillPresent: [],
    })),
  };
}
test('a completed compatibility report identifies the exact Core source commit', () => {
  const report = completeReport();
  checkMatrixReport(report);
  for (const candidateSourceSha of ['', 'unknown', 'C'.repeat(40)]) {
    assert.throws(() => checkMatrixReport({ ...report, candidateSourceSha }), /source SHA/i);
  }
  assert.throws(() => checkMatrixReport({ ...report, candidateWorktreeClean: false }), /worktree/i);
  assert.throws(() => checkMatrixReport({ ...report, candidateWorktreeClean: undefined }), /worktree/i);
});
test('replacement reports assert package removal and do not claim consumer identity proof', () => {
  const report = completeReplacementReport();
  checkMatrixReport(report);
  const retained = completeReplacementReport();
  retained.profiles[0].legacyPackagesStillPresent.push('@hmcts/rpx-xui-common-lib');
  assert.throws(() => checkMatrixReport(retained), /retains a legacy/i);
  const missingCore = completeReplacementReport();
  missingCore.profiles[0].corePackagePresent = false;
  assert.throws(() => checkMatrixReport(missingCore), /must include Core/i);
  const inaccurateRemovalList = completeReplacementReport();
  inaccurateRemovalList.profiles[0].legacyPackagesRemoved = [];
  assert.throws(() => checkMatrixReport(inaccurateRemovalList), /must match the baseline/i);
  const falselyClaimedIdentity = completeReplacementReport();
  falselyClaimedIdentity.profiles[0].translationIdentityStatus = 'passed synthetic legacy/core facade identity probe';
  assert.throws(() => checkMatrixReport(falselyClaimedIdentity), /must not imply app identity proof/i);
  const overclaimedScope = completeReplacementReport();
  overclaimedScope.scope = 'All consumer migrations have passed';
  assert.throws(() => checkMatrixReport(overclaimedScope), /must identify its synthetic scope/i);
});
test('the Core Angular 22 host, all consumer profiles and accepted decisions are required', () => {
  checkMatrixReport(completeReport());
  const reordered = completeReport();
  reordered.profiles.reverse();
  checkMatrixReport(reordered);
  const duplicated = completeReport();
  duplicated.profiles[1] = duplicated.profiles[0];
  assert.throws(() => checkMatrixReport(duplicated), /profile/);
  const missing = completeReport();
  missing.profiles = missing.profiles.filter(({ id }) => id !== 'mc-api-standalone');
  assert.throws(() => checkMatrixReport(missing), /profile/);
  const added = completeReport();
  added.profiles.push({ ...added.profiles[0], id: 'core' });
  assert.throws(() => checkMatrixReport(added), /profile/);
});
test('native failures or unresolved decisions cannot produce accepted support', () => {
  const unresolved = completeReport();
  unresolved.unresolvedDecisions.push({ id: 'external-release' });
  assert.throws(() => checkMatrixReport(unresolved), /decision/);
  assert.throws(() => checkMatrixReport({ ...completeReport(), approvalsSha256: null }), /approval/i);
  const failure = completeReport();
  failure.profiles[0].nativeStatus = 1;
  assert.throws(() => checkMatrixReport(failure), /native/);
  const newPeer = completeReport();
  newPeer.profiles[0].newPeerDiagnostics.push('Core adds a peer warning');
  assert.throws(() => checkMatrixReport(newPeer), /baseline|new peer/i);
  const missingBaseline = completeReport();
  delete missingBaseline.profiles[0].baselineNativeStatus;
  assert.throws(() => checkMatrixReport(missingBaseline), /baseline/i);
});

test('candidate peer diagnostics subtract normalized source-host warnings and ignore Yarn summaries', () => {
  const baseline = [
    { type: 'warning', name: 60, data: 'zone.js is incompatible (pOld123).' },
    { type: 'warning', name: 86, data: 'Some peer dependencies are incorrectly met.' },
  ].map((item) => JSON.stringify(item)).join('\n');
  const candidate = [
    { type: 'warning', name: 60, data: 'zone.js is incompatible (pNew456).' },
    { type: 'warning', name: 2, data: 'Core package requests an undeclared peer (pCore01).' },
    { type: 'warning', name: 86, data: 'Some peer dependencies are incorrectly met.' },
  ].map((item) => JSON.stringify(item)).join('\n');
  assert.deepEqual(newPeerDiagnostics(candidate, baseline), ['Core package requests an undeclared peer.']);
  assert.deepEqual(newPeerDiagnostics('', baseline), []);
});
test('missing artifact bytes and skipped identity probes reject the matrix', () => {
  const noArtifact = completeReport();
  noArtifact.artifactSha256 = '';
  assert.throws(() => checkMatrixReport(noArtifact), /artifact/);
  const skipped = completeReport();
  skipped.profiles[2].identity = false;
  assert.throws(() => checkMatrixReport(skipped), /identity/);
});
test('translation identity may be not applicable only when the profile has no translation requirement', () => {
  const report = completeReport();
  const api = report.profiles.find(profile => profile.id === 'mc-api-standalone');
  api.translationIdentityRequired = false;
  api.identity = null;
  checkMatrixReport(report);
  api.translationIdentityRequired = true;
  assert.throws(() => checkMatrixReport(report), /identity/);
  api.translationIdentityRequired = false;
  const ui = report.profiles.find(profile => profile.id === 'core-angular22');
  ui.translationIdentityRequired = false;
  ui.identity = null;
  assert.throws(() => checkMatrixReport(report), /identity/);
});

test('the current MC profile preserves its declared and locked marked requirement over the provider default', () => {
  const profile = fixture('profiles.json').profiles.find((entry) => entry.id === 'rpx-xui-webapp');
  assert.equal(profile.actual_requirements.marked, '^18.1.0');
  assert.equal(profile.locked_peer_versions.marked, '18.2.1');
  assert.equal(hostDependencies(manifest, profile, { marked: '16.4.2' }).marked, '18.2.1');
});


test('the Angular 22 MO profile preserves its locked Markdown provider', () => {
  const profile = fixture('profiles.json').profiles.find(entry => entry.id === 'rpx-xui-manage-organisations');
  assert.equal(profile.locked_peer_versions['ngx-markdown'], '22.1.1');
  assert.equal(profile.actual_requirements.marked, '^18.1.0');
  assert.equal(hostDependencies(manifest, profile, fixture('peer-providers.json')).marked, '18.3.0');
});


test('the Angular 22 MC profile preserves telemetry, proxy, webpack and host resolution selections', () => {
  const profile = fixture('profiles.json').profiles.find((entry) => entry.id === 'rpx-xui-webapp');
  assert.equal(profile.gitHead, '0ce5bdef382bee2ad32362491e5a563e1955e6ac');
  assert.equal(profile.actual_requirements.applicationinsights, '^3.17.1');
  assert.equal(profile.locked_peer_versions.applicationinsights, '3.17.1');
  assert.equal(profile.actual_requirements['global-agent'], '^4.1.3');
  assert.equal(profile.locked_peer_versions['global-agent'], '4.1.7');
  assert.equal(profile.locked_toolchain.webpack, '5.112.0');
  assert.equal(profile.host_resolutions['@opentelemetry/core'], undefined);
  assert.equal(profile.host_resolutions.webpack, '5.112.0');
  const dependencies = hostDependencies(manifest, profile);
  assert.equal(dependencies.applicationinsights, '3.17.1');
  assert.equal(dependencies['global-agent'], '4.1.7');
  assert.equal(dependencies.webpack, '5.112.0');
  assert.equal(dependencies.marked, '18.2.1');
  assert.equal(profile.manager, '4.17.1');
  assert.equal(profile.install_settings.npmMinimalAgeGate, 0);
  assert.equal(profile.install_settings.enableScripts, true);
  assert.deepEqual(profile.install_settings.approvedGitRepositories, ['**']);
  assert.equal(hostInstallSettings(profile, '/cache', '/global').enableScripts, true);
});

test('compatibility snapshots pin their frozen source revisions', () => {
  const profiles = fixture('profiles.json');
  const source = fixture('source-contract.json');
  const expectedHeads = {
    core: '85976f03837af520dcf2b6e25091802189373d7f',
    'rpx-xui-webapp': '0ce5bdef382bee2ad32362491e5a563e1955e6ac',
    'rpx-xui-manage-organisations': 'db879c37ce52166925ea9ca7ea5f299a4ebce9f9',
    'rpx-xui-approve-org': '1de257ed5d4b77bf7489884b18107a645b5e9b19',
  };
  for (const [id, sha] of Object.entries(expectedHeads)) {
    const profile = id === 'core' ? profiles.core_angular22 : profiles.profiles.find((entry) => entry.id === id);
    assert.equal(profile.gitHead, sha, `${id} profile must use its pinned source head`);
    assert.equal(source.sources[id].gitHead, sha, `${id} source hashes must bind to the same source`);
  }
  const webapp = profiles.profiles.find((entry) => entry.id === 'rpx-xui-webapp');
  const manage = profiles.profiles.find((entry) => entry.id === 'rpx-xui-manage-organisations');
  const approve = profiles.profiles.find((entry) => entry.id === 'rpx-xui-approve-org');
  for (const profile of [webapp, manage, approve]) {
    assert.equal(profile.actual_requirements['@angular/core'], '22.3.0');
    assert.equal(profile.locked_toolchain.typescript, '6.0.3');
    assert.equal(profile.actual_requirements['rpx-xui-translation'], '1.2.20-angular-22-upgrade');
    assert.ok(profile.locked_peer_versions['@hmcts/rpx-xui-common-lib']);
    assert.equal(profile.locked_peer_versions['@hmcts/rpx-xui-node-lib'], '2.30.36');
  }
  for (const profile of [webapp, manage]) {
    assert.equal(profile.actual_requirements['@hmcts/media-viewer'], '4.2.50-upgrade-angular-22.0');
    assert.equal(profile.locked_peer_versions['@hmcts/ccd-case-ui-toolkit'], '7.4.28-angular-22.4');
    assert.equal(profile.actual_requirements['@ngxmc/datetime-picker'], '20.1.0');
  }
  assert.equal(approve.actual_requirements['@hmcts/ccd-case-ui-toolkit'], undefined);
  assert.equal(approve.actual_requirements['ngx-editor'], '19.1.1');
});

test('standalone MC API retains declared runtime dependencies and explicit inherited-lock provenance', () => {
  const profile = fixture('profiles.json').standalone_mc_api;
  assert.equal(profile.gitHead, '0ce5bdef382bee2ad32362491e5a563e1955e6ac');
  assert.deepEqual(profile.actual_requirements, { applicationinsights: '^3.17.1', express: '^5.3.0' });
  assert.deepEqual(profile.locked_peer_versions, { applicationinsights: '3.17.1', express: '5.3.0' });
  assert.equal(profile.lock_source, 'yarn.lock (root); no api/yarn.lock exists');
  assert.equal(profile.manager, '4.7.0');
  assert.deepEqual(profile.install_settings, {});
  const dependencies = hostDependencies(manifest, profile);
  assert.equal(dependencies.applicationinsights, '3.17.1');
  assert.equal(dependencies.express, '5.3.0');
});


test('only frozen source-owned MC resolutions enter the generated root and peer errors still block', () => {
  const profiles = fixture('profiles.json');
  const source = fixture('source-contract.json');
  const mc = profiles.profiles.find((profile) => profile.id === 'rpx-xui-webapp');
  validateHostProfile(mc, source);
  const generated = hostManifest(manifest, mc);
  const baseline = hostManifest(manifest, mc, {}, false);
  assert.equal('@hmcts/rpx-xui-core-lib' in baseline.dependencies, false);
  assert.equal('@hmcts/rpx-xui-core-lib' in generated.dependencies, true);
  assert.deepEqual(generated.resolutions, source.profiles[mc.id].host_resolutions);
  assert.equal(generated.dependencies.webpack, '5.112.0');
  assert.equal(generated.dependencies.applicationinsights, '3.17.1');
  assert.equal(generated.dependencies.marked, '18.2.1');
  for (const change of [
    { host_resolutions: { ...mc.host_resolutions, '@angular/core': '20.3.35' } },
    { host_resolutions: { ...mc.host_resolutions, '@opentelemetry/core': '^2.8.0' } },
    { resolutions: { '@angular/core': '20.3.35' } },
    { overrides: { '@angular/core': '20.3.35' } },
  ]) assert.throws(() => validateHostProfile({ ...mc, ...change }, source), /resolution|override/i);
  for (const code of ['YN0002', 'YN0060', 'YN0086']) {
    assert.throws(() => checkInstallResult({ status: 0, stdout: code, stderr: '' }), /peer/);
  }
  assert.throws(() => validateHostProfile({ ...mc, install_settings: { ...mc.install_settings, packageExtensions: { 'mutable-div@*': { peerDependencies: { '@angular/core': '*' } } } } }, source), /install setting/i);
  validateHostProfile(profiles.standalone_mc_api, source);
  assert.equal(hostManifest(manifest, profiles.standalone_mc_api).resolutions, undefined);
  assert.throws(() => validateHostProfile({ id: 'core', host_resolutions: { express: '5.3.0' } }, source));
});


test('MC root seeds the exact committed host lock before resolving prospective additions', () => {
  const profile = fixture('profiles.json').profiles.find((entry) => entry.id === 'rpx-xui-webapp');
  const source = fixture('source-contract.json');
  assert.equal(profile.lock_source_url, 'https://raw.githubusercontent.com/hmcts/rpx-xui-webapp/0ce5bdef382bee2ad32362491e5a563e1955e6ac/yarn.lock');
  assert.equal(profile.lock_sha256, source.sources['rpx-xui-webapp'].files['yarn.lock']);
  assert.equal(profile.host_resolutions['@opentelemetry/core'], undefined);
});


test('host lock bytes and configuration must match the frozen committed source', async () => {
  const source = fixture('source-contract.json');
  const profile = fixture('profiles.json').profiles.find((entry) => entry.id === 'rpx-xui-webapp');
  validateHostProfile(profile, source);
  for (const change of [{ lock_source_url: 'https://example.invalid/other.lock' }, { lock_sha256: 'a'.repeat(64) }]) {
    assert.throws(() => validateHostProfile({ ...profile, ...change }, source), /lock/i);
  }
  const bytes = Buffer.from('frozen host lock');
  const frozen = { lock_source_url: profile.lock_source_url, lock_sha256: createHash('sha256').update(bytes).digest('hex') };
  const fetcher = async () => new Response(bytes);
  assert.deepEqual(await hostLockBytes(frozen, fetcher), bytes);
  await assert.rejects(hostLockBytes({ ...frozen, lock_sha256: 'b'.repeat(64) }, fetcher), /lock bytes/i);
  assert.equal(await hostLockBytes({}), null);
});

test('every installed telemetry descriptor stays within frozen source versions', () => {
  const expected = { '@opentelemetry/core': ['2.12.0'] };
  const exact = '"@opentelemetry/core@npm:^2.12.0":\n  version: 2.12.0\n';
  assert.deepEqual(checkLockedTelemetry(exact, expected), expected);
  assert.throws(() => checkLockedTelemetry(exact.replace('version: 2.12.0', 'version: 2.12.1'), expected), /drift/i);
  assert.throws(() => checkLockedTelemetry(exact + '"@opentelemetry/core@npm:^1":\n  version: 1.30.0\n', expected), /drift/i);
  assert.throws(() => checkLockedTelemetry(exact + '"@opentelemetry/unapproved@npm:^1":\n  version: 1.0.0\n', expected), /drift/i);
  const skipped = completeReport();
  skipped.profiles.find(({ id }) => id === 'rpx-xui-webapp').lockedTelemetryVerified = false;
  assert.throws(() => checkMatrixReport(skipped), /telemetry lock/i);
});

test('every Angular 22 profile requires verified source lock bytes independently of MC telemetry', () => {
  const report = completeReport();
  checkMatrixReport(report);
  for (const profile of report.profiles.filter(({ id }) => id !== 'mc-api-standalone')) {
    const lock = profile.hostLockSource;
    profile.hostLockSource = null;
    assert.throws(() => checkMatrixReport(report), /host lock URL/i);
    profile.hostLockSource = lock;
    const hash = profile.hostLockSha256;
    profile.hostLockSha256 = null;
    assert.throws(() => checkMatrixReport(report), /host lock hash/i);
    profile.hostLockSha256 = hash;
    profile.hostLockVerified = false;
    assert.throws(() => checkMatrixReport(report), /host lock verification/i);
    profile.hostLockVerified = true;
  }
  report.profiles.find(({ id }) => id === 'mc-api-standalone').hostLockVerified = true;
  assert.throws(() => checkMatrixReport(report), /no independent source lock/i);
});


test('complete decisions are validated against the actual candidate before acceptance', () => {
  const expected = { sourceSha: 'a'.repeat(40), artifactSha256: 'b'.repeat(64) };
  const decisions = fixture('decisions.json');
  const accepted = { ...decisions[0], status: 'accepted', owner: 'owner', reviewer: 'reviewer', evidence: 'evidence', ...expected };
  const collection = [accepted, ...decisions.slice(1)];
  compatibility.validateDecisions(collection, expected);
  for (const field of ['owner', 'reviewer', 'evidence', 'sourceSha', 'artifactSha256']) {
    const bad = structuredClone(collection);
    delete bad[0][field];
    assert.throws(() => compatibility.validateDecisions(bad, expected));
  }
  for (const change of [{status: 'unknown'}, {sourceSha: 'c'.repeat(40)}, {artifactSha256: 'd'.repeat(64)}, {owner: '  '}]) {
    assert.throws(() => compatibility.validateDecisions([{...accepted, ...change}, ...decisions.slice(1)], expected));
  }
  compatibility.validateDecisions(decisions, expected);
  assert.equal(decisions.find((decision) => decision.id === 'fsm-version').status, 'blocked');
  assert.match(decisions.find((decision) => decision.id === 'fsm-version').required_proof, /actual Toolkit consumer/i);
  for (const incomplete of [[], decisions.slice(1), [...decisions, decisions[0]], [{ ...decisions[0], id: 'invented' }, ...decisions.slice(1)]]) {
    assert.throws(() => compatibility.validateDecisions(incomplete, expected));
  }
});


function reviewedFixture(decisions, expected) {
  return decisions.map(row => ({ ...row, status: 'accepted', owner: 'fixture-owner', reviewer: 'fixture-reviewer', evidence: 'synthetic-only', ...expected }));
}

test('external reviews cannot replace, drop or change the tracked compatibility decisions', () => {
  const decisions = fixture('decisions.json');
  const expected = { sourceSha: '1'.repeat(40), artifactSha256: '2'.repeat(64) };
  const reviews = reviewedFixture(decisions, expected);
  compatibility.validateReviews(decisions, [...reviews].reverse(), expected);
  const [first, ...rest] = reviews;
  for (const change of [
    { status: 'blocked' }, { id: 'unknown' }, { selection: 'different' }, { required_proof: '' },
    { conflict: 'none' }, { waiver: true }, { reviewer: ' ' }, { evidence: '' }, { owner: '' },
    { sourceSha: '3'.repeat(40) }, { artifactSha256: '4'.repeat(64) }
  ]) {
    assert.throws(() => compatibility.validateReviews(decisions, [{ ...first, ...change }, ...rest], expected));
  }
  assert.throws(() => compatibility.validateReviews(decisions, rest, expected));
  assert.throws(() => compatibility.validateReviews(decisions, [...reviews, first], expected));
});

test('current matrix stages the tested archive and validates external approvals before any host install', context => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'compatibility-release-')));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'checkout');
  const results = join(repo, 'test-results');
  mkdirSync(join(results, 'lane-provenance'), { recursive: true });
  for (const file of ['.nvmrc', 'package.json', 'yarn.lock', '.yarnrc.yml', '.yarn/releases/yarn-4.19.0.cjs',
    'projects/core-lib/package.json', 'projects/core-lib/ng-package.json', 'projects/core-lib/node/package.json',
    'scripts/check-compatibility.mjs', 'scripts/check-release-set.mjs', 'scripts/evidence-source-snapshot.mjs', 'tests/fixtures/compatibility',
    'tests/fixtures/package/i18n-runtime.mjs']) {
    const target = join(repo, file);
    mkdirSync(join(target, '..'), { recursive: true });
    cpSync(new URL(`../${file}`, import.meta.url), target, { recursive: true });
  }
  symlinkSync(fileURLToPath(new URL('../node_modules', import.meta.url)), join(repo, 'node_modules'));
  writeFileSync(join(repo, '.gitignore'), 'node_modules\ntest-results/\n');
  const git = (...args) => execFileSync('/usr/bin/git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
  const sourceSha = git('rev-parse', 'HEAD');
  const candidate = join(results, 'candidate.tgz');
  mkdirSync(join(dir, 'package'));
  cpSync(join(repo, 'projects/core-lib/package.json'), join(dir, 'package/package.json'));
  execFileSync('/usr/bin/tar', ['-czf', candidate, '-C', dir, 'package/package.json']);
  const artifactSha256 = createHash('sha256').update(readFileSync(candidate)).digest('hex');
  const receipt = { schemaVersion: 1, sourceSha, sourceSnapshot: sourceSnapshot(repo), dirty: false, runId: 'fixture', invocationId: 'fixture', attempt: '1' };
  writeFileSync(join(results, 'package.json'), JSON.stringify({ schemaVersion: 1, package: { ...receipt, sha256: artifactSha256 } }));
  const completion = join(results, 'lane-provenance/completion.json');
  const approvals = join(dir, 'reviews.json');
  const reviews = reviewedFixture(fixture('decisions.json'), { sourceSha, artifactSha256 });
  writeFileSync(approvals, JSON.stringify(reviews));
  // Stop at the first manager fetch. This fixture proves preflight only.
  const run = (...args) => spawnSync(process.execPath, ['--import', 'data:text/javascript,globalThis.fetch=()=>{throw Error("offline-fixture")}',
    'scripts/check-compatibility.mjs', '--current', '--candidate', candidate, ...args], { cwd: repo, env: { ...process.env, TMPDIR: dir }, encoding: 'utf8' });
  const output = join(results, 'compatibility-current');
  const report = () => JSON.parse(readFileSync(join(output, 'report.json'), 'utf8'));
  assert.match(run().stderr, /offline-fixture/);
  assert.equal(report().unresolvedDecisions.length, reviews.length);
  const approved = () => run('--approvals', approvals);
  for (const change of [{ completed: false }, { invocationId: 'different' }, { attempt: '' }, { sourceSnapshot: '5'.repeat(64) }]) {
    writeFileSync(completion, JSON.stringify({ ...receipt, scope: 'test:all', completed: true, ...change }));
    assert.match(approved().stderr, /completion|snapshot/i);
  }
  writeFileSync(completion, JSON.stringify({ ...receipt, scope: 'test:all', completed: true }));
  const link = join(dir, 'linked.json');
  symlinkSync(join(repo, 'tests/fixtures/compatibility/decisions.json'), link);
  assert.match(run('--approvals', link).stderr, /outside/i);
  assert.match(approved().stderr, /offline-fixture/);
  assert.equal(report().status, 'failed');
  assert.equal(report().unresolvedDecisions.length, 0);
  assert.equal(report().approvalsSha256, createHash('sha256').update(readFileSync(approvals)).digest('hex'));
  assert.deepEqual(readFileSync(join(output, 'prospective.tgz')), readFileSync(candidate));
  assert.deepEqual(readFileSync(join(output, 'translation-identity.mjs')), readFileSync(join(repo, 'tests/fixtures/package/i18n-runtime.mjs')));
  writeFileSync(join(repo, 'untracked'), 'dirty');
  assert.match(approved().stderr, /clean/i);
  rmSync(join(repo, 'untracked'));
  writeFileSync(candidate, Buffer.concat([readFileSync(candidate), Buffer.from('changed')]));
  assert.match(approved().stderr, /artifact|archive/i);
});

test('matrix CLI rejects invalid decisions and profiles before any host install', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'compatibility-cli-')));
  try {
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    mkdirSync(join(dir, 'tests/fixtures'), { recursive: true });
    mkdirSync(join(dir, 'dist/core-lib'), { recursive: true });
    mkdirSync(join(dir, '.yarn/releases'), { recursive: true });
    mkdirSync(join(dir, 'projects/core-lib/node'), { recursive: true });
    writeFileSync(join(dir, '.nvmrc'), readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8'));
    symlinkSync(fileURLToPath(new URL('../node_modules', import.meta.url)), join(dir, 'node_modules'));

    for (const file of ['package.json', 'yarn.lock', '.yarnrc.yml', 'projects/core-lib/package.json', 'projects/core-lib/ng-package.json', 'projects/core-lib/node/package.json']) cpSync(new URL(`../${file}`, import.meta.url), join(dir, file));
    writeFileSync(join(dir, 'projects/core-lib/ng-package.json'), JSON.stringify(fixture('core-current-contract.json').ngPackage));
    for (const name of ['check-compatibility.mjs', 'check-release-set.mjs', 'evidence-source-snapshot.mjs']) {
      cpSync(new URL(`../scripts/${name}`, import.meta.url), join(dir, 'scripts', name));
    }
    cpSync(new URL('./fixtures/compatibility', import.meta.url), join(dir, 'tests/fixtures/compatibility'), { recursive: true });
    const prospective = fixture('prospective-package.json');
    prospective.dependencies['reflect-metadata'] = '0.2.2';
    writeFileSync(join(dir, 'tests/fixtures/compatibility/prospective-package.json'), JSON.stringify(prospective));
    const dependencyLedger = fixture('dependency-ledger.json');
    dependencyLedger.modules.find(({ name }) => name === 'reflect-metadata').selection = '0.2.2';
    writeFileSync(join(dir, 'tests/fixtures/compatibility/dependency-ledger.json'), JSON.stringify(dependencyLedger));
    writeFileSync(join(dir, 'dist/core-lib/package.json'), '{}');
    writeFileSync(join(dir, '.yarn/releases/yarn-4.19.0.cjs'), "require('fs').writeFileSync(process.argv[process.argv.indexOf('--out') + 1], 'candidate');\n");
    const coreHash = createHash('sha256').update(readFileSync(join(dir, '.yarn/releases/yarn-4.19.0.cjs'))).digest('hex');
    const source = fixture('source-contract.json');
    source.sources.core.files['.yarn/releases/yarn-4.19.0.cjs'] = coreHash;
    writeFileSync(join(dir, 'tests/fixtures/compatibility/source-contract.json'), JSON.stringify(source));
    const baseProfiles = fixture('profiles.json');
    writeFileSync(join(dir, 'tests/fixtures/compatibility/profiles.json'), JSON.stringify(baseProfiles));
    assert.equal(spawnSync('git', ['init', '-q', dir]).status, 0);
    assert.equal(spawnSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture']).status, 0);
    const sourceSha = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
    const artifactSha256 = createHash('sha256').update('candidate').digest('hex');
    const decisions = fixture('decisions.json');
    const accepted = { ...decisions[0], status: 'accepted', owner: 'owner', reviewer: 'reviewer', evidence: 'proof', sourceSha, artifactSha256 };
    const variants = ['owner', 'reviewer', 'evidence', 'sourceSha', 'artifactSha256'].map((field) => { const value = { ...accepted }; delete value[field]; return value; });
    variants.push({ ...accepted, status: 'unknown' }, { ...accepted, artifactSha256: 'd'.repeat(64) });
    for (const invalid of variants) {
      writeFileSync(join(dir, 'tests/fixtures/compatibility/decisions.json'), JSON.stringify([invalid, ...decisions.slice(1)]));
      const run = spawnSync(process.execPath, [join(dir, 'scripts/check-compatibility.mjs')], { encoding: 'utf8' });
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, /decision/i);
      const report = JSON.parse(readFileSync(join(dir, 'test-results/compatibility/report.json'), 'utf8'));
      assert.equal(report.status, 'failed');
      assert.equal(report.profiles.length, 0);
      assert.equal(report.unresolvedDecisions.length, decisions.length);
    }
    writeFileSync(join(dir, 'tests/fixtures/compatibility/decisions.json'), JSON.stringify(decisions));
    const managerProfiles = [baseProfiles.core_angular22, ...baseProfiles.profiles, baseProfiles.standalone_mc_api];
    for (let index = 0; index < managerProfiles.length; index++) {
      const changed = structuredClone(baseProfiles);
      const matrix = [changed.core_angular22, ...changed.profiles, changed.standalone_mc_api];
      matrix[index].manager = '0.0.0';
      writeFileSync(join(dir, 'tests/fixtures/compatibility/profiles.json'), JSON.stringify(changed));
      const run = spawnSync(process.execPath, [join(dir, 'scripts/check-compatibility.mjs')], { encoding: 'utf8' });
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, /manager|contract/i);
      const report = JSON.parse(readFileSync(join(dir, 'test-results/compatibility/report.json'), 'utf8'));
      assert.equal(report.status, 'failed');
      assert.equal(report.profiles.length, 0);
    }
    writeFileSync(join(dir, 'tests/fixtures/compatibility/profiles.json'), JSON.stringify(baseProfiles));
    const coreVersion = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).devDependencies['@angular/core'];
    /** @type {Array<[string, (body: string) => string]>} */
    const mutations = [
      ['package.json', (body) => { const value = JSON.parse(body); value.devDependencies['@angular/core'] = '99.0.0'; return JSON.stringify(value); }],
      ['projects/core-lib/package.json', (body) => { const value = JSON.parse(body); value.peerDependencies['@angular/core'] = '99.0.0'; return JSON.stringify(value); }],
      ['.yarnrc.yml', (body) => body.replace('nodeLinker: node-modules', 'nodeLinker: pnp')],
      ['yarn.lock', (body) => {
        const lock = yaml.load(body);
        const key = Object.keys(lock).find((descriptor) => descriptor.split(', ').includes(`@angular/core@npm:${coreVersion}`));
        assert.ok(key, 'current Angular core descriptor exists');
        lock[key].version = '99.0.0';
        return yaml.dump(lock);
      }],
    ];
    for (const [name, mutate] of mutations) {
      const path = join(dir, name);
      const original = readFileSync(path, 'utf8');
      const changed = mutate(original);
      assert.notEqual(changed, original, `fixture mutation applied: ${name}`);
      writeFileSync(path, changed);
      const run = spawnSync(process.execPath, [join(dir, 'scripts/check-compatibility.mjs')], { encoding: 'utf8' });
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, /core/i);
      writeFileSync(path, original);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every constructed profile rejects drift from its complete source contract', () => {
  const source = fixture('source-contract.json');
  const profiles = compatibility.constructProfiles(fixture('profiles.json'), source);
  assert.equal(profiles.length, 5);
  for (const profile of profiles) {
    validateHostProfile(profile, source);
    const missing = structuredClone(source);
    delete missing.profiles[profile.id];
    assert.throws(() => validateHostProfile(profile, missing), /contract/i);
    for (const field of ['gitHead', 'cohort_gitHead', 'manager', 'manager_sha256', 'manifest_packageManager', 'engine', 'builder_family', 'actual_requirements', 'locked_peer_versions', 'locked_toolchain', 'install_settings', 'host_resolutions', 'scope']) {
      const changed = structuredClone(profile);
      if (changed[field] && typeof changed[field] === 'object') changed[field].unapproved = 'changed';
      else changed[field] = 'changed';
      assert.throws(() => validateHostProfile(changed, source), undefined, `${profile.id}: ${field}`);
    }
    for (const field of ['actual_requirements', 'locked_peer_versions', 'locked_toolchain', 'install_settings', 'host_resolutions']) {
      const changed = structuredClone(profile);
      const first = Object.keys(changed[field] ?? {})[0];
      if (first) {
        changed[field][first] = 'altered';
        assert.throws(() => validateHostProfile(changed, source), undefined, `${profile.id}: changed ${field}.${first}`);
        delete changed[field][first];
        assert.throws(() => validateHostProfile(changed, source), undefined, `${profile.id}: missing ${field}.${first}`);
      }
    }
    assert.throws(() => validateHostProfile({ ...profile, unexpected: 'setting' }, source));
    assert.throws(() => validateHostProfile({ ...profile, install_settings: { ...profile.install_settings, packageExtensions: { 'x@*': {} } } }, source));
    assert.throws(() => validateHostProfile({ ...profile, id: 'unknown' }, source));
    for (const field of ['manager_source_url', 'lock_source_url', 'lock_sha256']) {
      assert.throws(() => validateHostProfile({ ...profile, [field]: 'changed' }, source));
    }
  }
  assert.throws(() => compatibility.constructProfiles({ ...fixture('profiles.json'), profiles: [profiles[1], profiles[1]] }, source), /profile/i);
  const changedCore = fixture('profiles.json');
  changedCore.core_angular22.id = 'unknown';
  assert.throws(() => compatibility.constructProfiles(changedCore, source), /profile/i);
});

test('host configuration cannot override runner-owned isolation settings', () => {
  const settings = hostInstallSettings({ install_settings: { nodeLinker: 'pnp', enableGlobalCache: true, cacheFolder: '/other', globalFolder: '/other', enableTelemetry: true } }, '/cache', '/global');
  assert.deepEqual(settings, { nodeLinker: 'node-modules', enableGlobalCache: false, cacheFolder: '/cache', globalFolder: '/global', enableTelemetry: false });
});


test('source verification rejects changed committed object bytes and manager evidence', () => {
  const source = fixture('source-contract.json');
  const bytes = Buffer.from('source');
  const digest = createHash('sha256').update(bytes).digest('hex');
  const contract = structuredClone(source);
  for (const entry of Object.values(contract.sources)) for (const path of Object.keys(entry.files)) entry.files[path] = digest;
  contract.harness.standalone_api_manager.sha256 = digest;
  verifySourceHashes(contract, () => bytes, bytes);
  assert.throws(() => verifySourceHashes(contract, () => Buffer.from('changed'), bytes), /hash/i);
  assert.throws(() => verifySourceHashes(contract, () => bytes, Buffer.from('changed')), /hash/i);
  const changed = structuredClone(source);
  changed.sources['rpx-xui-webapp'].files['.yarn/releases/yarn-4.17.1.cjs'] = 'a'.repeat(64);
  assert.throws(() => validateHostProfile(fixture('profiles.json').profiles[0], changed), /hash/i);
  changed.harness.standalone_api_manager.sha256 = 'b'.repeat(64);
  assert.throws(() => validateHostProfile(fixture('profiles.json').standalone_mc_api, changed), /hash/i);
});

test('the local core manager bytes must match the pinned source hash', () => {
  const bytes = Buffer.from('manager');
  const expected = createHash('sha256').update(bytes).digest('hex');
  compatibility.checkManagerBytes(bytes, expected);
  assert.throws(() => compatibility.checkManagerBytes(Buffer.from('changed'), expected), /manager.*hash/i);
});

test('fixed profile schemas reject matching omissions and unknown fields in both copies', () => {
  const profiles = fixture('profiles.json');
  const source = fixture('source-contract.json');
  for (const profile of compatibility.constructProfiles(profiles, source)) {
    for (const field of ['manifest_packageManager', 'engine', 'locked_toolchain', 'install_settings', 'actual_requirements']) {
      const changed = structuredClone(profile);
      const contract = structuredClone(source);
      delete changed[field];
      delete contract.profiles[profile.id][field];
      assert.throws(() => validateHostProfile(changed, contract), undefined, `${profile.id}: missing ${field}`);
    }
    const changed = { ...profile, invented: 'value' };
    const contract = structuredClone(source);
    contract.profiles[profile.id].invented = 'value';
    assert.throws(() => validateHostProfile(changed, contract), undefined, `${profile.id}: unknown field`);
  }
});


test('source-derived projections reject the same invented lock and resolution in both copies', () => {
  const deps = { '@angular/core': '20.3.31', '@angular-devkit/build-angular': '20.3.32', '@angular/cli': '20.3.32', '@angular/compiler': '20.3.31', '@angular/compiler-cli': '20.3.31', typescript: '5.9.3' };
  const manifest = { dependencies: { '@angular/core': deps['@angular/core'] }, devDependencies: deps, packageManager: 'yarn@4.9.2', engines: { node: '>=24' }, resolutions: { webpack: '5.112.0' } };
  const lock = Object.fromEntries(Object.entries(deps).map(([name, version]) => [`${name}@npm:${version}`, { version }]));
  const angular = { projects: { app: { architect: { build: { builder: '@angular-devkit/build-angular:application' } } } } };
  const rawProjection = sourceVerification.deriveConsumerProjection({
    id: 'rpx-xui-manage-organisations', sha: 'a'.repeat(40), manifest, lock, angular,
    config: { yarnPath: '.yarn/releases/yarn-4.9.2.cjs' },
    prospective: { dependencies: {}, peerDependencies: { '@angular/core': '20.3.31' } }, providers: {},
    managerBytes: Buffer.from('manager'), lockBytes: Buffer.from('lock')
  });
  const profile = structuredClone(rawProjection);
  const source = structuredClone(rawProjection);
  sourceVerification.compareSourceProjection(profile, source, rawProjection);
  for (const [field, key] of [['locked_peer_versions', '@angular/core'], ['host_resolutions', 'webpack']]) {
    const changedProfile = structuredClone(profile);
    const changedSource = structuredClone(source);
    changedProfile[field][key] = '99.0.0';
    changedSource[field][key] = '99.0.0';
    assert.throws(() => sourceVerification.compareSourceProjection(changedProfile, changedSource, rawProjection), /source/i);
  }
});

test('source verification requires every fixed repository and mandatory file', () => {
  const contract = fixture('source-contract.json');
  sourceVerification.validateSourceInventory(contract);
  const missingRepo = structuredClone(contract);
  delete missingRepo.sources.core;
  assert.throws(() => sourceVerification.validateSourceInventory(missingRepo), /source/i);
  const missingFile = structuredClone(contract);
  delete missingFile.sources['rpx-xui-webapp'].files['yarn.lock'];
  assert.throws(() => sourceVerification.validateSourceInventory(missingFile), /source/i);
});

test('Core source compiler and Angular 22 host compiler pins are independently bound', () => {
  const source = fixture('source-contract.json');
  const profile = fixture('profiles.json').core_angular22;
  const coreManifest = { devDependencies: { '@angular/compiler': '22.3.0' } };
  const coreLock = { '@angular/compiler@npm:22.3.0': { version: '22.3.0' } };
  const toolchain = sourceVerification.deriveCoreToolchain(coreManifest, coreLock);
  assert.deepEqual(toolchain, { '@angular/compiler': '22.3.0' });
  assert.equal(profile.locked_toolchain['@angular/compiler'], '22.3.0');
  assert.throws(() => sourceVerification.compareSourceProjection(
    { ...profile, locked_toolchain: {} },
    { ...source.profiles['core-angular22'], locked_toolchain: {} },
    { locked_toolchain: toolchain }
  ), /locked_toolchain/i);
});

test('the Angular22 Core profile is independently derived from its pinned AO package and lock snapshots', () => {
  const source = fixture('source-contract.json');
  const profiles = fixture('profiles.json');
  const cohort = source.cohorts['angular22-approve-org-pr1312'];
  const derived = sourceVerification.deriveAngular22CoreProfile(source.sources.core, cohort, manifest, fixture('peer-providers.json'));
  assert.deepEqual(profiles.core_angular22, derived);
  assert.deepEqual(source.profiles['core-angular22'], derived);
  assert.throws(() => sourceVerification.deriveAngular22CoreProfile(source.sources.core, { ...cohort, files: { ...cohort.files, 'yarn.lock': '0'.repeat(64) } }, manifest, fixture('peer-providers.json')), /snapshot changed: yarn\.lock/);
  const missingSource = structuredClone(source);
  delete missingSource.cohorts['angular22-approve-org-pr1312'];
  assert.throws(() => compatibility.constructProfiles(profiles, missingSource), /pinned Angular 22 cohort source/i);
});

test('prospective exact dependency must satisfy the declared current core range', () => {
  const current = fixture('core-current-contract.json');
  const actual = structuredClone(current);
  delete actual.scope;
  const dependencyLedger = fixture('dependency-ledger.json');
  const supported = structuredClone(manifest);
  supported.dependencies['reflect-metadata'] = '0.2.2';
  compatibility.validateCurrentCore(actual, current, supported, dependencyLedger);
  assert.equal(manifest.dependencies['reflect-metadata'], '0.2.2');
  assert.doesNotThrow(() => compatibility.validateCurrentCore(actual, current, manifest, dependencyLedger));
  const staleToolkitVersion = structuredClone(supported);
  staleToolkitVersion.dependencies['reflect-metadata'] = '0.1.14';
  assert.throws(() => compatibility.validateCurrentCore(actual, current, staleToolkitVersion, dependencyLedger), /Prospective dependency.*reflect-metadata/);
  for (const version of ['1.19.99', '2.0.0', '1.21.0-beta.1', 'latest', '^1.20.0']) {
    const incompatible = structuredClone(supported);
    incompatible.dependencies.axios = version;
    assert.throws(() => compatibility.validateCurrentCore(actual, current, incompatible, dependencyLedger), /Prospective dependency/);
  }
});

test('current core cohort rejects source and lock drift independently of git HEAD', () => {
  const current = fixture('core-current-contract.json');
  const actual = structuredClone(current);
  delete actual.scope;
  compatibility.validateCurrentCore(actual, current);
  for (const change of [
    (value) => { value.devCohort['@angular/core'] = '99.0.0'; },
    (value) => { delete value.devCohort['govuk-frontend']; },
    (value) => { value.lockedVersions['govuk-frontend'] = '0.0.0'; },
    (value) => { value.lockedVersions['@angular/core'] = '99.0.0'; },
    (value) => { value.libraryPeerDependencies['@angular/core'] = '99.0.0'; },
    (value) => { value.yarnConfig.nodeLinker = 'pnp'; },
    (value) => { value.yarnConfig.nmHoistingLimits = 'none'; },
    (value) => { value.nodeWorkspace.devDependencies.axios = '0.0.0'; },
    (value) => { value.nodeWorkspace.private = false; },
    (value) => { value.rootWorkspaces = []; },
    (value) => { value.packageManager = 'yarn@99.0.0'; },
    (value) => { value.engine.node = '>=1'; },
    (value) => { value.resolutions.unapproved = '1.0.0'; },
    (value) => { value.libraryPeerDependenciesMeta['@angular/core'] = { optional: false }; },
    (value) => { value.libraryOverrides['@angular/core'] = '1.0.0'; },
  ]) {
    const changed = structuredClone(actual);
    change(changed);
    assert.throws(() => compatibility.validateCurrentCore(changed, current), /core/i);
  }
});

test('Core host profiles preserve the source consumer resolutions without importing Core development overrides', () => {
  const currentCore = fixture('core-current-contract.json');
  const expectedLmdbResolutions = {
    lmdb: '3.5.12',
    '@lmdb/lmdb-darwin-arm64': '3.5.12',
    '@lmdb/lmdb-darwin-x64': '3.5.12',
    '@lmdb/lmdb-linux-arm': '3.5.12',
    '@lmdb/lmdb-linux-arm64': '3.5.12',
    '@lmdb/lmdb-linux-x64': '3.5.12',
    '@lmdb/lmdb-win32-arm64': '3.5.12',
    '@lmdb/lmdb-win32-x64': '3.5.12',
  };
  const contractLmdbResolutions = Object.fromEntries(Object.entries(currentCore.resolutions).filter(([name]) => name === 'lmdb' || name.startsWith('@lmdb/')));
  assert.deepEqual(contractLmdbResolutions, expectedLmdbResolutions);

  const library = JSON.parse(readFileSync(new URL('../projects/core-lib/package.json', import.meta.url), 'utf8'));
  assert.equal(library.resolutions, undefined, 'The published library manifest must not force consumer dependency selections');
  const coreHost = hostManifest(manifest, fixture('profiles.json').core_angular22);
  const aoHost = fixture('profiles.json').profiles.find((profile) => profile.id === 'rpx-xui-approve-org');
  assert.deepEqual(coreHost.resolutions, aoHost.host_resolutions, 'The synthetic Core Angular 22 host must preserve AO-owned resolutions');
  assert.equal(coreHost.resolutions.lmdb, undefined, 'Core development-only LMDB fixes must not enter the consumer host');
});

test('prospective concrete peer selections must satisfy the current declared range', () => {
  const current = fixture('core-current-contract.json');
  const actual = structuredClone(current);
  delete actual.scope;
  const dependencyLedger = fixture('dependency-ledger.json');
  for (const version of ['8.1.0', '8.2.0', '8.3.0']) {
    const proposal = structuredClone(manifest);
    proposal.dependencies['reflect-metadata'] = '0.2.2';
    proposal.peerDependencies.helmet = version;
    compatibility.validateCurrentCore(actual, current, proposal, dependencyLedger);
  }
  for (const version of ['7.0.0', '9.0.0', '8.3.1-beta.1', '^8.3.0', 'latest']) {
    const proposal = structuredClone(manifest);
    proposal.dependencies['reflect-metadata'] = '0.2.2';
    proposal.peerDependencies.helmet = version;
    assert.throws(() => compatibility.validateCurrentCore(actual, current, proposal, dependencyLedger), /Prospective peer/);
  }
});

test('current artifact mode preserves built metadata while prospective mode overlays the planned graph', () => {
  const built = { name: '@hmcts/rpx-xui-core-lib', exports: { './node': './node/index.js' }, peerDependencies: { express: '^5.3.0' } };
  const planned = { peerDependencies: { express: '5.3.0', '@angular/upgrade': '20.3.35' } };
  assert.deepEqual(compatibility.matrixArtifactManifest(built, planned, 'current'), built);
  assert.deepEqual(compatibility.matrixArtifactManifest(built, planned, 'prospective'), { ...built, ...planned });
  assert.deepEqual(compatibility.matrixArtifactManifest(built, planned, 'replacement'), built);
  assert.throws(() => compatibility.matrixArtifactManifest(built, planned, 'other'), /mode/i);
});

test('current artifact host uses delivered peers without injecting prospective-only providers', () => {
  const built = { peerDependencies: { express: '^5.3.0' } };
  const planned = { peerDependencies: { express: '5.3.0', '@angular/upgrade': '20.3.35' } };
  const actual = compatibility.matrixArtifactManifest(built, planned, 'current');
  const core = { id: 'core-angular22', actual_requirements: { express: '^5.3.0' }, locked_peer_versions: { express: '5.3.0' }, locked_toolchain: {} };
  const host = hostManifest(actual, core);
  assert.equal(host.dependencies.express, '5.3.0');
  assert.equal(host.dependencies['@angular/upgrade'], undefined);
  assert.equal(hostManifest(actual, core, {}, false).dependencies['@hmcts/rpx-xui-core-lib'], undefined);
  assert.equal(host.dependencies['@hmcts/rpx-xui-core-lib'], 'file:./prospective.tgz');
});

test('matrix CLI rejects unknown or duplicate artifact options before executing the matrix', () => {
  for (const args of [
    ['--unknown'], ['--current', '--current'], ['--candidate', 'candidate.tgz'],
    ['--replacement', '--replacement'], ['--replacement', '--current'],
    ['--current', '--approvals', 'file'], ['--current', '--candidate', ''],
    ['--current', '--candidate', 'candidate.tgz', '--approvals'],
    ['--current', '--candidate', 'candidate.tgz', '--candidate', 'second.tgz']
  ]) {
    const result = spawnSync(process.execPath, ['scripts/check-compatibility.mjs', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Usage:/);
    assert.doesNotMatch(result.stdout, /Checking core:/);
  }
});

test('Core viewer peer admits the Angular 22 Media Viewer cohorts', () => {
  const library = JSON.parse(readFileSync(new URL('../projects/core-lib/package.json', import.meta.url), 'utf8'));
  const range = library.peerDependencies['@hmcts/media-viewer'];
  assert.equal(range, '4.2.50-upgrade-angular-22.0 || 4.2.50-exui-5327-a22.1 || 4.2.50-exui-5327-a22.2');
  assert.equal(semver.satisfies('4.2.50', range), false);
  assert.equal(semver.satisfies('4.2.50-exui-5327-a22.1', range), true);
  assert.equal(semver.satisfies('4.2.50-exui-5327-a22.2', range), true);
  assert.equal(semver.satisfies('4.2.50-exui-5327-a22.3', range), false);
  assert.equal(semver.satisfies('4.2.50-upgrade-angular-22.0', range), true);
  assert.equal(library.peerDependenciesMeta['@hmcts/media-viewer'].optional, true);
});

test('current registry facts keep Media Viewer and ngx-editor peer conflicts visible', () => {
  const facts = fixture('published-package-facts.json');
  const historicalViewer = facts.find((entry) => entry.name === '@hmcts/media-viewer' && entry.version === '4.2.49');
  const viewer = facts.find((entry) => entry.name === '@hmcts/media-viewer' && entry.version === '4.2.50');
  const editor = facts.find((entry) => entry.name === 'ngx-editor' && entry.version === '19.1.1');
  assert.ok(historicalViewer, 'Historical Media Viewer 4.2.49 must retain its registry snapshot');
  assert.ok(viewer, 'Current consumer Media Viewer release must have a recorded registry snapshot');
  assert.ok(editor, 'Approve Org ngx-editor release must have a recorded registry snapshot');
  assert.equal(historicalViewer.peerDependencies['rpx-xui-translation'], '1.2.18');
  assert.equal(viewer.peerDependencies['rpx-xui-translation'], '1.2.18');
  assert.equal(historicalViewer.dependencies['mutable-div'], '^2.0.0');
  assert.equal(viewer.dependencies['mutable-div'], undefined);
  assert.equal(editor.peerDependencies['@angular/core'], '>=22.0.0');
});


test('native numeric peer summaries cannot be hidden by an identical baseline', () => {
  const warning = JSON.stringify({ type: 'warning', name: 86, data: 'Some peer dependencies are incorrectly met' });
  assert.deepEqual(newPeerDiagnostics(warning, warning), []);
  assert.deepEqual(compatibility.peerDiagnostics(warning), ['Some peer dependencies are incorrectly met']);
  for (const output of [{ stdout: warning, stderr: '' }, { stdout: '', stderr: warning }]) {
    assert.throws(() => checkInstallResult({ status: 0, ...output }), /peer/);
  }
});

test('the current Core contract matches its actual source manifests, lock and build configuration', () => {
  const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const json = name => JSON.parse(read(name));
  const root = json('package.json');
  const library = json('projects/core-lib/package.json');
  const lock = yaml.load(read('yarn.lock'));
  const actual = compatibility.currentCoreProjection(
    root, library, json('projects/core-lib/ng-package.json'),
    yaml.load(read('.yarnrc.yml')), lock, json('projects/core-lib/node/package.json')
  );
  compatibility.validateCurrentCore(actual, fixture('core-current-contract.json'));

  const ccpay = '@hmcts/ccpay-web-component';
  assert.equal(root.devDependencies[ccpay], '6.6.2-cme-1202-angular-22.1');
  const ccpayPeerRange = library.peerDependencies[ccpay];
  assert.equal(ccpayPeerRange, '6.6.2-cme-1202-angular-22.1 || 6.6.3-cme-1202-angular-22.3 || 6.6.3-cme-1202-angular-22.4');
  assert.equal(semver.satisfies('6.5.28', ccpayPeerRange), false);
  assert.equal(semver.satisfies('6.6.1', ccpayPeerRange), false);
  assert.equal(semver.satisfies('6.6.2-cme-1202-angular-22.1', ccpayPeerRange), true);
  assert.equal(semver.satisfies('6.6.3-cme-1202-angular-22.3', ccpayPeerRange), true);
  assert.equal(semver.satisfies('6.6.3-cme-1202-angular-22.4', ccpayPeerRange), true);
  assert.equal(semver.satisfies('6.6.3-cme-1202-angular-22.5', ccpayPeerRange), false);
  assert.equal(semver.satisfies('6.6.2', ccpayPeerRange), false);
  const payment = Object.entries(lock).find(([key]) => key.split(', ').includes(`${ccpay}@npm:6.6.2-cme-1202-angular-22.1`))?.[1];
  assert.equal(payment?.resolution, `${ccpay}@npm:6.6.2-cme-1202-angular-22.1`, 'Missing locked CCPay selection');
  assert.equal(require(`${ccpay}/package.json`).version, '6.6.2-cme-1202-angular-22.1');
});
