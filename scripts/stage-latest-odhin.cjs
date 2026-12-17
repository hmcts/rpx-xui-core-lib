const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { downloadArtifact, forEachJsonPage, isAncestorOfMaster,
  ARTIFACT_PREFIX, LEGACY_ARTIFACT_NAME } = require('./reconcile-odhin-history.cjs');
const { stageLatestReport, validateLatestSource } = require('../tests/reporters/odhin-site-publisher.cjs');

// Usually only the newest attempt is inspected. Bound fallback work during repeat failures.
const MAX_ARTIFACT_CANDIDATES = 20;
const MAX_RUN_ATTEMPTS = 100;
const MAX_SELECTION_MS = 180_000;
const MAX_API_MS = 15_000;
const MAX_ARTIFACT_MS = 60_000;
const PUBLISHED_SITE = 'https://hmcts.github.io/rpx-xui-core-lib/';
const LEGACY_ROOT_MARKER = 'This Pages site is a bounded view of complete reports.';
const MAX_PUBLISHED_BYTES = 16 * 1024;
const positiveId = /^[1-9]\d*$/;
const commitSha = /^[a-f0-9]{40}$/;
const reportSha256 = /^[a-f0-9]{64}$/;

/** @typedef {{id: string, attempt: string, sha: string, branch: string, status: string, conclusion: string|null}} CiAttempt */
/** @typedef {(file: string, args: string[], options: import('node:child_process').ExecFileSyncOptions) => string|Buffer} Execute */
/** @typedef {{repository: string, workflowId: string, branch: string, masterSha: string, serverUrl: string,
 * sourceId: string, sourceAttempt: string, sourceSha: string, pagesDir: string, cwd?: string,
 * execute?: Execute, isAncestor?: (sha: string, head: string, cwd: string) => boolean}} StageOptions */

/** @param {CiAttempt} left @param {CiAttempt} right */
function compareAttempts(left, right) {
  if (left.id !== right.id) return BigInt(left.id) > BigInt(right.id) ? -1 : 1;
  return Number(right.attempt) - Number(left.attempt);
}

