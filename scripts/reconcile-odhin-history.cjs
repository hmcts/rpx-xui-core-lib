const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { publishReport, slugifyBranch } = require('../tests/reporters/odhin-site-publisher.cjs');

const ARTIFACT_PREFIX = 'core-lib-odhin-attempt-';
const LEGACY_ARTIFACT_NAME = 'core-lib-odhin';
const PAGE_SIZE = 100;
const MAX_API_PAGES = 1000;
const API_PAGE_MAX_BUFFER = 4 * 1024 * 1024;
const MAX_ARTIFACT_ZIP_BYTES = 1024 * 1024 * 1024;
const MAX_EXTRACTED_ARTIFACT_BYTES = 786432000;
const STATE_FILE = '.odhin-reconciliation-state.json';
const INITIAL_RECHECK_MS = 60 * 60 * 1000;
const MAX_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;

function eligibleWorkflowRuns(runs, { repository, branch, masterSha, isAncestor }) {
  if (!/^[^/]+\/[^/]+$/.test(repository) || !/^[A-Za-z0-9._-]+$/.test(branch) || !/^[a-f\d]{40}$/i.test(masterSha)) {
    throw new Error('Invalid source repository, branch, or master SHA');
  }
  return runs.filter(run => {
    if (run.head_repository?.full_name !== repository || run.head_branch !== branch || !['push', 'workflow_dispatch'].includes(run.event) || run.status !== 'completed' || run.conclusion === 'cancelled') return false;
    if (!/^\d+$/.test(String(run.id)) || !/^\d+$/.test(String(run.run_attempt)) || !/^[a-f\d]{40}$/i.test(run.head_sha ?? '')) return false;
    return isAncestor(run.head_sha, masterSha);
  }).map(run => ({ id: String(run.id), attempt: String(run.run_attempt), sha: run.head_sha, branch: run.head_branch, event: run.event }))
    .sort((a, b) => Number(a.id) - Number(b.id) || Number(a.attempt) - Number(b.attempt));
}

function exactAttemptArtifact(artifacts, run) {
  const expectedName = `${ARTIFACT_PREFIX}${run.attempt}`;
  const names = run.attempt === '1' ? new Set([expectedName, LEGACY_ARTIFACT_NAME]) : new Set([expectedName]);
  const candidates = artifacts.filter(artifact => names.has(artifact.name));
  const matching = candidates.filter(artifact => {
    const source = artifact.workflow_run;
    if (!source) return true; // The run-scoped API response is itself the run binding.
    return (source.id === undefined || String(source.id) === run.id)
      && (source.head_sha === undefined || source.head_sha === run.sha)
      && (source.head_branch === undefined || source.head_branch === run.branch);
  });
  if (candidates.some(artifact => !matching.includes(artifact))) throw new Error(`Odhín artifact metadata does not match source run ${run.id} attempt ${run.attempt}`);
  const available = matching.filter(artifact => artifact.expired === false);
  const preferred = available.filter(artifact => artifact.name === expectedName);
  const exact = preferred.length ? preferred : available.filter(artifact => artifact.name === LEGACY_ARTIFACT_NAME);
  if (exact.length > 1) throw new Error(`Multiple Odhín artifacts match source run ${run.id} attempt ${run.attempt}`);
  return exact[0] ?? null;
}

function hasExpiredAttemptArtifact(artifacts, run) {
  const expectedName = `${ARTIFACT_PREFIX}${run.attempt}`;
  const names = run.attempt === '1' ? new Set([expectedName, LEGACY_ARTIFACT_NAME]) : new Set([expectedName]);
  return artifacts.some(artifact => {
    if (!names.has(artifact.name) || artifact.expired !== true) return false;
    const source = artifact.workflow_run;
    return !source || ((source.id === undefined || String(source.id) === run.id)
      && (source.head_sha === undefined || source.head_sha === run.sha)
      && (source.head_branch === undefined || source.head_branch === run.branch));
  });
}

function archiveRunPath(archiveDir, run) {
  return path.join(archiveDir, 'reports', slugifyBranch(run.branch), 'runs', `${run.id}-attempt-${run.attempt}`);
}

