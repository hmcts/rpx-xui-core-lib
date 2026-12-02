const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const yaml = require('js-yaml');

const workflow = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/odhin-pages.yml'), 'utf8'));
const ciWorkflow = yaml.load(readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8'));
const locateArtifact = workflow.jobs.publish.steps.find((step) => step.name === "Locate this run's report artifact");
const wait = workflow.jobs.publish.steps.find((step) => step.name === 'Wait for Pages artifact visibility');
const ciSteps = ciWorkflow.jobs.build.steps;

test('Pages publisher is limited to master and excludes cancelled source runs', () => {
  assert.deepEqual(workflow.on.workflow_run.branches, ['master']);
  assert.match(workflow.jobs.publish.if, /workflow_run\.conclusion != 'cancelled'/);
});

test('source CI validates and retains browser reports after the contract command fails', () => {
  for (const name of ['Validate available Odhín reports', 'Retain Odhín reports, including failed tests']) {
    const step = ciSteps.find((candidate) => candidate.name === name);
    assert.ok(step, `CI needs the ${name} step`);
    assert.match(step.if, /always\(\)/, `${name} must run after a failed test command`);
    assert.match(step.if, /hashFiles\('test-results\/odhin\/\*\/index\.html'\)/);
  }
});

test('CI allows final required-report verification to finish before the build job expires', () => {
  const build = ciWorkflow.jobs.build;
  const contracts = build.steps.find((step) => step.name === 'Build and verify required contracts');
  assert.ok(contracts, 'CI must run the required-contract gate');
  assert.ok(contracts['timeout-minutes'] >= 55, 'the report verification needs time after the test sequence');
  assert.ok(build['timeout-minutes'] >= contracts['timeout-minutes'] + 10,
    'the build job needs room to retain and link evidence after contract verification');
});

test('eligible source runs skip publication cleanly when no Odhín artifact was generated', () => {
  assert.ok(locateArtifact, 'Pages workflow needs an artifact lookup step');
  const dir = mkdtempSync(join(tmpdir(), 'core-pages-missing-report-'));
  try {
    writeFileSync(join(dir, 'gh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const summary = join(dir, 'summary');
    const output = join(dir, 'output');
    const result = spawnSync('bash', ['-c', locateArtifact.run], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'hmcts/rpx-xui-core-lib', SOURCE_RUN: '42' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /::error::/);
    assert.match(readFileSync(output, 'utf8'), /available=false/);
    assert.match(readFileSync(summary, 'utf8'), /Open source run/);
    assert.match(readFileSync(summary, 'utf8'), /No browser Odhín artifact was generated/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('eligible source runs enable publication when their Odhín artifact exists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'core-pages-report-present-'));
  try {
    writeFileSync(join(dir, 'gh'), '#!/bin/sh\nprintf "12345\\n"\n', { mode: 0o755 });
    const output = join(dir, 'output');
    const result = spawnSync('bash', ['-c', locateArtifact.run], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(dir, 'summary'), GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'hmcts/rpx-xui-core-lib', SOURCE_RUN: '42' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(output, 'utf8'), /available=true/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