/** @param {StageOptions} options */
function readCurrentCi(options) {
  const { repository, workflowId, branch, masterSha, serverUrl, sourceId, sourceAttempt, sourceSha,
    cwd = process.cwd(), execute: runCommand = execFileSync, isAncestor = isAncestorOfMaster } = options;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !/^[A-Za-z0-9._-]+$/.test(branch) ||
      ![workflowId, sourceId, sourceAttempt].every(value => positiveId.test(value)) ||
      ![masterSha, sourceSha].every(value => commitSha.test(value))) {
    throw new Error('Invalid trusted CI publication identity');
  }
  const server = new URL(serverUrl);
  if (server.protocol !== 'https:' || server.href !== server.origin + '/') throw new Error('Invalid GitHub server origin');
  const api = `repos/${repository}/actions`;
  const deadline = Date.now() + MAX_SELECTION_MS;
  /** @type {Execute} */
  const execute = (file, args, opts) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('Odhín report selection exceeded its time budget');
    const limit = file === 'python3' || args[1]?.endsWith('/zip') ? MAX_ARTIFACT_MS : MAX_API_MS;
    return runCommand(file, args, { ...opts, timeout: Math.min(remaining, limit) });
  };
  /** @param {string} endpoint */
  const json = endpoint => JSON.parse(String(execute('gh', ['api', endpoint], { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 })));
  const trustedWorkflow = json(`${api}/workflows/ci.yml`);
  if (String(trustedWorkflow.id) !== workflowId || trustedWorkflow.path !== '.github/workflows/ci.yml' ||
      trustedWorkflow.name !== 'CI' || trustedWorkflow.state !== 'active') {
    throw new Error('The source workflow is not the current repository CI workflow');
  }
  /** @type {Map<string, boolean>} */
  const ancestry = new Map();
  /** @type {CiAttempt[]} */
  const unverified = [];

  /** @param {Record<string, any>} raw @returns {CiAttempt | null} */
  function trustedRun(raw) {
    if (raw.head_repository?.full_name !== repository || raw.head_branch !== branch || String(raw.workflow_id) !== workflowId ||
        !['push', 'workflow_dispatch'].includes(raw.event)) return null;
    const id = String(raw.id);
    const attempt = String(raw.run_attempt);
    const sha = raw.head_sha;
    const status = raw.status;
    const conclusion = raw.conclusion;
    if (!positiveId.test(id) || !positiveId.test(attempt) || Number(attempt) > MAX_RUN_ATTEMPTS ||
        !commitSha.test(sha) || !/^[a-z_]+$/.test(status) ||
        (status === 'completed' ? !/^[a-z_]+$/.test(conclusion ?? '') : conclusion !== null)) {
      throw new Error('GitHub returned an invalid CI attempt identity');
    }
    if (!ancestry.has(sha)) ancestry.set(sha, isAncestor(sha, masterSha, cwd));
    const candidate = { id, attempt, sha, branch, status, conclusion };
    if (ancestry.get(sha)) return candidate;
    unverified.push(candidate);
    return null;
  }

  /** @param {string} id @param {string} attempt @param {string} sha */
  function readAttempt(id, attempt, sha) {
    const endpoint = `${api}/runs/${id}/attempts/${attempt}`;
    const candidate = trustedRun(json(endpoint));
    if (candidate?.id !== id || candidate.attempt !== attempt || candidate.sha !== sha) {
      throw new Error(`GitHub CI attempt did not match ${id} attempt ${attempt}`);
    }
    return candidate;
  }

  // Fetch the triggering attempt separately. It may not yet appear in the workflow list.
  const trigger = readAttempt(sourceId, sourceAttempt, sourceSha);
  if (trigger.status !== 'completed') throw new Error('Pages publication requires a completed workflow event');
  const byId = new Map([[trigger.id, trigger]]);
  forEachJsonPage(`${api}/workflows/${workflowId}/runs?branch=${encodeURIComponent(branch)}&exclude_pull_requests=true`, response => {
    if (!Array.isArray(response.workflow_runs)) throw new Error('GitHub API did not return workflow runs');
    for (const raw of response.workflow_runs) {
      const run = trustedRun(raw);
      if (!run) continue;
      const existing = byId.get(run.id);
      if (existing && existing.sha !== run.sha) throw new Error(`Conflicting source revision for CI run ${run.id}`);
      if (!existing || compareAttempts(run, existing) < 0) byId.set(run.id, run);
    }
    return false; // The newest workflow page supplies the recent fallback candidates.
  }, execute, cwd);
  const recent = [...byId.values()].sort(compareAttempts);
  // Re-read the exact chosen attempt, not a possibly stale list projection.
  const chosen = recent[0];
  const current = trustedRun(json(`${api}/runs/${chosen.id}`));
  if (!current || current.id !== chosen.id || current.sha !== chosen.sha || compareAttempts(chosen, current) < 0) {
    throw new Error('GitHub CI run metadata is older than or differs from the selected attempt');
  }
  const latest = readAttempt(current.id, current.attempt, current.sha);
  recent[0] = latest;
  return { latest, recent, unverified, readAttempt, json, execute, api, cwd, server, repository };
}

/** @param {string} attempt */
function artifactSources(attempt) {
  // Preserve the previously published artifact identity for runs that predate the upload change.
  return [
    { name: ARTIFACT_PREFIX + attempt, reportPath: '' },
    ...(attempt === '1' ? [{ name: LEGACY_ARTIFACT_NAME, reportPath: '' }] : []),
    { name: 'core-lib-validation-attempt-' + attempt, reportPath: 'evidence/build/test-results/odhin' },
    { name: 'validation-foundation-evidence-attempt-' + attempt, reportPath: 'test-results/odhin' }
  ];
}