function odhinSourceFromArtifact(sourceDir) {
  const consolidated = path.join(sourceDir, 'evidence', 'build', 'test-results', 'odhin');
  if (fs.existsSync(path.join(consolidated, 'browser', 'index.html'))) return consolidated;
  return fs.existsSync(path.join(sourceDir, 'browser', 'index.html')) ? sourceDir : null;
}

function assertArchivedIdentity(archiveDir, run) {
  const identityFile = path.join(archiveRunPath(archiveDir, run), 'odhin-run.json');
  if (!fs.existsSync(identityFile)) return false;
  const identity = JSON.parse(fs.readFileSync(identityFile, 'utf8'));
  if (identity.runId !== run.id || identity.runAttempt !== run.attempt || identity.rawBranch !== run.branch || identity.sha !== run.sha) {
    throw new Error(`Archived identity differs from source run ${run.id} attempt ${run.attempt}`);
  }
  return true;
}

/** Read one bounded API page at a time; stop only when the returned collection is short.
 * @param {string} apiPath
 * @param {(value: Record<string, unknown>) => unknown} visit
 * @param {(file: string, args: string[], options: import('node:child_process').ExecFileSyncOptions) => string | Buffer} [execute]
 * @param {string} [cwd]
 */
function forEachJsonPage(apiPath, visit, execute = execFileSync, cwd = process.cwd()) {
  if (typeof visit !== 'function') throw new Error('A page visitor is required');
  for (let page = 1; page <= MAX_API_PAGES; page += 1) {
    const parsed = new URL(apiPath, 'https://api.github.com');
    parsed.searchParams.set('per_page', String(PAGE_SIZE));
    parsed.searchParams.set('page', String(page));
    const request = `${parsed.pathname.replace(/^\//, '')}${parsed.search}`;
    const output = execute('gh', ['api', request], {
      cwd,
      encoding: 'utf8',
      maxBuffer: API_PAGE_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'inherit']
    });
    let value;
    try { value = JSON.parse(String(output)); }
    catch (error) { throw new Error(`GitHub API returned invalid JSON for ${request}: ${error.message}`); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`GitHub API pagination returned an invalid response for ${request}`);
    const collection = Object.values(value).find(Array.isArray);
    if (!collection) throw new Error(`GitHub API pagination returned no item collection for ${request}`);
    if (visit(value) === false || collection.length < PAGE_SIZE) return page;
  }
  throw new Error(`GitHub API pagination exceeded the ${MAX_API_PAGES}-page safety limit for ${apiPath}`);
}

function responseItems(value, key) {
  const items = value[key];
  if (!Array.isArray(items)) throw new Error(`GitHub API response is missing its ${key} collection`);
  return items;
}

function attemptKey(run) { return `${run.id}-attempt-${run.attempt}`; }

function readRetryState(archiveDir) {
  const file = path.join(archiveDir, STATE_FILE);
  if (!fs.existsSync(file)) return {};
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Odhín reconciliation state must be a regular file');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!state || typeof state !== 'object' || Array.isArray(state) || state.schemaVersion !== 1 || !state.runs || typeof state.runs !== 'object' || Array.isArray(state.runs)) {
    throw new Error('Odhín reconciliation state has an invalid schema');
  }
  for (const [key, entry] of Object.entries(state.runs)) {
    if (!/^\d+-attempt-\d+$/.test(key) || !entry || !Number.isSafeInteger(entry.checks) || entry.checks < 1 || !Number.isFinite(Date.parse(entry.nextCheckAt)) || (entry.terminal !== undefined && typeof entry.terminal !== 'boolean') || (entry.terminalReason !== undefined && entry.terminalReason !== 'invalid-report-artifact')) {
      throw new Error(`Odhín reconciliation state has an invalid run entry: ${key}`);
    }
  }
  return state.runs;
}

function saveRetryState(archiveDir, runs) {
  const file = path.join(archiveDir, STATE_FILE);
  const value = JSON.stringify({ schemaVersion: 1, runs }, null, 2) + '\n';
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === value) return false;
  fs.writeFileSync(file, value);
  return true;
}

function nextArtifactCheck(previous, now) {
  const checks = (previous?.checks ?? 0) + 1;
  return { checks, nextCheckAt: new Date(now + Math.min(INITIAL_RECHECK_MS * 2 ** (checks - 1), MAX_RECHECK_MS)).toISOString() };
}

