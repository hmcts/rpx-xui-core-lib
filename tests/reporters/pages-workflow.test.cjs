const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const yaml = require('js-yaml');

const workflow = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/odhin-pages.yml'), 'utf8'));
const ciWorkflow = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8'));
const stagePages = workflow.jobs.publish.steps.find((step) => step.name === 'Stage the latest Odhín report view');
const freshness = workflow.jobs.publish.steps.find((step) => step.id === 'freshness');
const pagesUpload = workflow.jobs.publish.steps.find((step) => step.name === 'Upload report site');
const pagesDeploy = workflow.jobs.publish.steps.find((step) => step.name === 'Deploy report site');
const wait = workflow.jobs.publish.steps.find((step) => step.name === 'Wait for Pages artifact visibility');
const ciSteps = ciWorkflow.jobs.build.steps;

test('Pages publisher stages only trusted default-branch CI attempts and cannot write the archive', () => {
  assert.deepEqual(workflow.on.workflow_run.branches, ['master']);
  assert.deepEqual(workflow.on.workflow_run.types, ['completed']);
  assert.match(workflow.jobs.publish.if, /workflow_run\.head_repository\.full_name == github\.repository/);
  assert.match(workflow.jobs.publish.if, /workflow_run\.head_branch == github\.event\.repository\.default_branch/);
  assert.match(workflow.jobs.publish.if, /workflow_run\.event == 'push'.*workflow_run\.event == 'workflow_dispatch'/);
  assert.doesNotMatch(workflow.jobs.publish.if, /conclusion/, 'cancelled attempts still update the visible CI status');
  assert.equal(workflow.concurrency, undefined);
  assert.equal(workflow.jobs.publish.concurrency['cancel-in-progress'], false);
  assert.equal(workflow.jobs.publish.steps[0].with['fetch-depth'], 0, 'ancestry checks need the current default branch history');
  assert.equal(workflow.jobs.publish.steps[0].with['persist-credentials'], false);
  assert.equal(workflow.jobs.publish.permissions.contents, 'read');
  assert.equal(workflow.jobs.publish.permissions.actions, 'read');
  const ancestry = workflow.jobs.publish.steps.find(step => step.name === 'Verify source commit belongs to the default branch');
  assert.match(ancestry.run, /identical\|behind/);
  assert.match(stagePages.run, /stage-latest-odhin\.cjs/);
  assert.equal(pagesUpload.with.path, 'odhin-pages');
  for (const step of workflow.jobs.publish.steps) {
    assert.doesNotMatch(step.run ?? '', /git.*(?:clone|push)|ARCHIVE_DIR|archive_changed|reconcile-odhin-history/);
  }
});

test('Pages deployment has enough time to finish syncing the report site', () => {
  assert.ok(pagesDeploy, 'Pages workflow needs a deployment step');
  assert.ok(pagesDeploy.with, 'Pages deployment needs explicit inputs');
  assert.equal(pagesDeploy.with.timeout, 1_800_000,
    'the deploy action timeout is independent of the workflow job timeout');
  assert.ok(pagesDeploy.with.timeout < workflow.jobs.publish['timeout-minutes'] * 60_000,
    'the job timeout must leave room to report a deployment failure');
});

