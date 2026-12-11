const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { eligibleWorkflowRuns, exactAttemptArtifact, hasExpiredAttemptArtifact, forEachJsonPage, isAncestorOfMaster, downloadArtifact, odhinSourceFromArtifact, ARTIFACT_PREFIX } = require('../../scripts/reconcile-odhin-history.cjs');
const { publishReport } = require('./odhin-site-publisher.cjs');

const masterSha = 'a'.repeat(40);
const priorSha = 'b'.repeat(40);

test('Pages reconciliation reads Odhín reports from the consolidated artifact and legacy artifacts', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-artifact-layout-'));
  try {
    const legacy = path.join(root, 'legacy');
    fs.mkdirSync(path.join(legacy, 'browser'), { recursive: true });
    fs.writeFileSync(path.join(legacy, 'browser', 'index.html'), '<html></html>');
    assert.equal(odhinSourceFromArtifact(legacy), legacy);

    const consolidated = path.join(root, 'consolidated');
    const nested = path.join(consolidated, 'evidence', 'build', 'test-results', 'odhin');
    fs.mkdirSync(path.join(nested, 'browser'), { recursive: true });
    fs.writeFileSync(path.join(nested, 'browser', 'index.html'), '<html></html>');
    assert.equal(odhinSourceFromArtifact(consolidated), nested);

    const validationOnly = path.join(root, 'validation-only');
    fs.mkdirSync(path.join(validationOnly, 'evidence', 'build', 'test-results', 'odhin'), { recursive: true });
    fs.writeFileSync(path.join(validationOnly, 'validation-report.html'), '<html>validation only</html>');
    assert.equal(odhinSourceFromArtifact(validationOnly), null, 'a consolidated validation report without browser Odhín output is not a report artifact');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function sourceRun(overrides = {}) {
  return {
    id: 123,
    run_attempt: 2,
    head_sha: priorSha,
    head_branch: 'master',
    head_repository: { full_name: 'hmcts/rpx-xui-core-lib' },
    event: 'push',
    status: 'completed',
    conclusion: 'success',
    ...overrides
  };
}

test('reconciliation accepts only completed, unarchived-eligible master pushes and manual runs ancestral to current master', () => {
  const candidates = [
    sourceRun({ id: 102 }),
    sourceRun({ id: 101, event: 'workflow_dispatch' }),
    sourceRun({ id: 103, conclusion: 'cancelled' }),
    sourceRun({ id: 104, head_branch: 'feature/x' }),
    sourceRun({ id: 105, event: 'pull_request' }),
    sourceRun({ id: 106, head_repository: { full_name: 'fork/rpx-xui-core-lib' } }),
    sourceRun({ id: 107, head_sha: 'c'.repeat(40) }),
    sourceRun({ id: 108, status: 'in_progress' })
  ];
  const ancestral = new Set([priorSha]);
  const result = eligibleWorkflowRuns(candidates, {
    repository: 'hmcts/rpx-xui-core-lib',
    branch: 'master',
    masterSha,
    isAncestor: sha => ancestral.has(sha)
  });

  assert.deepEqual(result.map(run => [run.id, run.attempt]), [['101', '2'], ['102', '2']]);
});

test('source-run ancestry is checked against the checked-out current master commit', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-ancestry-'));
  const git = (...args) => execFileSync('git', ['-C', directory, ...args], { encoding: 'utf8' }).trim();
  const commit = message => {
    git('add', '-A');
    execFileSync('git', ['-C', directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', message], { stdio: 'ignore' });
    return git('rev-parse', 'HEAD');
  };
  try {
    execFileSync('git', ['init', '--initial-branch=master', directory], { stdio: 'ignore' });
    fs.writeFileSync(path.join(directory, 'master.txt'), 'first');
    const ancestor = commit('first master commit');
    fs.writeFileSync(path.join(directory, 'master.txt'), 'second');
    const head = commit('second master commit');
    git('checkout', '-q', '--orphan', 'unrelated');
    fs.rmSync(path.join(directory, 'master.txt'));
    fs.writeFileSync(path.join(directory, 'unrelated.txt'), 'unrelated');
    const unrelated = commit('unrelated commit');

    assert.equal(isAncestorOfMaster(ancestor, head, directory), true);
    assert.equal(isAncestorOfMaster(unrelated, head, directory), false);
    assert.equal(isAncestorOfMaster('d'.repeat(40), head, directory), false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('source-run ancestry checks do not execute Git resolved from PATH', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-git-path-shadow-'));
  const shadow = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-git-shadow-bin-'));
  const marker = path.join(directory, 'shadow-executed');
  const previousPath = process.env.PATH;
  const previousMarker = process.env.ODHIN_GIT_SHADOW_MARKER;
  try {
    fs.writeFileSync(path.join(shadow, 'git'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$ODHIN_GIT_SHADOW_MARKER"\nexec /usr/bin/git "$@"\n', { mode: 0o755 });
    execFileSync('/usr/bin/git', ['init', '--initial-branch=master', directory], { stdio: 'ignore' });
    const git = (...args) => execFileSync('/usr/bin/git', ['-C', directory, ...args], { encoding: 'utf8' }).trim();
    fs.writeFileSync(path.join(directory, 'master.txt'), 'first'); git('add', '-A');
    execFileSync('/usr/bin/git', ['-C', directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'first'], { stdio: 'ignore' });
    const ancestor = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(directory, 'master.txt'), 'second'); git('add', '-A');
    execFileSync('/usr/bin/git', ['-C', directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'second'], { stdio: 'ignore' });
    const head = git('rev-parse', 'HEAD');
    process.env.PATH = `${shadow}${path.delimiter}${previousPath ?? ''}`;
    process.env.ODHIN_GIT_SHADOW_MARKER = marker;
    assert.equal(isAncestorOfMaster(ancestor, head, directory), true);
    assert.equal(fs.existsSync(marker), false, 'Git must resolve to the trusted executable rather than PATH');
  } finally {
    if (previousPath === undefined) delete process.env.PATH; else process.env.PATH = previousPath;
    if (previousMarker === undefined) delete process.env.ODHIN_GIT_SHADOW_MARKER; else process.env.ODHIN_GIT_SHADOW_MARKER = previousMarker;
    fs.rmSync(directory, { recursive: true, force: true });
    fs.rmSync(shadow, { recursive: true, force: true });
  }
});

test('reconciliation binds downloaded report artifacts to the source run attempt', () => {
  const run = { id: '123', attempt: '2', sha: priorSha, branch: 'master' };
  const artifacts = [
    { id: 1, name: `${ARTIFACT_PREFIX}1`, expired: false },
    { id: 2, name: `${ARTIFACT_PREFIX}2`, expired: true },
    { id: 3, name: `${ARTIFACT_PREFIX}2`, expired: false, workflow_run: { id: 123, head_sha: priorSha, head_branch: 'master' } }
  ];
  assert.equal(exactAttemptArtifact(artifacts, run).id, 3);
  assert.equal(exactAttemptArtifact(artifacts.slice(0, 2), run), null);
  assert.throws(() => exactAttemptArtifact([
    { id: 4, name: `${ARTIFACT_PREFIX}2`, expired: false, workflow_run: { id: 123, head_sha: 'd'.repeat(40), head_branch: 'master' } }
  ], run), /metadata does not match/);
  assert.throws(() => exactAttemptArtifact([
    { id: 4, name: `${ARTIFACT_PREFIX}2`, expired: false },
    { id: 5, name: `${ARTIFACT_PREFIX}2`, expired: false }
  ], run), /Multiple Odhín artifacts/);
});

test('first-attempt lookup accepts the legacy report artifact name only for attempt one', () => {
  const legacy = [{ id: 9, name: 'core-lib-odhin', expired: false }];
  assert.equal(exactAttemptArtifact(legacy, { id: '123', attempt: '1', sha: priorSha, branch: 'master' }).id, 9);
  assert.equal(exactAttemptArtifact(legacy, { id: '123', attempt: '2', sha: priorSha, branch: 'master' }), null);
  assert.equal(hasExpiredAttemptArtifact([{ id: 10, name: 'core-lib-odhin', expired: true }], { id: '123', attempt: '1', sha: priorSha, branch: 'master' }), true);
});

test('workflow run pages are fetched sequentially with a per-page output bound', () => {
  const calls = [];
  const large = 'x'.repeat(2 * 1024 * 1024);
  const pages = [];
  forEachJsonPage('repos/hmcts/rpx-xui-core-lib/actions/workflows/777/runs?per_page=100', (value) => pages.push(value), (command, args, options) => {
    calls.push({ command, args, options });
    const page = Number(new URL(`https://example.invalid/${args.at(-1)}`).searchParams.get('page'));
    assert.ok(options.maxBuffer >= 2 * 1024 * 1024, 'the explicit per-page output limit must cover a 2 MiB API response');
    return JSON.stringify({ workflow_runs: Array.from({ length: page === 1 ? 100 : 1 }, (_, index) => ({ id: `${page}-${index}` })), diagnostic: page === 1 ? large : '' });
  });
  assert.equal(pages.length, 2);
  assert.equal(pages[0].workflow_runs.length, 100);
  assert.equal(pages[1].workflow_runs.length, 1);
  assert.match(calls[0].args.at(-1), /page=1/);
  assert.match(calls[1].args.at(-1), /page=2/);
  assert.ok(calls.every(call => !call.args.includes('--slurp') && !call.args.includes('--paginate')));
});

test('a later reconciliation archives missing eligible reports from their exact attempts', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-reconciliation-integration-'));
  const repositoryDir = path.join(directory, 'repository');
  const archiveDir = path.join(directory, 'archive');
  const fixtureDir = path.join(directory, 'artifact');
  const summaryFile = path.join(directory, 'summary');
  const outputFile = path.join(directory, 'output');
  fs.mkdirSync(repositoryDir);
  const git = (...args) => execFileSync('git', ['-C', repositoryDir, ...args], { encoding: 'utf8' }).trim();
  try {
    execFileSync('git', ['init', '--initial-branch=master', repositoryDir], { stdio: 'ignore' });
    fs.writeFileSync(path.join(repositoryDir, 'master.txt'), 'commit');
    git('add', '-A');
    execFileSync('git', ['-C', repositoryDir, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'master'], { stdio: 'ignore' });
    const sha = git('rev-parse', 'HEAD');

    const makeSource = (sourceDir, marker) => {
      const browser = path.join(sourceDir, 'browser');
      fs.mkdirSync(path.join(browser, 'presentation'), { recursive: true });
      fs.mkdirSync(path.join(browser, 'js'));
      fs.writeFileSync(path.join(browser, 'index.html'), `<html><body><div id="odhin-feature-summary">Tests</div><script id="core-lib-report-ui" src="./presentation/report.js"></script><p>${marker}</p></body></html>`);
      for (const asset of ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js']) fs.writeFileSync(path.join(browser, asset), 'asset');
    };
    const archivedSource = path.join(directory, 'previous-source');
    makeSource(archivedSource, 'run 51');
    publishReport({ sourceDir: archivedSource, siteDir: archiveDir, rawBranch: 'master', runKey: '51-attempt-1', runId: '51', runAttempt: '1', sha, runUrl: 'https://github.com/hmcts/rpx-xui-core-lib/actions/runs/51/attempts/1' });
    makeSource(fixtureDir, 'run 52');
    const artifactZip = path.join(directory, 'fixture.zip');
    const zipResult = spawnSync('python3', ['-c', 'import os,sys,zipfile; root,out=sys.argv[1:]; z=zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED); [z.write(os.path.join(base,name),os.path.relpath(os.path.join(base,name),root)) for base,_,names in os.walk(root) for name in names]; z.close()', fixtureDir, artifactZip], { encoding: 'utf8' });
    assert.equal(zipResult.status, 0, zipResult.stderr);
    const artifactBytes = fs.readFileSync(artifactZip);
    const invalidArtifactDir = path.join(directory, 'validation-only-artifact');
    fs.mkdirSync(path.join(invalidArtifactDir, 'evidence', 'build', 'test-results', 'odhin'), { recursive: true });
    fs.writeFileSync(path.join(invalidArtifactDir, 'validation-report.html'), '<html>validation only</html>');
    const invalidArtifactZip = path.join(directory, 'validation-only.zip');
    const invalidZipResult = spawnSync('python3', ['-c', 'import os,sys,zipfile; root,out=sys.argv[1:]; z=zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED); [z.write(os.path.join(base,name),os.path.relpath(os.path.join(base,name),root)) for base,_,names in os.walk(root) for name in names]; z.close()', invalidArtifactDir, invalidArtifactZip], { encoding: 'utf8' });
    assert.equal(invalidZipResult.status, 0, invalidZipResult.stderr);
    const invalidArtifactBytes = fs.readFileSync(invalidArtifactZip);
    const artifactMetadata = (id, attempt, runId, bytes = artifactBytes) => ({
      id, name: `${ARTIFACT_PREFIX}${attempt}`, expired: false, size_in_bytes: bytes.length,
      digest: `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`,
      workflow_run: { id: runId, head_sha: sha, head_branch: 'master' }
    });

    const run = (id, attempt, conclusion = 'success') => ({ id, run_attempt: attempt, head_sha: sha, head_branch: 'master', head_repository: { full_name: 'hmcts/rpx-xui-core-lib' }, event: 'push', status: 'completed', conclusion });
    const calls = [];
    let exposeLateAttempt = false;
    const execute = (command, args, options = {}) => {
      calls.push([command, args]);
      if (command === 'gh' && args[0] === 'api') {
        const apiPath = args[1];
        if (apiPath.includes('/actions/workflows/')) return JSON.stringify({ workflow_runs: [run(51, 1), run(52, 2, 'failure'), run(53, 2), run(54, 1, 'failure'), run(55, 1)] });
        if (apiPath.includes('/actions/artifacts?name=core-lib-odhin-attempt-1')) return JSON.stringify({ artifacts: exposeLateAttempt ? [{ id: 531, name: `${ARTIFACT_PREFIX}1`, expired: false, workflow_run: { id: 53, head_sha: sha, head_branch: 'master' } }] : [] });
        if (apiPath.includes('/actions/artifacts?name=core-lib-odhin&')) return JSON.stringify({ artifacts: [] });
        if (apiPath.includes('/actions/runs/52/artifacts')) return JSON.stringify({ artifacts: [artifactMetadata(520, 2, 52)] });
        if (apiPath.includes('/actions/runs/53/artifacts')) return JSON.stringify({ artifacts: [] });
        if (apiPath.includes('/actions/runs/54/artifacts')) return JSON.stringify({ artifacts: [artifactMetadata(540, 1, 54, invalidArtifactBytes)] });
        if (apiPath.includes('/actions/runs/55/artifacts')) return JSON.stringify({ artifacts: [artifactMetadata(550, 1, 55)] });
        if (apiPath.endsWith('/actions/artifacts/520/zip') || apiPath.endsWith('/actions/artifacts/531/zip') || apiPath.endsWith('/actions/artifacts/550/zip')) {
          fs.writeSync(options.stdio[1], artifactBytes);
          return '';
        }
        if (apiPath.endsWith('/actions/artifacts/540/zip')) {
          fs.writeSync(options.stdio[1], invalidArtifactBytes);
          return '';
        }
        throw new Error(`Unexpected GitHub API path: ${apiPath}`);
      }
      if (command === 'python3') {
        const result = spawnSync(command, args, { cwd: options.cwd, encoding: 'utf8' });
        if (result.status !== 0) throw new Error(result.stderr || `Extractor exited ${result.status}`);
        return result.stdout;
      }
      throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
    };

    const reconcile = require('../../scripts/reconcile-odhin-history.cjs').reconcile;
    let clock = Date.parse('2026-12-04T10:00:00.000Z');
    const options = {
      repository: 'hmcts/rpx-xui-core-lib', branch: 'master', workflowId: '777', masterSha: sha,
      serverUrl: 'https://github.com', archiveDir, summaryFile, outputFile, cwd: repositoryDir, execute, now: () => clock
    };
    const result = reconcile(options);

    assert.deepEqual(result.archived.map(run => [run.id, run.attempt]), [['52', '2'], ['55', '1']]);
    assert.deepEqual(result.alreadyArchived.map(run => run.id), ['51']);
    assert.deepEqual(result.unavailable.map(run => [run.id, run.attempt]), [['52', '1'], ['53', '1'], ['53', '2']]);
    assert.deepEqual(result.invalid.map(run => [run.id, run.attempt]), [['54', '1']]);
    assert.equal(result.reportCount, 3);
    assert.ok(fs.existsSync(path.join(archiveDir, 'reports/master/runs/52-attempt-2/odhin-run.json')));
    assert.ok(fs.existsSync(path.join(archiveDir, 'reports/master/runs/55-attempt-1/odhin-run.json')),
      'a later valid run is archived after an unusable artifact is skipped');
    assert.match(fs.readFileSync(summaryFile, 'utf8'), /no unexpired exact-attempt report artifact: 3/);
    assert.match(fs.readFileSync(outputFile, 'utf8'), /publish=true/);
    assert.match(fs.readFileSync(summaryFile, 'utf8'), /Report artifacts without a browser Odhín index: 1/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(archiveDir, '.odhin-reconciliation-state.json'), 'utf8')).runs['54-attempt-1'].terminalReason, 'invalid-report-artifact',
      'a complete validation-only artifact is terminal and will not abort future history scans');
    const artifactLookups = () => calls.filter(([command, args]) => command === 'gh' && args[0] === 'api' && /\/actions\/(runs\/\d+\/artifacts|artifacts\?name=)/.test(args[1])).length;
    const firstLookupCount = artifactLookups();
    // An archive push may have succeeded before Pages upload/deployment failed.
    const retryOutput = path.join(directory, 'retry-output');
    const sameWindow = reconcile({ ...options, summaryFile: undefined, outputFile: retryOutput });
    assert.equal(sameWindow.archived.length, 0);
    assert.match(fs.readFileSync(retryOutput, 'utf8'), /archive_changed=false/);
    assert.match(fs.readFileSync(retryOutput, 'utf8'), /publish=true/, 'a durable archive must remain deployable on retry');
    assert.equal(sameWindow.deferred.length, 3);
    assert.deepEqual(sameWindow.invalid.map(run => [run.id, run.attempt]), [['54', '1']],
      'the terminally invalid artifact remains reported as invalid rather than falsely deferred for recheck');
    assert.equal(artifactLookups(), firstLookupCount, 'deferred run attempts must not be queried on every publisher run');

    exposeLateAttempt = true;
    clock += 60 * 60 * 1000;
    const recovered = reconcile({ ...options, summaryFile: undefined, outputFile: undefined });
    assert.deepEqual(recovered.archived.map(run => [run.id, run.attempt]), [['53', '1']]);
    assert.ok(fs.existsSync(path.join(archiveDir, 'reports/master/runs/53-attempt-1/odhin-run.json')),
      'an exact prefixed artifact from an earlier workflow attempt is recovered after a later retry');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('artifact download checks compressed size and digest before extraction', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-artifact-integrity-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const zip = path.join(directory, 'source.zip');
  const create = spawnSync('python3', ['-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1],"w"); z.writestr("index.html","report"); z.close()', zip], { encoding: 'utf8' });
  assert.equal(create.status, 0, create.stderr);
  const bytes = fs.readFileSync(zip);
  const destination = path.join(directory, 'out');
  fs.mkdirSync(destination);
  const execute = (command, _args, options) => {
    if (command !== 'gh') throw new Error('archive digest must be checked before extraction');
    fs.writeSync(options.stdio[1], bytes);
    return '';
  };
  assert.throws(() => downloadArtifact('hmcts/rpx-xui-core-lib', { id: 700, size_in_bytes: bytes.length, digest: `sha256:${'0'.repeat(64)}` }, destination, directory, execute), /digest differs/);
  assert.throws(() => downloadArtifact('hmcts/rpx-xui-core-lib', { id: 702, size_in_bytes: bytes.length + 1 }, destination, directory, execute), /size differs/);
  assert.equal(fs.readdirSync(destination).length, 0);
  assert.equal(fs.existsSync(`${destination}.zip`), false);
  assert.throws(() => downloadArtifact('hmcts/rpx-xui-core-lib', { id: 701, size_in_bytes: 1024 ** 3 + 1 }, destination, directory, execute), /compressed size/);
});