/** @param {ReturnType<typeof readCurrentCi>} selection @param {CiAttempt} attempt @param {string} name */
function findArtifact(selection, attempt, name) {
  const url = `${selection.api}/runs/${attempt.id}/artifacts?name=${encodeURIComponent(name)}&per_page=2`;
  const response = selection.json(url);
  if (!Array.isArray(response.artifacts) || response.total_count !== response.artifacts.length ||
      response.artifacts.length > 1 || response.artifacts.some(item => item.name !== name)) {
    throw new Error('Invalid exact-name Odhín artifact response');
  }
  const artifact = response.artifacts[0];
  if (!artifact) return undefined;

  const owner = artifact.workflow_run;
  if (String(owner?.id) !== attempt.id || owner.head_branch !== attempt.branch || owner.head_sha !== attempt.sha ||
      typeof artifact.expired !== 'boolean' || !positiveId.test(String(artifact.id))) {
    throw new Error('Odhín artifact metadata differs from the exact CI attempt');
  }
  if (!artifact.expired && (!Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes < 1 ||
      !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? ''))) {
    throw new Error('Odhín artifact is missing its exact size or digest');
  }
  return artifact;
}

/** @param {ReturnType<typeof readCurrentCi>} selection @param {CiAttempt} attempt
 * @param {{name: string, reportPath: string}} source @param {string} scratch */
function inspectArtifact(selection, attempt, source, scratch) {
  const artifact = findArtifact(selection, attempt, source.name);
  if (!artifact) return { kind: 'absent' };
  const artifactId = String(artifact.id);
  if (artifact.expired) return { kind: 'expired', artifactId };
  const sourceDir = path.join(scratch, artifactId);
  fs.mkdirSync(sourceDir);
  // Transport, digest, unsafe extraction and unexpected format errors abort the stage.
  downloadArtifact(selection.repository, artifact, sourceDir, selection.cwd, selection.execute);
  const reportDir = path.join(sourceDir, source.reportPath);
  const hasReportTree = fs.existsSync(reportDir);
  const complete = ['browser/index.html', 'cache-upgrade/index.html', 'browser/source-coverage/index.html']
    .every(file => fs.existsSync(path.join(reportDir, file)));
  if (!complete) {
    fs.rmSync(sourceDir, { recursive: true, force: true });
    const rawFallback = !hasReportTree && source.reportPath === 'evidence/build/test-results/odhin';
    return { kind: rawFallback ? 'incompleteRaw' : 'incomplete' };
  }
  validateLatestSource(reportDir);
  return { kind: 'report', report: { run: attempt, sourceDir: reportDir, artifactId, artifactDigest: artifact.digest } };
}

/** @param {ReturnType<typeof readCurrentCi>} selection @param {CiAttempt} attempt
 * @param {string} scratch @param {{id: string, attempt: string, reason: string, artifactId?: string}[]} unavailable */
function inspectAttempt(selection, attempt, scratch, unavailable) {
  const { id, attempt: ordinal } = attempt;
  let found = false;
  for (const source of artifactSources(ordinal)) {
    const result = inspectArtifact(selection, attempt, source, scratch);
    if (result.kind === 'absent') continue;
    found = true;
    if (result.kind === 'expired') {
      unavailable.push({ id, attempt: ordinal, reason: 'expired', artifactId: result.artifactId });
      continue;
    }
    if (result.kind === 'report') return result.report;
    unavailable.push({ id, attempt: ordinal, reason: 'incomplete' });
    if (result.kind === 'incomplete') break;
  }
  if (!found) unavailable.push({ id, attempt: ordinal, reason: 'missing' });
  return undefined;
}

/** @param {ReturnType<typeof readCurrentCi>} selection @param {string} scratch */
function scanCandidateReports(selection, scratch) {
  const unavailable = [];
  let inspected = 0;
  for (const run of selection.recent) {
    for (let number = Number(run.attempt); number >= 1; number -= 1) {
      if (inspected >= MAX_ARTIFACT_CANDIDATES) return { inspected, unavailable };
      inspected += 1;
      const ordinal = String(number);
      const attempt = ordinal === run.attempt ? run : selection.readAttempt(run.id, ordinal, run.sha);
      if (attempt.status !== 'completed' || attempt.conclusion === 'cancelled') continue;
      const report = inspectAttempt(selection, attempt, scratch, unavailable);
      if (report) return { inspected, unavailable, report };
    }
  }
  return { inspected, unavailable };
}