test('Pages job summary links to the consolidated report index once', () => {
  const linkStep = workflow.jobs.publish.steps.find(step => step.name === 'Link published reports');
  assert.ok(linkStep);
  assert.match(linkStep.run, /\[Odhín report index\]/);
  assert.doesNotMatch(linkStep.run, /Source CI run and downloadable evidence/);
  assert.equal((linkStep.run.match(/printf '\[/g) ?? []).length, 1);
});

test('Pages deploys the fresh report or explicit CI status page only after successful staging', () => {
  const steps = workflow.jobs.publish.steps;
  assert.ok(steps.indexOf(stagePages) < steps.indexOf(pagesUpload));
  assert.ok(steps.indexOf(pagesUpload) < steps.indexOf(pagesDeploy));
  assert.match(stagePages.run, /set -euo pipefail/);
  assert.match(stagePages.run, /Full reports online/);
  assert.equal(pagesUpload.if, undefined);
  assert.equal(steps.indexOf(freshness) + 1, steps.indexOf(pagesDeploy));
  assert.match(freshness.run, /stage-latest-odhin\.cjs pages-stage\.json/);
  assert.equal(pagesDeploy.if, "steps.freshness.outputs.deploy == 'true'");
});

test('browser Odhín reports and consolidated validation bundles use distinct attempt-bound artifact names', () => {
  const reportUpload = ciSteps.find((candidate) => candidate.name === 'Retain Odhín browser reports');
  const validationUpload = ciWorkflow.jobs['consolidated-report'].steps.find((candidate) => candidate.name === 'Retain the single consolidated report and its raw evidence');
  assert.ok(reportUpload);
  assert.equal(reportUpload.with.name, 'core-lib-odhin-attempt-${{ github.run_attempt }}');
  assert.match(reportUpload.if, /hashFiles\('test-results\/odhin\/\*\/index\.html'\)/);
  assert.equal(reportUpload.with.path, 'test-results/odhin/');
  assert.ok(validationUpload);
  assert.equal(validationUpload.with.name, 'core-lib-validation-attempt-${{ github.run_attempt }}');
  assert.match(stagePages.env.SOURCE_WORKFLOW_ID, /workflow_run\.workflow_id/);
  assert.match(stagePages.env.SOURCE_RUN_ID, /workflow_run\.id/);
  assert.match(stagePages.env.SOURCE_RUN_ATTEMPT, /workflow_run\.run_attempt/);
  assert.match(stagePages.env.SOURCE_SHA, /workflow_run\.head_sha/);
});

test('source CI validates and retains browser reports after the contract command fails', () => {
  for (const name of ['Validate available Odhín reports', 'Retain test evidence']) {
    const step = ciSteps.find((candidate) => candidate.name === name);
    assert.ok(step, `CI needs the ${name} step`);
    assert.match(step.if, /always\(\)/, `${name} must run after a failed test command`);
    if (name === 'Validate available Odhín reports') assert.match(step.if, /hashFiles\('test-results\/odhin\/\*\/index\.html'\)/);
    else assert.match(step.with.path, /test-results\//, 'the build evidence artifact contains Odhín reports');
  }
  const finalBundle = ciWorkflow.jobs['consolidated-report'].steps.find((candidate) => candidate.name === 'Retain the single consolidated report and its raw evidence');
  assert.ok(finalBundle, 'the final report artifact is retained after a failed build or audit');
  assert.match(finalBundle.if, /always\(\)/);
  const browserReport = ciSteps.find((candidate) => candidate.name === 'Retain Odhín browser reports');
  assert.ok(browserReport, 'browser reports need a dedicated artifact for Pages reconciliation');
  assert.match(browserReport.if, /always\(\)/);
});

test('CI allows final required-report verification to finish before the build job expires', () => {
  const build = ciWorkflow.jobs.build;
  const contracts = build.steps.find((step) => step.name === 'Build and verify required contracts');
  assert.ok(contracts, 'CI must run the required-contract gate');
  assert.ok(contracts['timeout-minutes'] >= 55, 'the report verification needs time after the test sequence');
  assert.ok(build['timeout-minutes'] >= contracts['timeout-minutes'] + 10,
    'the build job needs room to retain and link evidence after contract verification');
});

test('the browser reports are generated before the package admission lane can stop the sequence', () => {
  const packageJson = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'));
  const sequence = packageJson.scripts['test:all:sequence'];
  const browser = sequence.indexOf('node scripts/run-evidence-lane.mjs browser test:browser');
  const packageLane = sequence.indexOf('node scripts/run-evidence-lane.mjs package test:package');
  const cacheBrowser = sequence.indexOf('node scripts/run-evidence-lane.mjs cacheBrowser test:cache-upgrade');
  assert.ok(browser >= 0, 'browser lane must exist');
  assert.ok(packageLane >= 0, 'package lane must exist');
  assert.ok(cacheBrowser >= 0, 'cache browser lane must exist');
  assert.ok(browser < packageLane);
  assert.ok(packageLane < cacheBrowser);
});

function runWait(foundAfter, errorBefore = 0) {
  const dir = mkdtempSync(join(tmpdir(), 'core-pages-wait-'));
  try {
    const countFile = join(dir, 'count');
    writeFileSync(countFile, '0');
    writeFileSync(join(dir, 'gh'), `#!/bin/sh
[ "$1" = api ] || exit 10
[ "$2" = "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/artifacts" ] || exit 11
[ "$3" = --jq ] || exit 12
printf '%s' "$4" | grep -F ".id == $EXPECTED_ARTIFACT_ID" >/dev/null || exit 13
printf '%s' "$4" | grep -F '.name == "github-pages"' >/dev/null || exit 14
printf '%s' "$4" | grep -F '.expired == false' >/dev/null || exit 15
count=$(cat "$COUNT_FILE")
count=$((count + 1))
printf '%s' "$count" > "$COUNT_FILE"
if [ "$count" -le "$ERROR_BEFORE" ]; then exit 16; fi
if [ "$FOUND_AFTER" -gt 0 ] && [ "$count" -ge "$FOUND_AFTER" ]; then printf '12345\\n'; fi
`, { mode: 0o755 });
    const sleepFile = join(dir, 'sleep-log');
    writeFileSync(join(dir, 'sleep'), '#!/bin/sh\nprintf "%s\\n" "$1" >> "$SLEEP_FILE"\n', { mode: 0o755 });
    const result = spawnSync('bash', ['-c', wait.run], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, COUNT_FILE: countFile, FOUND_AFTER: String(foundAfter), ERROR_BEFORE: String(errorBefore), SLEEP_FILE: sleepFile, GITHUB_REPOSITORY: 'hmcts/rpx-xui-core-lib', GITHUB_RUN_ID: '42', EXPECTED_ARTIFACT_ID: '12345' },
    });
    return { ...result, attempts: Number(readFileSync(countFile, 'utf8')), sleeps: readFileSync(sleepFile, 'utf8').trim().split('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('Pages publication waits for the current run artifact to appear', () => {
  assert.ok(wait, 'Pages workflow needs an artifact visibility gate');
  const result = runWait(3, 1);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.attempts, 3);
  assert.deepEqual(result.sleeps, ['3', '3', '10']);
});

test('Pages publication fails after a bounded wait when the artifact stays absent', () => {
  assert.ok(wait, 'Pages workflow needs an artifact visibility gate');
  const result = runWait(0);
  assert.notEqual(result.status, 0);
  assert.equal(result.attempts, 20);
  assert.equal(result.sleeps.length, 19);
  assert.match(result.stderr, /github-pages artifact.*not visible/i);
});

test('publication rejects forks, PR events and other refs even when their artifact exists', () => {
  const vm = require('node:vm');
  const expression = workflow.jobs.publish.if.replace(/^\s*\$\{\{|\}\}\s*$/g, '');
  function allowed(overrides = {}, repository = 'hmcts/rpx-xui-core-lib') {
    return vm.runInNewContext(expression, { github: { repository, event: {
      repository: { default_branch: 'master' },
      workflow_run: { head_repository: { full_name: 'hmcts/rpx-xui-core-lib' }, head_branch: 'master', conclusion: 'success', event: 'push', ...overrides }
    } } });
  }
  assert.equal(allowed(), true);
  assert.equal(allowed({ event: 'workflow_dispatch' }), true);
  assert.equal(allowed({ head_repository: { full_name: 'outsider/fork' } }), false);
  assert.equal(allowed({ event: 'pull_request' }), false);
  assert.equal(allowed({ head_branch: 'feature' }), false);
  assert.equal(allowed({ conclusion: 'cancelled' }), true);
});

for (const status of ['identical', 'behind', 'ahead', 'diverged', '']) {
  test(`publication validates default-branch ancestry: ${status || 'missing'}`, () => {
    const step = workflow.jobs.publish.steps.find(item => item.name === 'Verify source commit belongs to the default branch');
    assert.ok(step, 'must verify ancestry before downloading or executing reports');
    assert.ok(workflow.jobs.publish.steps.indexOf(step) < workflow.jobs.publish.steps.indexOf(stagePages));
    const dir = mkdtempSync(join(tmpdir(), 'core-pages-ancestry-'));
    try {
      writeFileSync(join(dir, 'gh'), '#!/bin/sh\n[ "$1" = api ] || exit 10\n[ "$2" = "repos/$GITHUB_REPOSITORY/compare/$DEFAULT_BRANCH...$SOURCE_SHA" ] || exit 11\n[ "$3" = --jq ] && [ "$4" = .status ] || exit 12\nprintf "%s\\n" "$COMPARE_STATUS"\n', { mode: 0o755 });
      const result = spawnSync('bash', ['-c', step.run], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'hmcts/rpx-xui-core-lib', DEFAULT_BRANCH: 'master', SOURCE_SHA: 'a'.repeat(40), COMPARE_STATUS: status } });
      assert.equal(result.status === 0, status === 'identical' || status === 'behind', result.stderr);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('new PR runs can cancel superseded PR evidence while master evidence completes', () => {
  assert.equal(ciWorkflow.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");

  const group = (eventName, runId, pullRequestNumber) => ciWorkflow.concurrency.group.replace(/\$\{\{\s*(.*?)\s*\}\}/g,
    (_match, expression) => require('node:vm').runInNewContext(expression, { github: {
      workflow: 'Core CI', event_name: eventName, run_id: runId, ref: 'refs/heads/master',
      event: { pull_request: { number: pullRequestNumber } }
    } }));
  assert.equal(new Set([101, 102, 103].map(runId => group('push', runId))).size, 3,
    'separate master runs must not replace an older pending source run');
  assert.equal(group('pull_request', 101, 11), group('pull_request', 102, 11), 'a newer same-PR run supersedes its predecessor');
  assert.notEqual(group('pull_request', 101, 11), group('pull_request', 102, 12));
  assert.notEqual(group('push', 101), group('workflow_dispatch', 101));
  assert.notEqual(group('schedule', 101), group('workflow_dispatch', 101));
});

// A scheduled advisory check must not start the full browser migration gate.
test('daily dependency verification runs the strict audit without the build lane', () => {
  assert.deepEqual(ciWorkflow.on.schedule, [{ cron: '23 6 * * *' }]);
  assert.equal(ciWorkflow.jobs.build.if, "${{ github.event_name != 'schedule' }}");
  const audit = ciWorkflow.jobs['dependency-audit'];
  assert.equal(audit.if, undefined);
  assert.equal(audit['continue-on-error'], undefined);
  const step = audit.steps.find(item => item.name === 'Audit runtime and development vulnerabilities');
  assert.match(step.run, /--all --recursive --no-deprecations --json/);
  assert.match(step.run, /exit "\$audit_status"/);
});

test('CI verifies release and native bytes before dependency build scripts can run', () => {
  const scheduled = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/scheduled-assurance.yml'), 'utf8'));
  const compatibility = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/compatibility-matrix.yml'), 'utf8'));
  let installs = 0;
  for (const document of [ciWorkflow, scheduled, compatibility]) for (const job of Object.values(document.jobs)) {
    for (const step of job.steps ?? []) {
      if (!step.run?.includes('install --immutable')) continue;
      installs += 1;
      const release = step.run.indexOf('node scripts/verify-yarn-release.mjs');
      const install = step.run.indexOf('install --immutable --mode=skip-build');
      const verify = step.run.indexOf('node scripts/native-dependency-integrity.mjs');
      assert.ok(release >= 0 && install > release && verify > install, 'release -> scriptless install -> native integrity');
      const rebuild = step.run.indexOf('rebuild');
      assert.ok(rebuild < 0 || rebuild > verify, 'native verification precedes dependency rebuild');
    }
  }
  assert.equal(installs, 5);
});
