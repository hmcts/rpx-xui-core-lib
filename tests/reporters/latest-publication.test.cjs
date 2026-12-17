const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { stageLatestCi, verifyLatestCi, publishedState } = require('../../scripts/stage-latest-odhin.cjs');
const { stageLatestReport } = require('./odhin-site-publisher.cjs');

const repository = 'hmcts/rpx-xui-core-lib';
const api = `repos/${repository}/actions`;
const workflowId = 88;
const sha = 'a'.repeat(40);
const otherSha = 'b'.repeat(40);
const headline = '<!doctype html><body><div id="odhin-feature-summary"></div><script id="core-lib-report-ui" src="./presentation/report.js"></script><a href="./source-coverage/index.html">Coverage</a></body>';
const assets = ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js'];

/** @param {{browserOnly?: boolean, coverage?: boolean, coverageHtml?: string, reportAbsent?: boolean}} [option] */
function reportFiles({ browserOnly = false, coverage = true, coverageHtml = '<body>Source coverage</body>', reportAbsent = false } = {}) {
  if (reportAbsent) return {};
  const files = {
    'browser/index.html': headline,
    ...Object.fromEntries(assets.map(file => ['browser/' + file, 'browser asset']))
  };
  if (coverage) files['browser/source-coverage/index.html'] = coverageHtml;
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
 * @param {{browserOnly?: boolean, coverage?: boolean, coverageHtml?: string, reportAbsent?: boolean}} [report] @param {Record<string,unknown>} [overrides] */
function artifact(run, report, overrides = {}) {
  const program = [
    'import io,json,sys,zipfile',
    'archive=io.BytesIO()',
    'with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as result:',
    ' for name,content in json.load(sys.stdin).items(): result.writestr(name,content)',
    'sys.stdout.buffer.write(archive.getvalue())'
  ].join('\n');
  const name = String(overrides.name ?? 'core-lib-odhin-attempt-' + run.run_attempt);
  const prefix = name.startsWith('core-lib-validation-') ? 'evidence/build/test-results/odhin/'
    : name.startsWith('validation-foundation-evidence-') ? 'test-results/odhin/' : '';
  const files = Object.fromEntries(Object.entries(reportFiles(report)).map(([file, value]) => [prefix + file, value]));
  if (prefix) files['inline-validation-summary.html'] = '<body>Other retained validation evidence</body>';
  const bytes = execFileSync('python3', ['-c', program], { input: JSON.stringify(files) });
  return {
    bytes,
    metadata: {
      id: run.id * 100 + run.run_attempt, name, expired: false,
      size_in_bytes: bytes.length, digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
      workflow_run: { id: run.id, head_branch: run.head_branch, head_sha: run.head_sha },
      ...overrides
    }
  };
}

/** @param {{root: string, trigger: ReturnType<typeof sourceRun>, listed: ReturnType<typeof sourceRun>[],
 * attempts?: ReturnType<typeof sourceRun>[], artifacts?: ReturnType<typeof artifact>[],
 * workflow?: {id: number, path: string, name: string, state: string}, listFailure?: boolean,
 * current?: ReturnType<typeof sourceRun>[]}} fixture */
function publicationFixture({ root, trigger, listed, attempts = [], artifacts = [], workflow, listFailure = false, current = [] }) {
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
    assert.ok(options.timeout > 0);
    if (route === `${api}/workflows/ci.yml`) return JSON.stringify(workflow ??
      { id: workflowId, path: '.github/workflows/ci.yml', name: 'CI', state: 'active' });
    if (route === `${api}/workflows/${workflowId}/runs`) {
      assert.equal(endpoint.searchParams.get('branch'), 'master');
      assert.equal(endpoint.searchParams.get('exclude_pull_requests'), 'true');
      return JSON.stringify({ workflow_runs: listed });
    }
    const idMatch = route.match(/\/runs\/(\d+)$/)?.[1];
    const known = [...current, ...attempts, trigger, ...listed];
    if (idMatch) {
      const newest = known.filter(item => String(item.id) === idMatch).sort((a, b) => b.run_attempt - a.run_attempt)[0];
      assert.ok(newest, `unexpected run request ${route}`);
      return JSON.stringify(newest);
    }
    const detail = known.find(entry => route === `${api}/runs/${entry.id}/attempts/${entry.run_attempt}`);
    if (detail) return JSON.stringify(detail);
    const requestedRun = route.match(/\/runs\/(\d+)\/artifacts$/)?.[1];
    if (requestedRun) {
      if (listFailure) throw new Error('temporary artifact API failure');
      const name = endpoint.searchParams.get('name');
      assert.ok(name);
      assert.equal(endpoint.searchParams.get('per_page'), '2');
      const exact = artifacts.filter(item => String(item.metadata.workflow_run.id) === requestedRun && item.metadata.name === name)
        .map(item => item.metadata);
      return JSON.stringify({ total_count: exact.length, artifacts: exact });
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
  const options = {
    repository, workflowId: String(workflowId), branch: 'master', masterSha: sha, serverUrl: 'https://github.com',
    sourceId: String(trigger.id), sourceAttempt: String(trigger.run_attempt), sourceSha: trigger.head_sha,
    pagesDir, cwd: root, execute, isAncestor: candidate => candidate === sha
  };
  return { options, requests, pagesDir };
}

/** @param {Parameters<typeof publicationFixture>[0]} input */
function runPublication(input) {
  const { options, requests, pagesDir } = publicationFixture(input);
  const result = stageLatestCi(options);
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
  assert.match(fs.readFileSync(path.join(run, 'index.html'), 'utf8'), /Diagnostic browser report\. Full CI did not pass\./);
  assert.match(fs.readFileSync(path.join(run, 'browser/index.html'), 'utf8'), /Branch report/);
  assert.equal(fs.readFileSync(path.join(run, 'browser/source-coverage/index.html'), 'utf8'), '<body>Source coverage</body>');
  assert.ok(fs.existsSync(path.join(run, 'cache-upgrade/index.html')));
});

test('an attempt with shared evidence publishes only the final bundle’s report with one download', t => {
  const source = sourceRun(71, 2);
  const final = artifact(source, undefined, { name: 'core-lib-validation-attempt-2', id: 7112 });
  const raw = artifact(source, undefined, { name: 'validation-foundation-evidence-attempt-2', id: 7122 });
  const firstAttempt = artifact(sourceRun(71), undefined, { name: 'core-lib-odhin' });
  const { result, requests, pagesDir } = runPublication({ root: scratch(t), trigger: source, listed: [source],
    artifacts: [firstAttempt, raw, final] });
  assert.deepEqual(requests.filter(url => url.endsWith('/zip')), [api + '/artifacts/7112/zip']);
  assert.equal(result.report?.artifactId, '7112');
  const run = path.join(pagesDir, 'reports/master/runs/71-attempt-2');
  assert.ok(fs.existsSync(path.join(run, 'browser/source-coverage/index.html')));
  assert.ok(fs.existsSync(path.join(run, 'cache-upgrade/index.html')));
  assert.ok(!fs.existsSync(path.join(run, 'inline-validation-summary.html')));
});

test('a historical attempt keeps its existing Odhín artifact when shared evidence is also retained', t => {
  const source = sourceRun(72);
  const dedicated = artifact(source, undefined, { id: 7211 });
  const final = artifact(source, undefined, { name: 'core-lib-validation-attempt-1', id: 7221 });
  const { result, requests } = runPublication({ root: scratch(t), trigger: source, listed: [source], artifacts: [final, dedicated] });
  assert.deepEqual(requests.filter(url => url.endsWith('/zip')), [api + '/artifacts/7211/zip']);
  assert.equal(result.report?.artifactDigest, dedicated.metadata.digest);
});

for (const state of ['gone missing', 'expired', 'no delivered build evidence']) {
  test('the raw attempt report supplies diagnostics when the preferred bundle has ' + state, t => {
    const source = sourceRun(73, 2, 'failure');
    const final = artifact(source, { reportAbsent: true }, {
      name: 'core-lib-validation-attempt-2', id: 7312, expired: state === 'expired'
    });
    const raw = artifact(source, undefined, { name: 'validation-foundation-evidence-attempt-2', id: 7322 });
    const { result, requests, pagesDir } = runPublication({ root: scratch(t), trigger: source, listed: [source],
      artifacts: state === 'gone missing' ? [raw] : [final, raw] });
    const zips = requests.filter(url => url.endsWith('/zip'));
    assert.deepEqual(zips, (state === 'no delivered build evidence' ? [api + '/artifacts/7312/zip'] : []).concat(api + '/artifacts/7322/zip'));
    assert.equal(result.report?.artifactId, '7322');
    if (state === 'expired') assert.equal(result.unavailable[0].artifactId, '7312');
    assert.match(fs.readFileSync(path.join(pagesDir, 'reports/master/runs/73-attempt-2/index.html'), 'utf8'),
      /Diagnostic browser report\. Full CI did not pass\./);
  });
}

test('a partial final report retains the failure without redownloading the same raw evidence', t => {
  const source = sourceRun(75, 2, 'failure');
  const final = artifact(source, { browserOnly: true }, { name: 'core-lib-validation-attempt-2', id: 7512 });
  const raw = artifact(source, { browserOnly: true }, { name: 'validation-foundation-evidence-attempt-2', id: 7522 });
  const { result, requests } = runPublication({ root: scratch(t), trigger: source, listed: [source],
    attempts: [sourceRun(75, 1, 'failure')], artifacts: [raw, final] });
  assert.deepEqual(requests.filter(url => url.endsWith('/zip')), [api + '/artifacts/7512/zip']);
  assert.equal(result.latest.conclusion, 'failure');
  assert.equal(result.report, null);
  assert.equal(result.unavailable[0].reason, 'incomplete');
});

test('a corrupted final artifact never falls through to matching raw evidence', t => {
  const source = sourceRun(74, 1, 'failure');
  const raw = artifact(source, undefined, { name: 'validation-foundation-evidence-attempt-1', id: 7421 });
  for (const { change, expected } of [
    { change: { workflow_run: { id: source.id, head_branch: 'master', head_sha: otherSha } }, expected: /metadata differs/ },
    { change: { digest: undefined }, expected: /missing its exact size or digest/ },
    { change: { digest: 'sha256:' + '0'.repeat(64) }, expected: /digest differs/ }
  ]) {
    const final = artifact(source, undefined, { name: 'core-lib-validation-attempt-1', id: 7411, ...change });
    const fixture = publicationFixture({ root: scratch(t), trigger: source, listed: [source], artifacts: [final, raw] });
    assert.throws(() => stageLatestCi(fixture.options), expected);
    assert.ok(!fixture.requests.includes(api + '/artifacts/7421/zip'));
  }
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

test('suspicious or transient artifact errors retain the existing staged site', t => {
  const root = scratch(t);
  const pages = path.join(root, 'pages');
  fs.mkdirSync(pages);
  fs.writeFileSync(path.join(pages, 'index.html'), 'existing Pages');
  const failed = sourceRun(35, 1, 'failure');
  const prior = sourceRun(34);
  const failures = [
    { artifacts: [artifact(failed, undefined, { workflow_run: { id: 35, head_sha: otherSha, head_branch: 'master' } })], problem: /metadata differs/ },
    { artifacts: [artifact(failed, undefined, { digest: undefined })], problem: /missing its exact size or digest/ },
    { artifacts: [artifact(failed, undefined, { digest: 'sha256:' + '0'.repeat(64) })], problem: /digest differs/ },
    { artifacts: [], listFailure: true, problem: /temporary artifact API failure/ }
  ];
  for (const { artifacts, listFailure, problem } of failures) {
    assert.throws(() => runPublication({ root, trigger: failed, listed: [failed, prior], artifacts, listFailure }), problem);
    assert.equal(fs.readFileSync(path.join(pages, 'index.html'), 'utf8'), 'existing Pages');
  }
});

test('missing, expired and verified incomplete reports permit an explicit status-only view', t => {
  const failed = sourceRun(35, 1, 'failure');
  const incomplete = sourceRun(34);
  const expired = sourceRun(33);
  const { result, requests, pagesDir, rootHtml } = runPublication({
    root: scratch(t), trigger: failed, listed: [incomplete, expired], artifacts: [
      artifact(incomplete, { coverage: false }), artifact(expired, undefined, { expired: true })
    ]
  });
  assert.equal(result.includedRuns, 0);
  assert.equal(result.report, null);
  assert.deepEqual(result.unavailable.map(item => item.reason), ['missing', 'incomplete', 'expired']);
  assert.match(rootHtml, /Latest CI status: failure/);
  assert.match(rootHtml, /No verified two-lane Odhín report/);
  assert.equal(fs.existsSync(path.join(pagesDir, 'reports/master/runs')), false);
  assert.ok(requests.includes(`${api}/artifacts/3401/zip`));
  assert.ok(!requests.includes(`${api}/artifacts/3301/zip`));
});

test('legacy unqualified artifacts are read only for an exact first attempt', t => {
  const original = sourceRun(35);
  const rerun = sourceRun(35, 2, 'failure');
  const oldName = artifact(original, undefined, { name: 'core-lib-odhin' });
  const { result, requests } = runPublication({ root: scratch(t), trigger: rerun, listed: [rerun],
    attempts: [original], artifacts: [oldName] });
  assert.equal(result.report?.attempt, '1');
  assert.equal(result.latest.attempt, '2');
  assert.ok(requests.includes(`${api}/artifacts/3501/zip`));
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

/** @param {unknown} value @returns {typeof fetch} */
function pagesJson(value) {
  return async (url, options) => {
    assert.equal(String(url).split('?')[0], 'https://hmcts.github.io/rpx-xui-core-lib/latest.json');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers['Cache-Control'], 'no-cache');
    assert.ok(options.signal);
    return new Response(JSON.stringify(value), { status: 200 });
  };
}

test('the missing public manifest is accepted only for the recognised legacy Pages root', async () => {
  /** @param {number} status @param {string} body */
  function readLegacy(status, body) {
    return async url => String(url).includes('latest.json?') ? new Response('', { status: 404 }) : new Response(body, { status });
  }
  assert.equal(await publishedState(readLegacy(200, 'This Pages site is a bounded view of complete reports.')), null);
  await assert.rejects(publishedState(readLegacy(200, 'Current Odhín no longer has that manifest')), /recognised legacy/);
  await assert.rejects(publishedState(readLegacy(503, 'Unavailable')), /recognised legacy/);
  await assert.rejects(publishedState(async () => new Response('', { status: 503 })), /HTTP 503/);
  await assert.rejects(publishedState(async () => new Response('null', { status: 200 })), /Invalid published Odhín status body/);
  await assert.rejects(publishedState(async () => new Response('x'.repeat(20000), { status: 200 })), /byte limit/);
});

test('deployment rechecks fresh attempt metadata without a second artifact lookup', async t => {
  const trigger = sourceRun(82);
  const newer = sourceRun(83, 1, 'failure');
  const root = scratch(t);
  const first = publicationFixture({ root, trigger, listed: [trigger], artifacts: [artifact(trigger)] });
  const staged = stageLatestCi(first.options);
  const state = { schemaVersion: 1, latest: staged.latest, report: staged.report };
  const newerCi = publicationFixture({ root, trigger, listed: [trigger, newer] });
  const verdict = await verifyLatestCi(newerCi.options, staged, pagesJson(state));
  assert.match(verdict.reason, /changed after staging/);
  assert.ok(!newerCi.requests.some(url => url.includes('/artifacts')));
  assert.deepEqual(await verifyLatestCi(publicationFixture({ root, trigger, listed: [trigger] }).options, staged, pagesJson(state)),
    { deploy: true });
});

test('published high-water status and report cannot silently move backwards', async t => {
  const root = scratch(t);
  const earlier = sourceRun(89, 1, 'failure');
  const later = sourceRun(90, 1, 'failure');
  const stagedEarlier = stageLatestCi(publicationFixture({ root, trigger: earlier, listed: [earlier] }).options);
  const laterWithReport = stageLatestCi(publicationFixture({ root, trigger: later, listed: [later], artifacts: [artifact(later)] }).options);
  const state = { schemaVersion: 1, latest: laterWithReport.latest, report: laterWithReport.report };
  const verdict = await verifyLatestCi(publicationFixture({ root, trigger: earlier, listed: [later] }).options,
    stagedEarlier, pagesJson(state));
  assert.match(verdict.reason, /already shows a newer CI state/);

  const stagedLater = stageLatestCi(publicationFixture({ root, trigger: later, listed: [later] }).options);
  const noProof = { ...stagedLater, unavailable: [] };
  assert.match((await verifyLatestCi(publicationFixture({ root, trigger: later, listed: [later] }).options, noProof, pagesJson(state))).reason,
    /already has a newer verified report/);
  assert.match((await verifyLatestCi(publicationFixture({ root, trigger: later, listed: [later] }).options, stagedLater, pagesJson(state))).reason,
    /already has a newer verified report/, 'an empty artifact list can be transient for a previously published report');
  const expired = stageLatestCi(publicationFixture({ root, trigger: later, listed: [later], artifacts: [
    artifact(later, undefined, { expired: true })
  ] }).options);
  assert.deepEqual(await verifyLatestCi(publicationFixture({ root, trigger: later, listed: [later] }).options, expired, pagesJson(state)),
    { deploy: true }, 'the exact previously published artifact is confirmed expired');
});

test('a newer CI status can keep byte-equivalent report content from a different verified ZIP', async t => {
  const source = sourceRun(91);
  const later = sourceRun(92, 1, 'failure', { head_sha: otherSha });
  const raw = artifact(source, undefined, { name: 'validation-foundation-evidence-attempt-1', id: 9111 });
  const final = artifact(source, undefined, { name: 'core-lib-validation-attempt-1', id: 9121 });
  const previous = runPublication({ root: scratch(t), trigger: source, listed: [source], artifacts: [raw] });
  const state = JSON.parse(fs.readFileSync(path.join(previous.pagesDir, 'latest.json'), 'utf8'));
  const report = previous.result.report;
  assert.ok(report);
  const run = JSON.parse(fs.readFileSync(path.join(previous.pagesDir, 'reports/master/runs/91-attempt-1/odhin-run.json'), 'utf8'));
  assert.equal(report.sourceDigest, run.sourceDigest);
  assert.equal(state.report.sourceDigest, run.sourceDigest);

  // The newer run has no report. The previous run’s report is now available in the final ZIP.
  const fixture = publicationFixture({ root: scratch(t), trigger: later, listed: [later, source], artifacts: [final] });
  fixture.options.isAncestor = () => true;
  const staged = stageLatestCi(fixture.options);
  assert.ok(staged.report);
  assert.equal(staged.latest.sha, otherSha);
  assert.notEqual(staged.report.artifactDigest, report.artifactDigest);
  assert.equal(staged.report.sourceDigest, report.sourceDigest);
  assert.deepEqual(await verifyLatestCi(fixture.options, staged, pagesJson(state)), { deploy: true });
  await assert.rejects(verifyLatestCi(fixture.options, { ...staged, report: { ...staged.report, artifactId: report.artifactId } }, pagesJson(state)),
    /verified artifact digest.+changed/, 'the same artifact ID may never change its ZIP digest');
  await assert.rejects(verifyLatestCi(fixture.options, staged, pagesJson({ ...state, report: { ...state.report, conclusion: 'failure' } })),
    /identity of an already published Odhín report changed/);

  const legacyState = { ...state, report: { ...state.report, sourceDigest: undefined } };
  await assert.rejects(verifyLatestCi(fixture.options, staged, pagesJson(legacyState)), /verified artifact digest.+changed/);
  assert.deepEqual(await verifyLatestCi(fixture.options, { ...staged, report }, pagesJson(legacyState)), { deploy: true });
});

test('changed or invalid content digests fail closed at the publication high-water mark', async t => {
  const source = sourceRun(93);
  const raw = artifact(source, undefined, { name: 'validation-foundation-evidence-attempt-1', id: 9311 });
  const final = artifact(source, { coverageHtml: '<body>Different source coverage</body>' },
    { name: 'core-lib-validation-attempt-1', id: 9321 });
  const previous = runPublication({ root: scratch(t), trigger: source, listed: [source], artifacts: [raw] });
  const state = JSON.parse(fs.readFileSync(path.join(previous.pagesDir, 'latest.json'), 'utf8'));
  const fixture = publicationFixture({ root: scratch(t), trigger: source, listed: [source], artifacts: [final] });
  const staged = stageLatestCi(fixture.options);
  assert.ok(staged.report);
  assert.notEqual(staged.report.sourceDigest, state.report.sourceDigest);
  await assert.rejects(verifyLatestCi(fixture.options, staged, pagesJson(state)), /source content of an already published Odhín report changed/);
  await assert.rejects(verifyLatestCi(fixture.options, staged, pagesJson({ ...state, report: { ...state.report, sourceDigest: [] } })),
    /Invalid published Odhín report source digest/);
  await assert.rejects(verifyLatestCi(fixture.options, { ...staged, report: { ...staged.report, sourceDigest: '' } }, pagesJson(state)),
    /Invalid staged Odhín report source digest/);
});

test('the source workflow ID is pinned independently of the trigger identity', t => {
  const root = scratch(t);
  const source = sourceRun(88);
  assert.throws(() => runPublication({ root, trigger: source, listed: [source],
    workflow: { id: 1001, path: '.github/workflows/ci.yml', name: 'CI', state: 'active' } }), /not the current repository CI workflow/);
});

test('the historical 404 only builds fixed Actions and archive links for saved run and lane paths', t => {
  const root = scratch(t);
  const source = sourceRun(96);
  const { pagesDir } = runPublication({ root, trigger: source, listed: [source] });
  assert.match(fs.readFileSync(path.join(pagesDir, '404.html'), 'utf8'), /odhin-historical-link\.js/);
  const script = fs.readFileSync(path.join(pagesDir, 'odhin-historical-link.js'), 'utf8');
  for (const lane of ['', '/browser/index.html', '/cache-upgrade']) {
    const links = { 'archive-link': { href: '' }, 'actions-link': { href: '' } };
    vm.runInNewContext(script, {
      window: { location: { pathname: '/rpx-xui-core-lib/reports/master/runs/96-attempt-2' + lane } },
      document: { getElementById: id => links[id] }
    });
    assert.equal(links['actions-link'].href, 'https://github.com/hmcts/rpx-xui-core-lib/actions/runs/96/attempts/2');
    assert.equal(links['archive-link'].href,
      'https://github.com/hmcts/rpx-xui-core-lib/tree/odhin-reports/reports/master/runs/96-attempt-2' + lane.replace('/index.html', ''));
  }
  for (const pathname of ['/other', '/rpx-xui-core-lib/reports/master/runs/96-attempt-2/unknown',
    '/rpx-xui-core-lib/reports/master/runs/96-attempt-2/browser/%2e%2e', '/rpx-xui-core-lib/reports/master/runs/<name>-attempt-2']) {
    vm.runInNewContext(script, { window: { location: { pathname } },
      document: { getElementById: () => { throw new Error('unexpected navigation'); } } });
  }
});

test('a newer rerun hidden by workflow list lag postpones deployment', async t => {
  const root = scratch(t);
  const source = sourceRun(97);
  const staged = runPublication({ root, trigger: source, listed: [source], artifacts: [artifact(source)] }).result;
  const rerun = sourceRun(97, 2, null);
  const { options, requests } = publicationFixture({ root, trigger: source, listed: [source], current: [rerun] });
  const verdict = await verifyLatestCi(options, staged, pagesJson({ schemaVersion: 1, latest: staged.latest, report: staged.report }));
  assert.match(verdict.reason, /latest CI attempt changed/);
  assert.ok(!requests.some(url => url.includes('/artifacts')));
});

test('a newly listed run outside the checkout ancestry postpones deployment', async t => {
  const root = scratch(t);
  const source = sourceRun(97);
  const staged = runPublication({ root, trigger: source, listed: [source], artifacts: [artifact(source)] }).result;
  const hidden = sourceRun(98, 1, 'failure', { head_sha: otherSha });
  const { options } = publicationFixture({ root, trigger: source, listed: [hidden, source] });
  const verdict = await verifyLatestCi(options, staged, pagesJson({ schemaVersion: 1, latest: staged.latest, report: staged.report }));
  assert.match(verdict.reason, /newer CI run is not yet verified/);
});

test('Odhín staging CLI rejects an arbitrary JSON path before reading it', () => {
  const script = require.resolve('../../scripts/stage-latest-odhin.cjs');
  const result = spawnSync(process.execPath, [script, '/etc/passwd'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid Odhín staging mode/);
  assert.doesNotMatch(result.stderr, /Unexpected token|ENOENT|EACCES/);
});