/** @param {StageOptions} options */
function stageLatestCi(options) {
  const selection = readCurrentCi(options);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'core-odhin-latest-'));
  try {
    const { report, inspected, unavailable } = scanCandidateReports(selection, scratch);
    const { pagesDir, repository } = options;
    const { latest, server } = selection;
    return { ...stageLatestReport({ pagesDir, repositoryUrl: `${server.origin}/${repository}`, latest, report }), inspected, unavailable };
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

/** @param {Response} response */
async function boundedText(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Published Odhín status has no body');
  const chunks = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_PUBLISHED_BYTES) {
      await reader.cancel();
      throw new Error('Published Odhín status exceeds its byte limit');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** @param {typeof fetch} [fetchPage] */
async function publishedState(fetchPage = fetch) {
  /** @param {string} file */
  const read = file => {
    const url = new URL(file, PUBLISHED_SITE);
    url.searchParams.set('verify', randomUUID());
    return fetchPage(url, { redirect: 'error', cache: 'no-store', credentials: 'omit',
      signal: AbortSignal.timeout(5000), headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
  };
  const response = await read('latest.json');
  if (response.status === 404) {
    const existing = await read('');
    if (existing.status !== 200 || !(await boundedText(existing)).includes(LEGACY_ROOT_MARKER)) {
      throw new Error('Published Odhín status is missing outside the recognised legacy Pages view');
    }
    return null;
  }
  if (response.status !== 200) throw new Error(`Published Odhín status request returned HTTP ${response.status}`);
  const parsed = JSON.parse(await boundedText(response));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid published Odhín status body');
  return parsed;
}

/** @param {CiAttempt} left @param {CiAttempt} right */
function sameAttempt(left, right) {
  return ['id', 'attempt', 'sha', 'branch', 'status', 'conclusion'].every(field => left[field] === right[field]);
}

/** @param {unknown} input @param {string} branch @returns {CiAttempt} */
function validatePublicAttempt(input, branch) {
  if (!input || typeof input !== 'object') throw new Error('Invalid published Odhín identity');
  const run = /** @type {CiAttempt} */ (input);
  if (typeof run.id !== 'string' || typeof run.attempt !== 'string' || !positiveId.test(run.id) || !positiveId.test(run.attempt) ||
      !commitSha.test(run.sha) || run.branch !== branch || !/^[a-z_]+$/.test(run.status) ||
      (run.status === 'completed' ? !/^[a-z_]+$/.test(run.conclusion ?? '') : run.conclusion !== null)) {
    throw new Error('Invalid published Odhín identity');
  }
  return run;
}

/** @param {any} report @param {CiAttempt} previous @param {string} branch */
function validatePublishedReport(report, previous, branch) {
  const existing = validatePublicAttempt(report, branch);
  if (compareAttempts(existing, previous) < 0 || existing.status !== 'completed' ||
      (existing.id === previous.id && existing.sha !== previous.sha) ||
      existing.conclusion === 'cancelled' || typeof report.artifactId !== 'string' || !positiveId.test(report.artifactId) ||
      !/^sha256:[a-f0-9]{64}$/.test(report.artifactDigest ?? '')) throw new Error('Invalid report identity in published Odhín status');
  const hasSourceDigest = Object.hasOwn(report, 'sourceDigest');
  if (hasSourceDigest && (typeof report.sourceDigest !== 'string' || !reportSha256.test(report.sourceDigest))) {
    throw new Error('Invalid published Odhín report source digest');
  }
  return { existing, hasSourceDigest };
}

/** @param {any} report @param {CiAttempt} existing @param {boolean} hasSourceDigest @param {any} offered */
function verifyEqualReport(report, existing, hasSourceDigest, offered) {
  if (!sameAttempt(existing, offered)) throw new Error('The identity of an already published Odhín report changed');
  if (hasSourceDigest && report.sourceDigest !== offered.sourceDigest) {
    throw new Error('The source content of an already published Odhín report changed');
  }
  if (report.artifactDigest !== offered.artifactDigest && (!hasSourceDigest || report.artifactId === offered.artifactId)) {
    throw new Error('The verified artifact digest for an already published attempt changed');
  }
}

/** @param {CiAttempt} previous @param {CiAttempt} candidate */
function publishedAttemptIsNewer(previous, candidate) {
  const order = compareAttempts(previous, candidate);
  return order < 0 || (order === 0 && (previous.sha !== candidate.sha ||
    (previous.status === 'completed' && !sameAttempt(previous, candidate))));
}

/** @param {CiAttempt} existing @param {any} offered
 * @param {{id: string, attempt: string, reason: string, artifactId?: string}[]} unavailable @param {string} artifactId */
function reportRequiresExpirationProof(existing, offered, unavailable, artifactId) {
  if (offered && compareAttempts(existing, offered) >= 0) return false;
  return !unavailable.some(item => item.id === existing.id && item.attempt === existing.attempt &&
    item.reason === 'expired' && item.artifactId === artifactId);
}

/** @param {any} state @param {CiAttempt} candidate @param {any} offered
 * @param {{id: string, attempt: string, reason: string, artifactId?: string}[]} unavailable @param {string} branch */
function checkPublishedState(state, candidate, offered, unavailable, branch) {
  if (state === null) return null;
  if (state.schemaVersion !== 1 || !Object.hasOwn(state, 'report')) throw new Error('Invalid published Odhín status schema');
  const previous = validatePublicAttempt(state.latest, branch);
  if (publishedAttemptIsNewer(previous, candidate)) {
    return { deploy: false, reason: 'Pages already shows a newer CI state' };
  }
  if (state.report === null) return null;
  const { existing, hasSourceDigest } = validatePublishedReport(state.report, previous, branch);
  if (offered && compareAttempts(existing, offered) === 0) {
    verifyEqualReport(state.report, existing, hasSourceDigest, offered);
  }
  if (reportRequiresExpirationProof(existing, offered, unavailable, state.report.artifactId)) {
    return { deploy: false, reason: 'Pages already has a newer verified report without proven archive expiration' };
  }
  return null;
}

/** @param {StageOptions} options @param {ReturnType<typeof stageLatestCi>} staged @param {typeof fetch} [fetchPage] */
async function verifyLatestCi(options, staged, fetchPage) {
  if (options.repository !== 'hmcts/rpx-xui-core-lib' || options.serverUrl !== 'https://github.com') {
    throw new Error('Odhín deployment verification requires the fixed Core GitHub Pages project');
  }
  const candidate = validatePublicAttempt(staged.latest, options.branch);
  const offered = staged.report;
  if (offered && (typeof offered.sourceDigest !== 'string' || !reportSha256.test(offered.sourceDigest))) {
    throw new Error('Invalid staged Odhín report source digest');
  }
  const state = await publishedState(fetchPage);
  const decision = checkPublishedState(state, candidate, offered, staged.unavailable, options.branch);
  if (decision) return decision;
  const { latest, unverified } = readCurrentCi(options);
  if (unverified.some(run => compareAttempts(run, candidate) < 0)) {
    return { deploy: false, reason: 'A newer CI run is not yet verified against the checked-out default branch' };
  }
  if (!sameAttempt(latest, candidate)) return { deploy: false, reason: 'The latest CI attempt changed after staging' };
  return { deploy: true };
}

function workflowOptions() {
  return {
    repository: process.env.GITHUB_REPOSITORY ?? '',
    workflowId: process.env.SOURCE_WORKFLOW_ID ?? '',
    branch: process.env.DEFAULT_BRANCH ?? '',
    masterSha: execFileSync('/usr/bin/git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    serverUrl: process.env.GITHUB_SERVER_URL ?? '',
    sourceId: process.env.SOURCE_RUN_ID ?? '',
    sourceAttempt: process.env.SOURCE_RUN_ATTEMPT ?? '',
    sourceSha: process.env.SOURCE_SHA ?? '',
    pagesDir: 'odhin-pages'
  };
}

if (require.main === module) {
  (async () => {
    const options = workflowOptions();
    const mode = process.argv[2];
    if (process.argv.length > 3 || (mode !== undefined && mode !== 'pages-stage.json')) {
      throw new Error('Invalid Odhín staging mode');
    }
    const result = mode === 'pages-stage.json'
      ? await verifyLatestCi(options, JSON.parse(fs.readFileSync('pages-stage.json', 'utf8')))
      : stageLatestCi(options);
    console.log(JSON.stringify(result));
  })().catch(error => {
    console.error(`Latest Odhín staging or verification failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}

module.exports = { stageLatestCi, verifyLatestCi, publishedState };
