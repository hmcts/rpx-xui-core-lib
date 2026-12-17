const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const lanes = ['browser', 'cache-upgrade'];
const DEFAULT_PAGES_RUN_LIMIT = 20;
const DEFAULT_PAGES_BYTE_LIMIT = 750 * 1024 * 1024;
const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function slugifyBranch(branch) {
  const raw = String(branch);
  if (raw === 'master') return raw;
  const readable = raw.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 96) || 'branch';
  return `${readable}-${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16)}`;
}

function rejectLinks(directory) {
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink()) throw new Error('Report trees must not contain symbolic links');
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(directory)) rejectLinks(path.join(directory, name));
  } else if (!stat.isFile()) throw new Error('Report trees must contain only regular files');
}

function validateSource(sourceDir) {
  rejectLinks(sourceDir);
  const available = lanes.filter(lane => fs.existsSync(path.join(sourceDir, lane, 'index.html')));
  if (!available.length) throw new Error('No browser Odhín report is available');
  for (const lane of available) {
    const html = fs.readFileSync(path.join(sourceDir, lane, 'index.html'), 'utf8');
    if (!/<body\b/i.test(html) || !html.includes('odhin-feature-summary') || !html.includes('id="core-lib-report-ui" src="./presentation/report.js"')) throw new Error(`Incomplete ${lane} Odhín report`);
    for (const asset of ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js']) {
      if (!fs.statSync(path.join(sourceDir, lane, asset)).isFile() || !fs.statSync(path.join(sourceDir, lane, asset)).size) throw new Error(`Missing ${lane} presentation asset`);
    }
  }
  return available;
}