function listArtifactsForAttempt(repository, run, latestAttempt, execute, cwd, cachedByName) {
  if (run.attempt === latestAttempt) {
    const pages = [];
    forEachJsonPage(`repos/${repository}/actions/runs/${run.id}/artifacts`, value => pages.push(...responseItems(value, 'artifacts')), execute, cwd);
    return pages;
  }
  const names = [`${ARTIFACT_PREFIX}${run.attempt}`, ...(run.attempt === '1' ? [LEGACY_ARTIFACT_NAME] : [])];
  return names.flatMap(name => {
    if (!cachedByName.has(name)) {
      const pages = [];
      forEachJsonPage(`repos/${repository}/actions/artifacts?name=${encodeURIComponent(name)}`, value => pages.push(...responseItems(value, 'artifacts')), execute, cwd);
      cachedByName.set(name, pages);
    }
    return cachedByName.get(name).filter(artifact => String(artifact.workflow_run?.id) === run.id);
  });
}

function downloadArtifact(repository, artifact, sourceDir, cwd, execute) {
  if (!/^\d+$/.test(String(artifact.id))) throw new Error('Odhín artifact ID must be numeric');
  if (artifact.size_in_bytes !== undefined) {
    const expectedSize = Number(artifact.size_in_bytes);
    if (!Number.isSafeInteger(expectedSize) || expectedSize < 0 || expectedSize > MAX_ARTIFACT_ZIP_BYTES) {
      throw new Error(`Odhín artifact compressed size exceeds the ${MAX_ARTIFACT_ZIP_BYTES}-byte safety limit`);
    }
  }
  const archive = `${sourceDir}.zip`;
  let descriptor = fs.openSync(archive, 'w');
  try {
    execute('gh', ['api', `repos/${repository}/actions/artifacts/${artifact.id}/zip`], { cwd, stdio: ['ignore', descriptor, 'inherit'] });
    fs.closeSync(descriptor);
    descriptor = undefined;
    const compressedSize = fs.statSync(archive).size;
    if (compressedSize > MAX_ARTIFACT_ZIP_BYTES) throw new Error(`Odhín artifact compressed size exceeds the ${MAX_ARTIFACT_ZIP_BYTES}-byte safety limit`);
    if (artifact.size_in_bytes !== undefined && compressedSize !== Number(artifact.size_in_bytes)) throw new Error('Odhín artifact size differs from its API metadata');
    if (artifact.digest !== undefined) {
      const match = /^sha256:([a-f\d]{64})$/i.exec(String(artifact.digest));
      if (!match) throw new Error('Odhín artifact has an unsupported digest format');
      const actual = sha256File(archive);
      if (actual !== match[1].toLowerCase()) throw new Error('Odhín artifact digest differs from its API metadata');
    }
    execute('python3', [path.join(__dirname, 'extract-odhin-artifact.py'), archive, sourceDir, String(MAX_EXTRACTED_ARTIFACT_BYTES)], { cwd, stdio: 'inherit' });
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
    fs.rmSync(archive, { force: true });
  }
}

