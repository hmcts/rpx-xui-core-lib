const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { downloadArtifact, exactAttemptArtifact, forEachJsonPage, isAncestorOfMaster,
  listArtifactsForAttempt, odhinSourceFromArtifact, ARTIFACT_PREFIX } = require('./reconcile-odhin-history.cjs');
const { stageLatestReport, validateLatestSource } = require('../tests/reporters/odhin-site-publisher.cjs');

// Usually only the newest attempt is inspected. Bound fallback work during repeat failures.
const MAX_ARTIFACT_CANDIDATES = 20;
const MAX_RUN_ATTEMPTS = 100;
const positiveId = /^[1-9]\d*$/;
const commitSha = /^[a-f0-9]{40}$/;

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
function stageLatestCi(options) {
  const { repository, workflowId, branch, masterSha, serverUrl, sourceId, sourceAttempt, sourceSha, pagesDir,
    cwd = process.cwd(), execute = execFileSync, isAncestor = isAncestorOfMaster } = options;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !/^[A-Za-z0-9._-]+$/.test(branch) ||
      ![workflowId, sourceId, sourceAttempt].every(value => positiveId.test(value)) ||
      ![masterSha, sourceSha].every(value => commitSha.test(value))) {
    throw new Error('Invalid trusted CI publication identity');
  }
  const server = new URL(serverUrl);
  if (server.protocol !== 'https:' || server.href !== server.origin + '/') throw new Error('Invalid GitHub server origin');
  const api = `repos/${repository}/actions`;
  /** @type {Map<string, boolean>} */
  const ancestry = new Map();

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
    return ancestry.get(sha) ? { id, attempt, sha, branch, status, conclusion } : null;
  }

  /** @param {string} id @param {string} attempt @param {string} sha */
  function readAttempt(id, attempt, sha) {
    const endpoint = `${api}/runs/${id}/attempts/${attempt}`;
    const body = execute('gh', ['api', endpoint], { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 });
    const candidate = trustedRun(JSON.parse(String(body)));
    if (!candidate || candidate.id !== id || candidate.attempt !== attempt || candidate.sha !== sha) {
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
  const latest = recent[0];
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'core-odhin-latest-'));
  const artifactCache = new Map();
  /** @type {{run: CiAttempt, sourceDir: string, artifactId: string, artifactDigest: string}|undefined} */
  let report;
  /** @type {{id: string, attempt: string, reason: string}[]} */
  const unavailable = [];
  let inspected = 0;

  try {
    scan: for (const run of recent) {
      for (let number = Number(run.attempt); number >= 1; number -= 1) {
        if (inspected >= MAX_ARTIFACT_CANDIDATES) break scan;
        inspected += 1;
        const attemptNumber = String(number);
        const sourceDir = path.join(scratch, `${run.id}-attempt-${attemptNumber}`);
        try {
          const attempt = attemptNumber === run.attempt ? run : readAttempt(run.id, attemptNumber, run.sha);
          if (attempt.status !== 'completed' || attempt.conclusion === 'cancelled') continue;
          const artifacts = listArtifactsForAttempt(repository, attempt, run.attempt, execute, cwd, artifactCache);
          const exactName = ARTIFACT_PREFIX + attempt.attempt;
          const artifact = exactAttemptArtifact(artifacts.filter(item => item.name === exactName), attempt);
          if (!artifact) {
            unavailable.push({ id: attempt.id, attempt: attempt.attempt, reason: 'No unexpired exact-attempt Odhín artifact' });
            continue;
          }
          const owner = artifact.workflow_run;
          if (!owner || String(owner.id) !== attempt.id || owner.head_branch !== branch || owner.head_sha !== attempt.sha ||
              !Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes < 1 ||
              !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? '')) {
            throw new Error('Odhín artifact missing trusted run, size or digest metadata');
          }
          fs.mkdirSync(sourceDir);
          downloadArtifact(repository, artifact, sourceDir, cwd, execute);
          const source = odhinSourceFromArtifact(sourceDir);
          if (!source) throw new Error('Missing Odhín browser report');
          validateLatestSource(source);
          report = { run: attempt, sourceDir: source, artifactId: String(artifact.id), artifactDigest: artifact.digest };
          break scan;
        } catch {
          unavailable.push({ id: run.id, attempt: attemptNumber, reason: 'Odhín artifact unavailable or failed verification' });
          fs.rmSync(sourceDir, { recursive: true, force: true });
        }
      }
    }
    return { ...stageLatestReport({ pagesDir, repositoryUrl: `${server.origin}/${repository}`, latest, report }), inspected, unavailable };
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    const result = stageLatestCi({
      repository: process.env.GITHUB_REPOSITORY ?? '',
      workflowId: process.env.SOURCE_WORKFLOW_ID ?? '',
      branch: process.env.DEFAULT_BRANCH ?? '',
      masterSha: execFileSync('/usr/bin/git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      serverUrl: process.env.GITHUB_SERVER_URL ?? '',
      sourceId: process.env.SOURCE_RUN_ID ?? '',
      sourceAttempt: process.env.SOURCE_RUN_ATTEMPT ?? '',
      sourceSha: process.env.SOURCE_SHA ?? '',
      pagesDir: 'odhin-pages'
    });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(`Latest Odhín staging failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

module.exports = { stageLatestCi };