const page = (title, content) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>body{font:1rem system-ui;max-width:70rem;margin:auto;padding:2rem;line-height:1.6}a{overflow-wrap:anywhere}li{margin:.75rem 0}</style></head><body><main><h1>${escapeHtml(title)}</h1>${content}</main></body></html>\n`;

function sourceDigest(sourceDir, available) {
  const hash = crypto.createHash('sha256');
  for (const lane of available) {
    for (const file of fs.readdirSync(path.join(sourceDir, lane), { recursive: true }).map(String).sort()) {
      const absolute = path.join(sourceDir, lane, file);
      if (fs.statSync(absolute).isFile()) hash.update(`${lane}/${file}\0`).update(fs.readFileSync(absolute)).update('\0');
    }
  }
  return hash.digest('hex');
}

/** @param {{ sourceDir: string, siteDir: string, rawBranch: string, runKey: string, runId: string, runAttempt: string, sha: string, runUrl: string, latestOnly?: boolean }} options */
function publishReport({ sourceDir, siteDir, rawBranch, runKey, runId, runAttempt, sha, runUrl, latestOnly = false }) {
  const available = validateSource(sourceDir);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(runKey) || !/^\d+$/.test(runId) || !/^\d+$/.test(runAttempt)) throw new Error('Invalid run identifier');
  if (new URL(runUrl).protocol !== 'https:') throw new Error('Run URL must use HTTPS');
  const site = path.resolve(siteDir);
  const source = path.resolve(sourceDir);
  if (site === source || site.startsWith(source + path.sep) || source.startsWith(site + path.sep)) throw new Error('Source and site must be separate trees');
  if (fs.existsSync(site)) rejectLinks(site);
  const branchSlug = slugifyBranch(rawBranch);
  const branchDir = path.join(site, 'reports', branchSlug);
  const runDir = path.join(branchDir, 'runs', runKey);
  const paths = { branchUrlPath: `reports/${branchSlug}/`, runUrlPath: `reports/${branchSlug}/runs/${runKey}/` };
  const identity = { rawBranch, runKey, runId, runAttempt, sha, runUrl, sourceDigest: sourceDigest(source, available) };
  if (fs.existsSync(runDir)) {
    const existing = JSON.parse(fs.readFileSync(path.join(runDir, 'odhin-run.json'), 'utf8'));
    if (!Object.entries(identity).every(([key, value]) => existing[key] === value)) throw new Error('An existing report run differs and must not be overwritten');
  } else {
    fs.mkdirSync(path.dirname(runDir), { recursive: true });
    const staging = fs.mkdtempSync(path.join(path.dirname(runDir), '.odhin-'));
    try {
      for (const lane of available) fs.cpSync(path.join(source, lane), path.join(staging, lane), { recursive: true });
      const links = available.map(lane => `<li><a href="./${lane}/index.html">${lane === 'browser' ? 'Gallery browser' : 'Installed package and cache'} report</a></li>`).join('');
      fs.writeFileSync(path.join(staging, 'index.html'), page('RPX XUI Core Odhín reports', `<p>Branch: ${escapeHtml(rawBranch)} · commit: ${escapeHtml(sha)}</p><ul>${links}</ul><p><a href="${escapeHtml(runUrl)}">Open this Actions run and all validation evidence</a></p><p>Only generated browser reports are listed. The Actions result determines whether all required checks passed.</p>`));
      fs.mkdirSync(path.join(staging, 'presentation'), { recursive: true });
      fs.copyFileSync(path.join(__dirname, 'presentation/report-navigation.css'), path.join(staging, 'presentation/report-navigation.css'));
      for (const lane of available) {
        const file = path.join(staging, lane, 'index.html');
        const nav = `<link rel="stylesheet" href="../presentation/report-navigation.css"><nav class="odhin-report-navigation" aria-label="Odhín reports"><a href="../index.html">All reports for this run</a><a href="../../../index.html">${latestOnly ? 'Branch report' : 'Branch history'}</a><a href="../../../../../index.html">Report index</a></nav>`;
        fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/<body\b[^>]*>/i, match => match + nav));
      }
      fs.writeFileSync(path.join(staging, 'odhin-run.json'), JSON.stringify({ ...identity, available }, null, 2));
      fs.renameSync(staging, runDir);
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }
  const runs = fs.readdirSync(path.join(branchDir, 'runs')).filter(name => fs.existsSync(path.join(branchDir, 'runs', name, 'odhin-run.json'))).map(name => JSON.parse(fs.readFileSync(path.join(branchDir, 'runs', name, 'odhin-run.json'), 'utf8'))).sort((a, b) => Number(b.runId) - Number(a.runId) || Number(b.runAttempt) - Number(a.runAttempt));
  fs.writeFileSync(path.join(branchDir, 'index.html'), page(`Odhín · ${rawBranch}`, `<p><a href="./runs/${runs[0].runKey}/index.html">Latest run</a></p><ul>${runs.map(run => `<li><a href="./runs/${run.runKey}/index.html">Run ${run.runKey}</a> · ${escapeHtml(run.sha)}</li>`).join('')}</ul>`));
  const branches = fs.readdirSync(path.join(site, 'reports')).sort();
  fs.writeFileSync(path.join(site, 'index.html'), page('RPX XUI Core Odhín report history', `<ul>${branches.map(branch => `<li><a href="./reports/${encodeURIComponent(branch)}/index.html">${escapeHtml(branch)}</a></li>`).join('')}</ul>`));
  fs.writeFileSync(path.join(site, '.nojekyll'), '');
  return paths;
}

function directoryBytes(directory) {
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink()) throw new Error('Report trees must not contain symbolic links');
  if (stat.isFile()) return stat.size;
  if (!stat.isDirectory()) throw new Error('Report trees must contain only regular files');
  return fs.readdirSync(directory).reduce((total, name) => total + directoryBytes(path.join(directory, name)), 0);
}

function readArchivedRuns(archiveDir) {
  const archiveStat = fs.lstatSync(archiveDir);
  if (archiveStat.isSymbolicLink() || !archiveStat.isDirectory()) throw new Error('Immutable archive must be a real directory');
  const reportsDir = path.join(archiveDir, 'reports');
  const reportsStat = fs.lstatSync(reportsDir);
  if (reportsStat.isSymbolicLink() || !reportsStat.isDirectory()) throw new Error('Immutable archive has no safe reports directory');
  const branches = [];
  const runs = [];
  for (const branchSlug of fs.readdirSync(reportsDir).sort()) {
    const branchDir = path.join(reportsDir, branchSlug);
    const branchStat = fs.lstatSync(branchDir);
    if (branchStat.isSymbolicLink()) throw new Error(`Immutable archive contains a symbolic-link branch: ${branchSlug}`);
    if (!branchStat.isDirectory()) continue;
    const branchRunsDir = path.join(branchDir, 'runs');
    if (!fs.existsSync(branchRunsDir)) continue;
    const branchRunsStat = fs.lstatSync(branchRunsDir);
    if (branchRunsStat.isSymbolicLink()) throw new Error(`Immutable archive contains a symbolic-link run collection: ${branchSlug}`);
    if (!branchRunsStat.isDirectory()) continue;
    const branchRuns = [];
    for (const runKey of fs.readdirSync(branchRunsDir).sort()) {
      const runDir = path.join(branchRunsDir, runKey);
      const runStat = fs.lstatSync(runDir);
      if (runStat.isSymbolicLink()) throw new Error(`Immutable archive contains a symbolic-link run: ${branchSlug}/${runKey}`);
      if (!runStat.isDirectory()) continue;
      const identityPath = path.join(runDir, 'odhin-run.json');
      if (!fs.existsSync(identityPath)) continue;
      const identityStat = fs.lstatSync(identityPath);
      if (identityStat.isSymbolicLink()) throw new Error(`Immutable archive contains a symbolic-link identity: ${branchSlug}/${runKey}`);
      if (!identityStat.isFile()) continue;
      const identity = JSON.parse(fs.readFileSync(identityPath, 'utf8'));
      if (identity.runKey !== runKey || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(runKey) || slugifyBranch(identity.rawBranch) !== branchSlug || !/^\d+$/.test(identity.runId) || !/^\d+$/.test(identity.runAttempt) || new URL(identity.runUrl).protocol !== 'https:') {
        throw new Error(`Invalid immutable report identity: ${branchSlug}/${runKey}`);
      }
      if (!Array.isArray(identity.available) || !identity.available.length || identity.available.some(lane => !lanes.includes(lane)) || new Set(identity.available).size !== identity.available.length) {
        throw new Error(`Invalid immutable report lanes: ${branchSlug}/${runKey}`);
      }
      const run = { ...identity, branchSlug, runDir, runUrlPath: `reports/${branchSlug}/runs/${runKey}/`, archivePath: `reports/${branchSlug}/runs/${runKey}` };
      branchRuns.push(run);
      runs.push(run);
    }
    if (branchRuns.length) branches.push({ branchSlug, rawBranch: branchRuns[0].rawBranch, runs: branchRuns });
  }
  if (!runs.length) throw new Error('Immutable archive contains no complete Odhín reports');
  runs.sort((a, b) => Number(b.runId) - Number(a.runId) || Number(b.runAttempt) - Number(a.runAttempt) || a.rawBranch.localeCompare(b.rawBranch));
  for (const branch of branches) branch.runs.sort((a, b) => Number(b.runId) - Number(a.runId) || Number(b.runAttempt) - Number(a.runAttempt));
  branches.sort((a, b) => a.branchSlug.localeCompare(b.branchSlug));
  return { branches, runs };
}

function archiveBrowseUrl(repositoryUrl, run) {
  return `${repositoryUrl}/tree/odhin-reports/${run.archivePath}`;
}

function archivedLandingHtml(run, repositoryUrl, lane) {
  const archiveLink = `<a href="${escapeHtml(archiveBrowseUrl(repositoryUrl, run))}">Browse archived report files</a>`;
  const workflowLink = `<a href="${escapeHtml(run.runUrl)}">Open the source Actions run and its retained evidence</a>`;
  const content = `<p>The full report is retained in the immutable <code>odhin-reports</code> archive. This bounded Pages view keeps only the newest complete reports online.</p><p>${workflowLink}</p><p>${archiveLink}</p><p>Run ${escapeHtml(run.runKey)} · commit ${escapeHtml(run.sha)}${lane ? ` · report ${escapeHtml(lane)}` : ''}</p>`;
  return page('Odhín report archived', content);
}

function createArchiveLanding(stageDir, run, repositoryUrl) {
  const runDir = path.join(stageDir, run.runUrlPath);
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(runDir, 'index.html'), archivedLandingHtml(run, repositoryUrl));
  for (const lane of run.available) {
    const laneDir = path.join(runDir, lane);
    fs.mkdirSync(laneDir, { recursive: true });
    fs.writeFileSync(path.join(laneDir, 'index.html'), archivedLandingHtml(run, repositoryUrl, lane));
  }
}

function createPagesNavigation(stageDir, branches, runs, includedRunKeys, repositoryUrl) {
  const branchLinks = branches.map(branch => `<li><a href="./reports/${encodeURIComponent(branch.branchSlug)}/index.html">${escapeHtml(branch.rawBranch)}</a> · ${branch.runs.length} archived runs</li>`).join('');
  fs.writeFileSync(path.join(stageDir, 'index.html'), page('RPX XUI Core Odhín reports', `<p>This Pages site is a bounded view of complete reports. Older run links open archive landing pages; the immutable archive retains all report files.</p><ul>${branchLinks}</ul>`));
  for (const branch of branches) {
    const included = branch.runs.filter(run => includedRunKeys.has(`${run.branchSlug}/${run.runKey}`));
    const reports = included.map(run => `<li><a href="./runs/${encodeURIComponent(run.runKey)}/index.html">Run ${escapeHtml(run.runKey)}</a> · ${escapeHtml(run.sha)}</li>`).join('');
    const archiveLink = `${repositoryUrl}/tree/odhin-reports/reports/${encodeURIComponent(branch.branchSlug)}/runs`;
    const content = `<p>Branch: ${escapeHtml(branch.rawBranch)} · ${included.length} complete reports online · ${branch.runs.length - included.length} archived landing pages.</p>${included.length ? `<ul>${reports}</ul>` : '<p>No full report from this branch fits in the current Pages window.</p>'}<p><a href="${escapeHtml(archiveLink)}">Browse all immutable archived report files</a></p>`;
    fs.writeFileSync(path.join(stageDir, 'reports', branch.branchSlug, 'index.html'), page(`Odhín · ${branch.rawBranch}`, content));
  }
  fs.writeFileSync(path.join(stageDir, '.nojekyll'), '');
}

/**
 * Build a bounded Pages view without pruning the immutable source archive.
 * `maxBytes` bounds the uncompressed site tree; using a conservative uncompressed
 * budget leaves room for the upload/deployment packaging overhead.
 * @param {{ archiveDir: string, pagesDir: string, repositoryUrl: string, maxRuns?: number, maxBytes?: number }} options
 */
function stagePagesSnapshot({ archiveDir, pagesDir, repositoryUrl, maxRuns = DEFAULT_PAGES_RUN_LIMIT, maxBytes = DEFAULT_PAGES_BYTE_LIMIT }) {
  if (!Number.isSafeInteger(maxRuns) || maxRuns < 1 || !Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Pages run and byte limits must be positive safe integers');
  const repository = new URL(repositoryUrl);
  if (repository.protocol !== 'https:' || repository.username || repository.password || repository.search || repository.hash || !/^\/[^/]+\/[^/]+\/?$/.test(repository.pathname)) {
    throw new Error('Repository URL must identify an HTTPS repository without credentials, query, or fragment');
  }
  const archive = path.resolve(archiveDir);
  const pages = path.resolve(pagesDir);
  if (archive === pages || archive.startsWith(pages + path.sep) || pages.startsWith(archive + path.sep)) throw new Error('Archive and Pages trees must be separate');
  const { branches, runs } = readArchivedRuns(archive);
  const repoPath = repository.pathname.replace(/\/$/, '');
  for (const run of runs) {
    const sourceUrl = new URL(run.runUrl);
    if (sourceUrl.origin !== repository.origin || sourceUrl.pathname !== `${repoPath}/actions/runs/${run.runId}/attempts/${run.runAttempt}`) {
      throw new Error(`Source run URL does not match repository and attempt identity: ${run.runKey}`);
    }
  }
  const parent = path.dirname(pages);
  fs.mkdirSync(parent, { recursive: true });
  if (fs.existsSync(pages)) rejectLinks(pages);
  const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(pages)}.odhin-`));
  try {
    fs.mkdirSync(path.join(staging, 'reports'), { recursive: true });
    const includedRunKeys = new Set();
    for (const branch of branches) {
      const branchDir = path.join(staging, 'reports', branch.branchSlug);
      fs.mkdirSync(path.join(branchDir, 'runs'), { recursive: true });
      for (const run of branch.runs) createArchiveLanding(staging, run, repository.href.replace(/\/$/, ''));
    }
    createPagesNavigation(staging, branches, runs, includedRunKeys, repository.href.replace(/\/$/, ''));
    let bytes = directoryBytes(staging);
    if (bytes > maxBytes) throw new Error(`Archive landing pages and navigation exceed the ${maxBytes}-byte Pages budget`);
    let includedRuns = 0;
    for (const run of runs) {
      if (includedRuns >= maxRuns) break;
      const runSiteDir = path.join(staging, run.runUrlPath);
      const stubBytes = directoryBytes(runSiteDir);
      const available = validateSource(run.runDir);
      if (available.length !== run.available.length || !available.every(lane => run.available.includes(lane))) {
        throw new Error(`Immutable report contents differ from archived lane metadata: ${run.runKey}`);
      }
      const fullBytes = directoryBytes(run.runDir);
      const projectedBytes = bytes - stubBytes + fullBytes;
      if (projectedBytes > maxBytes) {
        if (includedRuns === 0) throw new Error(`The newest complete report cannot fit in the ${maxBytes}-byte Pages budget`);
        break;
      }
      fs.rmSync(runSiteDir, { recursive: true, force: true });
      fs.cpSync(run.runDir, runSiteDir, { recursive: true, errorOnExist: true });
      includedRunKeys.add(`${run.branchSlug}/${run.runKey}`);
      includedRuns += 1;
      createPagesNavigation(staging, branches, runs, includedRunKeys, repository.href.replace(/\/$/, ''));
      const exactBytes = directoryBytes(staging);
      if (exactBytes > maxBytes) {
        fs.rmSync(runSiteDir, { recursive: true, force: true });
        createArchiveLanding(staging, run, repository.href.replace(/\/$/, ''));
        includedRunKeys.delete(`${run.branchSlug}/${run.runKey}`);
        includedRuns -= 1;
        createPagesNavigation(staging, branches, runs, includedRunKeys, repository.href.replace(/\/$/, ''));
        bytes = directoryBytes(staging);
        if (includedRuns === 0) throw new Error(`The newest complete report cannot fit in the ${maxBytes}-byte Pages budget`);
        break;
      }
      bytes = exactBytes;
    }
    createPagesNavigation(staging, branches, runs, includedRunKeys, repository.href.replace(/\/$/, ''));
    bytes = directoryBytes(staging);
    if (bytes > maxBytes) throw new Error(`Staged Pages site exceeds the ${maxBytes}-byte Pages budget`);
    replacePagesDirectory(staging, pages);
    return { includedRuns, totalRuns: runs.length, bytes, pagesDir: pages };
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

/** @param {string} staging @param {string} pages */
function replacePagesDirectory(staging, pages) {
  let backup;
  if (fs.existsSync(pages)) {
    backup = `${pages}.previous-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    fs.renameSync(pages, backup);
  }
  try {
    fs.renameSync(staging, pages);
  } catch (error) {
    if (backup) fs.renameSync(backup, pages);
    throw error;
  }
  if (backup) fs.rmSync(backup, { recursive: true, force: true });
}

function validateLatestSource(sourceDir) {
  if (validateSource(sourceDir).length !== lanes.length) throw new Error('Both Odhín report lanes are required');
  const browser = path.join(sourceDir, 'browser');
  const coverage = path.join(browser, 'source-coverage', 'index.html');
  if (!fs.existsSync(coverage) || !fs.statSync(coverage).isFile() || !fs.statSync(coverage).size ||
      !fs.readFileSync(path.join(browser, 'index.html'), 'utf8').includes('source-coverage/index.html')) {
    throw new Error('Gallery Odhín report is missing its linked source coverage');
  }
}

/** @param {{id: string, attempt: string, sha: string, branch: string, status: string, conclusion: string|null}} run */
function checkLatestIdentity(run) {
  if (!/^\d+$/.test(run.id) || !/^\d+$/.test(run.attempt) || !/^[a-f0-9]{40}$/.test(run.sha) ||
      !/^[A-Za-z0-9._-]+$/.test(run.branch) || !/^[a-z_]+$/.test(run.status) ||
      (run.status === 'completed' ? !/^[a-z_]+$/.test(run.conclusion ?? '') : run.conclusion !== null)) {
    throw new Error('Invalid Odhín CI attempt identity');
  }
}

/** @param {string} staging @param {string} base */
function writeHistoricalNavigation(staging, base) {
  const project = '/rpx-xui-core-lib';
  const fallback = `<p>This report URL is no longer served here. <a href="${project}/">Open the current report</a>.</p>`
    + `<p><a id="archive-link" href="${base}/tree/odhin-reports/reports/master/runs">Browse the historical archive</a>`
    + ` · <a id="actions-link" href="${base}/actions/workflows/ci.yml">Find the CI run in Actions</a></p>`
    + `<script defer src="${project}/odhin-historical-link.js"></script>`;
  fs.writeFileSync(path.join(staging, '404.html'), page('Find an older Odhín report', fallback));
  const script = String.raw`
(() => {
  const match = /^\/rpx-xui-core-lib\/reports\/master\/runs\/([1-9]\d{0,19})-attempt-([1-9]\d{0,2})(?:\/(browser|cache-upgrade))?(?:\/index\.html|\/)?$/.exec(window.location.pathname);
  if (!match) return;
  const [, id, attempt, lane] = match;
  const repo = 'https://github.com/hmcts/rpx-xui-core-lib';
  document.getElementById('actions-link').href = repo + '/actions/runs/' + id + '/attempts/' + attempt;
  document.getElementById('archive-link').href = repo + '/tree/odhin-reports/reports/master/runs/' + id + '-attempt-' + attempt + (lane ? '/' + lane : '');
})();
`;
  fs.writeFileSync(path.join(staging, 'odhin-historical-link.js'), script);
}

/** @typedef {{id: string, attempt: string, sha: string, branch: string, status: string, conclusion: string|null}} CiAttempt */
/** @param {CiAttempt} latest @param {{run: CiAttempt, sourceDir: string, artifactId: string, artifactDigest: string}} report @param {string} pages */
function validateReportEligibility(latest, report, pages) {
  const source = path.resolve(report.sourceDir);
  if (source === pages || source.startsWith(pages + path.sep) || pages.startsWith(source + path.sep)) {
    throw new Error('Source and Pages trees must be separate');
  }
  checkLatestIdentity(report.run);
  if (report.run.branch !== latest.branch || report.run.status !== 'completed' || report.run.conclusion === 'cancelled' ||
      BigInt(report.run.id) > BigInt(latest.id) ||
      (report.run.id === latest.id && (report.run.sha !== latest.sha || BigInt(report.run.attempt) > BigInt(latest.attempt))) ||
      !/^\d+$/.test(report.artifactId) || !/^sha256:[a-f0-9]{64}$/.test(report.artifactDigest)) {
    throw new Error('Report does not match an eligible latest or earlier CI attempt');
  }
  validateLatestSource(report.sourceDir);
}

/** @param {string} staging @param {string} branchDir @param {{run: CiAttempt, sourceDir: string, artifactId: string, artifactDigest: string}} report @param {boolean} stale @param {string} status @param {(run: CiAttempt) => string} runUrl @param {(run: CiAttempt) => string} runLabel @param {(run: CiAttempt) => string} resultLabel */
function writeLatestReport(staging, branchDir, report, stale, status, runUrl, runLabel, resultLabel) {
  const run = report.run;
  const runKey = `${run.id}-attempt-${run.attempt}`;
  publishReport({ sourceDir: report.sourceDir, siteDir: staging, rawBranch: run.branch, runKey,
    runId: run.id, runAttempt: run.attempt, sha: run.sha, runUrl: runUrl(run), latestOnly: true });
  const runDir = path.join(branchDir, 'runs', runKey);
  const { sourceDigest } = JSON.parse(fs.readFileSync(path.join(runDir, 'odhin-run.json'), 'utf8'));
  const identity = { ...run, artifactId: report.artifactId, artifactDigest: report.artifactDigest, sourceDigest };
  const runIndex = path.join(runDir, 'index.html');
  const reportKind = run.conclusion === 'success' ? 'Browser report from successful CI' : 'Diagnostic browser report. Full CI did not pass.';
  const reportStatus = `<p><strong>Report source CI status: ${resultLabel(run)}</strong> · ${reportKind}${stale ? ' · This report is from an earlier attempt.' : ''}</p>`;
  fs.writeFileSync(runIndex, fs.readFileSync(runIndex, 'utf8').replace('</h1>', '</h1>' + status + reportStatus));
  const link = `<p>${stale ? '<strong>Showing the last verified report.</strong> ' : ''}<a href="./runs/${runKey}/index.html">${runLabel(run)} report</a> · report CI status: ${resultLabel(run)} · ${reportKind}</p>`;
  return { identity, link };
}

/** @param {{pagesDir: string, repositoryUrl: string, latest: CiAttempt, report?: {run: CiAttempt, sourceDir: string, artifactId: string, artifactDigest: string}, maxBytes?: number}} options */
function stageLatestReport({ pagesDir, repositoryUrl, latest, report, maxBytes = DEFAULT_PAGES_BYTE_LIMIT }) {
  const repository = new URL(repositoryUrl);
  if (repository.protocol !== 'https:' || repository.username || repository.password || repository.search || repository.hash ||
      !/^\/[^/]+\/[^/]+\/?$/.test(repository.pathname) || !Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error('Latest Pages needs a trusted repository URL and positive byte budget');
  }
  checkLatestIdentity(latest);
  const pages = path.resolve(pagesDir);
  if (report) validateReportEligibility(latest, report, pages);

  const base = repository.href.replace(/\/$/, '');
  if (fs.existsSync(pages)) rejectLinks(pages);
  fs.mkdirSync(path.dirname(pages), { recursive: true });
  const staging = fs.mkdtempSync(path.join(path.dirname(pages), '.odhin-latest-'));
  const branchSlug = slugifyBranch(latest.branch);
  /** @param {CiAttempt} run */
  const runUrl = run => `${base}/actions/runs/${run.id}/attempts/${run.attempt}`;
  /** @param {CiAttempt} run */
  const runLabel = run => `Run ${escapeHtml(run.id)} attempt ${escapeHtml(run.attempt)}`;
  /** @param {CiAttempt} run */
  const resultLabel = run => escapeHtml((run.conclusion ?? run.status).replaceAll('_', ' '));
  const stale = Boolean(report && (report.run.id !== latest.id || report.run.attempt !== latest.attempt));
  const status = `<p><strong>Latest CI status: ${resultLabel(latest)}</strong> · <a href="${runUrl(latest)}">${runLabel(latest)}</a> · commit ${escapeHtml(latest.sha)}</p>`;
  const archiveLink = `<p><a href="${base}/tree/odhin-reports/reports/${branchSlug}/runs">Browse historical Odhín reports</a></p>`;

  try {
    const branchDir = path.join(staging, 'reports', branchSlug);
    fs.mkdirSync(branchDir, { recursive: true });
    let reportLink = '<p>No verified two-lane Odhín report is available for the recent CI attempts.</p>';
    /** @type {(CiAttempt & {artifactId: string, artifactDigest: string, sourceDigest: string}) | null} */
    let reportIdentity = null;
    if (report) {
      const written = writeLatestReport(staging, branchDir, report, stale, status, runUrl, runLabel, resultLabel);
      reportIdentity = written.identity;
      reportLink = written.link;
    }
    const title = 'RPX XUI Core Odhín reports';
    const branchLink = `<p><a href="./reports/${branchSlug}/index.html">Open the ${escapeHtml(latest.branch)} report view</a></p>`;
    let rootSummary = '';
    if (stale) rootSummary = '<p>This CI attempt has no verified two-lane Odhín report. The branch view retains the last verified report.</p>';
    else if (!report) rootSummary = '<p>No verified two-lane Odhín report is available.</p>';
    fs.writeFileSync(path.join(staging, 'index.html'), page(title, status + rootSummary + branchLink + archiveLink));
    fs.writeFileSync(path.join(branchDir, 'index.html'), page(`Odhín · ${latest.branch}`, status + reportLink + archiveLink));
    fs.writeFileSync(path.join(staging, '.nojekyll'), '');
    writeHistoricalNavigation(staging, base);
    fs.writeFileSync(path.join(staging, 'latest.json'), JSON.stringify({ schemaVersion: 1, latest, report: reportIdentity, stale }, null, 2) + '\n');
    const bytes = directoryBytes(staging);
    if (bytes > maxBytes) throw new Error(`Staged Pages site exceeds the ${maxBytes}-byte Pages budget`);
    replacePagesDirectory(staging, pages);
    return { includedRuns: Number(Boolean(report)), latest, report: reportIdentity, stale, bytes, pagesDir: pages };
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    const args = Object.fromEntries(Array.from({ length: (process.argv.length - 2) / 2 }, (_, index) => [process.argv[2 + index * 2], process.argv[3 + index * 2]]));
    if (args['--check-source']) validateSource(args['--check-source']);
    else if (args['--stage-pages']) console.log(JSON.stringify(stagePagesSnapshot({ archiveDir: args['--archive'], pagesDir: args['--stage-pages'], repositoryUrl: args['--repository'], maxRuns: Number(args['--max-runs'] ?? DEFAULT_PAGES_RUN_LIMIT), maxBytes: Number(args['--max-bytes'] ?? DEFAULT_PAGES_BYTE_LIMIT) })));
    else console.log(JSON.stringify(publishReport({ sourceDir: args['--source'], siteDir: args['--site'], rawBranch: args['--branch'], runKey: args['--run-key'], runId: args['--run-id'], runAttempt: args['--run-attempt'], sha: args['--sha'], runUrl: args['--run-url'] })));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { publishReport, slugifyBranch, validateSource, stagePagesSnapshot, stageLatestReport, validateLatestSource, DEFAULT_PAGES_RUN_LIMIT, DEFAULT_PAGES_BYTE_LIMIT };