function sha256File(file) {
  const descriptor = fs.openSync(file, 'r');
  const buffer = Buffer.alloc(1024 * 1024);
  const digest = crypto.createHash('sha256');
  try {
    let bytes;
    while ((bytes = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0) digest.update(buffer.subarray(0, bytes));
  } finally { fs.closeSync(descriptor); }
  return digest.digest('hex');
}

function isAncestorOfMaster(sha, masterSha, cwd = process.cwd()) {
  const sourceObject = spawnSync('/usr/bin/git', ['cat-file', '-e', `${sha}^{commit}`], { cwd, encoding: 'utf8' });
  if (sourceObject.error) throw sourceObject.error;
  if (sourceObject.status !== 0) {
    if (sourceObject.status === 1 || /not a valid object name|could not get object info|missing object/i.test(sourceObject.stderr ?? '')) return false;
    throw new Error(`Cannot inspect source commit ${sha}: ${sourceObject.stderr || sourceObject.status}`);
  }
  const result = spawnSync('/usr/bin/git', ['merge-base', '--is-ancestor', sha, masterSha], { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`Cannot verify source commit ancestry for ${sha}: ${result.stderr || result.status}`);
}

/** @param {{ repository: string, branch: string, workflowId: string, masterSha: string, serverUrl: string, archiveDir: string, summaryFile?: string, outputFile?: string, cwd?: string, now?: () => number, execute?: (file: string, args: string[], options: import('node:child_process').ExecFileSyncOptions) => string | Buffer }} options */
function reconcile({ repository, branch, workflowId, masterSha, serverUrl, archiveDir, summaryFile, outputFile, cwd = process.cwd(), now = Date.now, execute = execFileSync }) {
  if (!/^\d+$/.test(String(workflowId))) throw new Error('Source workflow ID must be numeric');
  if (!/^[^/]+\/[^/]+$/.test(repository)) throw new Error('Invalid source repository');
  const encodedBranch = encodeURIComponent(branch);
  const outcomes = { archived: [], alreadyArchived: [], unavailable: [], invalid: [], deferred: [] };
  const cachedByName = new Map();
  const retries = readRetryState(archiveDir);
  const oldState = JSON.stringify(retries);
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'core-odhin-reconcile-'));
  let runsChecked = 0;
  try {
    forEachJsonPage(`repos/${repository}/actions/workflows/${workflowId}/runs?branch=${encodedBranch}&status=completed`, value => {
      const latestRuns = eligibleWorkflowRuns(responseItems(value, 'workflow_runs'), { repository, branch, masterSha, isAncestor: (sha, head) => isAncestorOfMaster(sha, head, cwd) });
      for (const latest of latestRuns) {
        const latestAttempt = latest.attempt;
        if (Number(latestAttempt) > 100) throw new Error(`Workflow run ${latest.id} has an unsupported attempt count: ${latestAttempt}`);
        for (let attempt = 1; attempt <= Number(latestAttempt); attempt += 1) {
          const run = { ...latest, attempt: String(attempt) };
          runsChecked += 1;
          if (assertArchivedIdentity(archiveDir, run)) {
            outcomes.alreadyArchived.push(run);
            delete retries[attemptKey(run)];
            continue;
          }
          const previous = retries[attemptKey(run)];
          if (previous?.terminal) {
            if (previous.terminalReason === 'invalid-report-artifact') outcomes.invalid.push(run);
            else outcomes.deferred.push(run);
            continue;
          }
          if (previous && Date.parse(previous.nextCheckAt) > now()) {
            outcomes.deferred.push(run);
            continue;
          }
          const artifacts = listArtifactsForAttempt(repository, run, latestAttempt, execute, cwd, cachedByName);
          const artifact = exactAttemptArtifact(artifacts, run);
          if (!artifact) {
            if (hasExpiredAttemptArtifact(artifacts, run)) {
              retries[attemptKey(run)] = { runId: run.id, attempt: run.attempt, checks: previous?.checks ?? 1, nextCheckAt: new Date(now() + MAX_RECHECK_MS).toISOString(), terminal: true };
              outcomes.unavailable.push(run);
              continue;
            }
            const retry = nextArtifactCheck(previous, now());
            retries[attemptKey(run)] = { runId: run.id, attempt: run.attempt, ...retry };
            outcomes.unavailable.push(run);
            continue;
          }
          delete retries[attemptKey(run)];
          const sourceDir = path.join(tempRoot, `${run.id}-attempt-${run.attempt}`);
          fs.mkdirSync(sourceDir);
          downloadArtifact(repository, artifact, sourceDir, cwd, execute);
          const reportSource = odhinSourceFromArtifact(sourceDir);
          if (!reportSource) {
            retries[attemptKey(run)] = {
              runId: run.id,
              attempt: run.attempt,
              checks: previous?.checks ?? 1,
              nextCheckAt: new Date(now() + MAX_RECHECK_MS).toISOString(),
              terminal: true,
              terminalReason: 'invalid-report-artifact'
            };
            outcomes.invalid.push(run);
            fs.rmSync(sourceDir, { recursive: true, force: true });
            continue;
          }
          publishReport({
            sourceDir: reportSource,
            siteDir: archiveDir,
            rawBranch: run.branch,
            runKey: `${run.id}-attempt-${run.attempt}`,
            runId: run.id,
            runAttempt: run.attempt,
            sha: run.sha,
            runUrl: `${serverUrl}/${repository}/actions/runs/${run.id}/attempts/${run.attempt}`
          });
          outcomes.archived.push(run);
          fs.rmSync(sourceDir, { recursive: true, force: true });
        }
      }
    }, execute, cwd);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
  const stateFileExists = fs.existsSync(path.join(archiveDir, STATE_FILE));
  const stateChanged = JSON.stringify(retries) !== oldState || (outcomes.archived.length > 0 && !stateFileExists);
  if (stateChanged) saveRetryState(archiveDir, retries);
  const reportCount = fs.existsSync(path.join(archiveDir, 'reports'))
    ? fs.readdirSync(path.join(archiveDir, 'reports')).reduce((count, name) => {
      const runsDir = path.join(archiveDir, 'reports', name, 'runs');
      return count + (fs.existsSync(runsDir) ? fs.readdirSync(runsDir).filter(runKey => fs.existsSync(path.join(runsDir, runKey, 'odhin-run.json'))).length : 0);
    }, 0)
    : 0;
  const summary = [
    `Odhín reconciliation checked ${runsChecked} eligible completed master run attempts.`,
    `Archived now: ${outcomes.archived.length}; already archived: ${outcomes.alreadyArchived.length}; deferred for artifact recheck: ${outcomes.deferred.length}; no unexpired exact-attempt report artifact: ${outcomes.unavailable.length}.`,
    `Report artifacts without a browser Odhín index: ${outcomes.invalid.length}.`,
    ...(outcomes.archived.length ? [`Newly archived run attempts: ${outcomes.archived.map(run => `${run.id} attempt ${run.attempt}`).join(', ')}.`] : []),
    ...(outcomes.invalid.length ? [`Terminally skipped unusable artifacts: ${outcomes.invalid.slice(0, 20).map(run => `${run.id} attempt ${run.attempt}`).join(', ')}${outcomes.invalid.length > 20 ? ` and ${outcomes.invalid.length - 20} more` : ''}.`] : []),
    ...(outcomes.unavailable.length ? [`Runs without available report artifacts: ${outcomes.unavailable.slice(0, 20).map(run => `${run.id} attempt ${run.attempt}`).join(', ')}${outcomes.unavailable.length > 20 ? ` and ${outcomes.unavailable.length - 20} more` : ''}.`] : [])
  ].join('\n\n');
  if (summaryFile) fs.appendFileSync(summaryFile, `${summary}\n`);
  if (outputFile) fs.appendFileSync(outputFile, `publish=${reportCount > 0}\narchive_changed=${outcomes.archived.length > 0 || stateChanged}\narchived=${outcomes.archived.length}\n`);
  return { runsChecked, reportCount, archiveChanged: outcomes.archived.length > 0 || stateChanged, ...outcomes };
}

if (require.main === module) {
  try {
    const result = reconcile({
      repository: process.env.GITHUB_REPOSITORY,
      branch: process.env.DEFAULT_BRANCH,
      workflowId: process.env.SOURCE_WORKFLOW_ID,
      masterSha: execFileSync('/usr/bin/git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      serverUrl: process.env.GITHUB_SERVER_URL,
      archiveDir: process.env.ARCHIVE_DIR,
      summaryFile: process.env.GITHUB_STEP_SUMMARY,
      outputFile: process.env.GITHUB_OUTPUT
    });
    console.log(`Odhín history reconciliation: checked=${result.runsChecked} new=${result.archived.length} already=${result.alreadyArchived.length} unavailable=${result.unavailable.length}`);
  } catch (error) {
    console.error(`Odhín history reconciliation failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { eligibleWorkflowRuns, exactAttemptArtifact, hasExpiredAttemptArtifact, forEachJsonPage, archiveRunPath, assertArchivedIdentity, isAncestorOfMaster, reconcile, listArtifactsForAttempt, downloadArtifact, odhinSourceFromArtifact, ARTIFACT_PREFIX, LEGACY_ARTIFACT_NAME, STATE_FILE };
