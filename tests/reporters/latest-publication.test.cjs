const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { stageLatestCi } = require('../../scripts/stage-latest-odhin.cjs');
const { stageLatestReport } = require('./odhin-site-publisher.cjs');

const repository = 'hmcts/rpx-xui-core-lib';
const api = `repos/${repository}/actions`;
const workflowId = 88;
const sha = 'a'.repeat(40);
const otherSha = 'b'.repeat(40);
const headline = '<!doctype html><body><div id="odhin-feature-summary"></div><script id="core-lib-report-ui" src="./presentation/report.js"></script><a href="./source-coverage/index.html">Coverage</a></body>';
const assets = ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js'];

/** @param {{browserOnly?: boolean, coverage?: boolean}} [option] */
function reportFiles({ browserOnly = false, coverage = true } = {}) {
  const files = {
    'browser/index.html': headline,
    ...Object.fromEntries(assets.map(file => ['browser/' + file, 'browser asset']))
  };
  if (coverage) files['browser/source-coverage/index.html'] = '<body>Source coverage</body>';
  if (!browserOnly) {
    files['cache-upgrade/index.html'] = headline;
    Object.assign(files, Object.fromEntries(assets.map(file => ['cache-upgrade/' + file, 'cache asset'])));
  }
  return files;
}

/** @param {number} id @param {number} [attempt] @param {string|null} [conclusion] @param {Record<string,unknown>} [overrides] */
function sourceRun(id, attempt = 1, conclusion = 'success', overrides = {}) {
  return { id, run_attempt: attempt, status: conclusion === null ? 'in_progress' : 'completed', conclusion,
    head_sha: sha, head_branch: 'master', head_repository: { full_name: repository }, event: 'push',
    workflow_id: workflowId, ...overrides };
}

/** @param {{id: number, run_attempt: number, head_sha: string, head_branch: string}} run
 * @param {{browserOnly?: boolean, coverage?: boolean}} [report] @param {Record<string,unknown>} [overrides] */
function artifact(run, report, overrides = {}) {
  const program = [
    'import io,json,sys,zipfile',
    'archive=io.BytesIO()',
    'with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as result:',
    ' for name,content in json.load(sys.stdin).items(): result.writestr(name,content)',
    'sys.stdout.buffer.write(archive.getvalue())'
  ].join('\n');
  const bytes = execFileSync('python3', ['-c', program], { input: JSON.stringify(reportFiles(report)) });
  return {
    bytes,
    metadata: {
      id: run.id * 100 + run.run_attempt, name: `core-lib-odhin-attempt-${run.run_attempt}`, expired: false,
      size_in_bytes: bytes.length, digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
      workflow_run: { id: run.id, head_branch: run.head_branch, head_sha: run.head_sha },
      ...overrides
    }
  };
}

/** @param {{root: string, trigger: ReturnType<typeof sourceRun>, listed: ReturnType<typeof sourceRun>[],
 * attempts?: ReturnType<typeof sourceRun>[], artifacts?: ReturnType<typeof artifact>[]}} fixture */
function runPublication({ root, trigger, listed, attempts = [], artifacts = [] }) {
  /** @type {string[]} */
  const requests = [];
  /** @type {(file: string, args: string[], options: import('node:child_process').ExecFileSyncOptions) => string|Buffer} */
  const execute = (command, args, options) => {
    if (command === 'python3') return execFileSync(command, args, options);
    assert.equal(command, 'gh');
    assert.equal(args[0], 'api');
    const endpoint = new URL(args[1], 'https://api.github.com');
    const route = endpoint.pathname.slice(1);
    requests.push(route);
    if (route === `${api}/workflows/${workflowId}/runs`) {
      assert.equal(endpoint.searchParams.get('branch'), 'master');
      assert.equal(endpoint.searchParams.get('exclude_pull_requests'), 'true');
      return JSON.stringify({ workflow_runs: listed });
    }
    const detail = [...attempts, trigger].find(entry => route === `${api}/runs/${entry.id}/attempts/${entry.run_attempt}`);
    if (detail) return JSON.stringify(detail);
    const requestedRun = route.match(/\/runs\/(\d+)\/artifacts$/)?.[1];
    if (requestedRun) return JSON.stringify({ artifacts: artifacts.filter(item => String(item.metadata.workflow_run.id) === requestedRun).map(item => item.metadata) });
    if (route === `${api}/artifacts`) {
      const name = endpoint.searchParams.get('name');
      return JSON.stringify({ artifacts: artifacts.filter(item => item.metadata.name === name).map(item => item.metadata) });
    }
    const selected = artifacts.find(item => route === `${api}/artifacts/${item.metadata.id}/zip`);
    assert.ok(selected, `unexpected request ${route}`);
    assert.ok(Array.isArray(options.stdio));
    const output = options.stdio[1];
    assert.ok(typeof output === 'number');
    fs.writeFileSync(output, selected.bytes);
    return Buffer.alloc(0);
  };
  const pagesDir = path.join(root, 'pages');
  const result = stageLatestCi({
    repository, workflowId: String(workflowId), branch: 'master', masterSha: sha, serverUrl: 'https://github.com',
    sourceId: String(trigger.id), sourceAttempt: String(trigger.run_attempt), sourceSha: trigger.head_sha,
    pagesDir, cwd: root, execute, isAncestor: candidate => candidate === sha
  });
  return { result, requests, pagesDir, rootHtml: fs.readFileSync(path.join(pagesDir, 'index.html'), 'utf8') };
}

/** @param {import('node:test').TestContext} t */
function scratch(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-latest-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('a late success event publishes the newer failed run and its two verified report lanes', t => {
  const old = sourceRun(9);
  const newest = sourceRun(10, 1, 'failure');
  const good = artifact(newest);
  const { result, requests, pagesDir, rootHtml } = runPublication({
    root: scratch(t), trigger: old, listed: [old, newest], artifacts: [artifact(old), good]
  });
  assert.equal(result.latest.id, '10');
  assert.equal(result.report?.id, '10');
  assert.equal(result.report?.artifactDigest, good.metadata.digest);
  assert.equal(result.includedRuns, 1);
  assert.equal(result.stale, false);
  assert.match(rootHtml, /Latest CI status: failure/);
  assert.doesNotMatch(requests.join('\n'), /runs\/9\/artifacts/);
  const branch = path.join(pagesDir, 'reports/master');
  assert.deepEqual(fs.readdirSync(path.join(branch, 'runs')), ['10-attempt-1']);
  const run = path.join(branch, 'runs/10-attempt-1');
  assert.match(fs.readFileSync(path.join(run, 'index.html'), 'utf8'), /Report source CI status: failure/);
  assert.match(fs.readFileSync(path.join(run, 'browser/index.html'), 'utf8'), /Branch report/);
  assert.equal(fs.readFileSync(path.join(run, 'browser/source-coverage/index.html'), 'utf8'), '<body>Source coverage</body>');
  assert.ok(fs.existsSync(path.join(run, 'cache-upgrade/index.html')));
});

test('a failed attempt missing a lane keeps the previous complete report visibly stale', t => {
  const previous = sourceRun(18);
  const failed = sourceRun(20, 1, 'failure');
  const { result, rootHtml, pagesDir } = runPublication({
    root: scratch(t), trigger: failed, listed: [previous], artifacts: [artifact(previous), artifact(failed, { browserOnly: true })]
  });
  assert.equal(result.latest.id, '20', 'a completed event absent from the API list remains authoritative');
  assert.equal(result.report?.id, '18');
  assert.equal(result.stale, true);
  assert.match(rootHtml, /Latest CI status: failure/);
  assert.match(rootHtml, /actions\/runs\/20\/attempts\/1/);
  assert.match(rootHtml, /branch view retains the last verified report/);
  assert.deepEqual(fs.readdirSync(path.join(pagesDir, 'reports/master/runs')), ['18-attempt-1']);
  const branch = fs.readFileSync(path.join(pagesDir, 'reports/master/index.html'), 'utf8');
  assert.match(branch, /Showing the last verified report/);
  assert.match(branch, /tree\/odhin-reports\/reports\/master\/runs/);
});

for (const conclusion of ['cancelled', null]) {
  test(`a ${conclusion ?? 'running'} rerun uses the earlier artifact only with exact attempt identity`, t => {
    const first = sourceRun(21);
    const rerun = sourceRun(21, 2, conclusion);
    const { result, requests, rootHtml } = runPublication({
      root: scratch(t), trigger: conclusion ? rerun : first, listed: [rerun],
      attempts: [first], artifacts: [artifact(first), artifact(rerun)]
    });
    assert.deepEqual([result.latest.attempt, result.report?.attempt, result.stale], ['2', '1', true]);
    assert.match(rootHtml, conclusion ? /Latest CI status: cancelled/ : /Latest CI status: in progress/);
    assert.ok(requests.includes(`${api}/runs/21/attempts/1`));
    assert.ok(requests.includes(`${api}/artifacts/2101/zip`));
    assert.ok(!requests.includes(`${api}/artifacts/2102/zip`));
  });
}

test('wrong run metadata, absent digests, altered bytes and missing coverage are never promoted', t => {
  const invalidOwner = sourceRun(35, 1, 'failure');
  const noDigest = sourceRun(34);
  const tampered = sourceRun(33);
  const noCoverage = sourceRun(32);
  const expired = sourceRun(31);
  const { result, requests, pagesDir, rootHtml } = runPublication({
    root: scratch(t), trigger: invalidOwner, listed: [invalidOwner, noDigest, tampered, noCoverage, expired], artifacts: [
      artifact(invalidOwner, undefined, { workflow_run: { id: 35, head_sha: otherSha, head_branch: 'master' } }),
      artifact(noDigest, undefined, { digest: undefined }),
      artifact(tampered, undefined, { digest: 'sha256:' + '0'.repeat(64) }),
      artifact(noCoverage, { coverage: false }),
      artifact(expired, undefined, { expired: true })
    ]
  });
  assert.equal(result.includedRuns, 0);
  assert.equal(result.report, null);
  assert.equal(result.unavailable.length, 5);
  assert.match(rootHtml, /Latest CI status: failure/);
  assert.match(rootHtml, /No verified complete Odhín report/);
  assert.equal(fs.existsSync(path.join(pagesDir, 'reports/master/runs')), false);
  assert.ok(!requests.includes(`${api}/artifacts/3501/zip`));
  assert.ok(!requests.includes(`${api}/artifacts/3401/zip`));
  assert.ok(requests.includes(`${api}/artifacts/3301/zip`));
  assert.ok(requests.includes(`${api}/artifacts/3201/zip`));
  assert.ok(!requests.includes(`${api}/artifacts/3101/zip`));
});

test('a foreign, off-branch, untrusted-workflow or non-ancestral source cannot replace Pages', t => {
  const root = scratch(t);
  const pages = path.join(root, 'pages');
  fs.mkdirSync(pages);
  fs.writeFileSync(path.join(pages, 'index.html'), 'existing Pages');
  for (const overrides of [{ head_sha: otherSha }, { head_branch: 'other' }, { workflow_id: 800 },
    { head_repository: { full_name: 'fork/rpx-xui-core-lib' } }, { event: 'pull_request' }]) {
    assert.throws(() => runPublication({ root, trigger: sourceRun(88, 1, 'success', overrides), listed: [] }),
      /attempt did not match/);
    assert.equal(fs.readFileSync(path.join(pages, 'index.html'), 'utf8'), 'existing Pages');
  }
});

test('a byte-budget failure retains the previous staged site', t => {
  const root = scratch(t);
  const pages = path.join(root, 'pages');
  fs.mkdirSync(pages);
  fs.writeFileSync(path.join(pages, 'index.html'), 'existing Pages');
  const latest = { id: '1', attempt: '1', branch: 'master', sha, status: 'completed', conclusion: 'failure' };
  assert.throws(() => stageLatestReport({ pagesDir: pages, latest, repositoryUrl: 'https://github.com/' + repository,
    maxBytes: 10 }), /exceeds.*Pages budget/);
  assert.equal(fs.readFileSync(path.join(pages, 'index.html'), 'utf8'), 'existing Pages');
});
