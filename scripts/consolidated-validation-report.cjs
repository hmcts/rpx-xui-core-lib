const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, appendFileSync, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');

const contracts = require('../tests/contracts.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function createValidationReport({ evidenceRoot, output, expected, buildResult, auditResult, reportCheckResult = 'skipped' }) {
  const root = resolve(evidenceRoot);
  const build = join(root, 'evidence/build');
  const testResults = join(build, 'test-results');
  const issues = [];
  const lanes = [];
  let run;
  try {
    run = JSON.parse(readFileSync(join(testResults, 'lane-provenance/run.json'), 'utf8'));
    if (['sourceSha', 'runId', 'attempt'].some(key => run[key] !== expected[key])) issues.push('Build evidence source/run/attempt does not match this workflow run.');
    if (!/^[a-f0-9-]{36}$/.test(run.invocationId ?? '') || !/^[a-f0-9]{64}$/.test(run.sourceSnapshot ?? '') || run.dirty !== false) issues.push('Build evidence invocation, source snapshot or clean source state is invalid.');
    const completion = JSON.parse(readFileSync(join(testResults, 'lane-provenance/completion.json'), 'utf8'));
    if (completion.schemaVersion !== 1 || completion.scope !== 'test:all' || completion.completed !== true || ['sourceSha', 'runId', 'attempt', 'invocationId', 'sourceSnapshot', 'dirty'].some(key => completion[key] !== run[key])) issues.push('Full-suite completion receipt is missing, failed or unbound.');
  } catch { issues.push('Build run identity or full-suite completion evidence is missing or invalid.'); }

  for (const [lane, config] of Object.entries(contracts)) {
    let state = 'MISSING';
    try {
      const report = join(testResults, config.report.replace(/^test-results\//, ''));
      const receipt = JSON.parse(readFileSync(join(testResults, 'lane-provenance', `${lane}.json`), 'utf8'));
      const bytes = readFileSync(report);
      if (receipt.schemaVersion !== 1 || receipt.lane !== lane || receipt.completed !== true || !run ||
        ['sourceSha', 'runId', 'attempt', 'invocationId', 'sourceSnapshot'].some(key => receipt[key] !== run[key]) || receipt.reportSha256 !== hash(bytes)) {
        state = 'INVALID';
      } else state = 'PASS';
    } catch { /* Keep lane state explicit below. */ }
    if (state !== 'PASS') issues.push(`${lane} evidence is ${state.toLowerCase()}.`);
    lanes.push(`<tr><th>${esc(lane)}</th><td>${state}</td><td>${config.required.length}</td></tr>`);
  }

  let translationComparison = 'MISSING';
  try {
    const comparison = JSON.parse(readFileSync(join(testResults, 'translation-side-by-side/comparison.json'), 'utf8'));
    const browserPath = join(testResults, comparison.browserReport);
    const browserBytes = readFileSync(browserPath);
    if (comparison.schemaVersion === 1 && comparison.completed === true && run &&
      ['sourceSha', 'runId', 'attempt', 'invocationId', 'sourceSnapshot', 'dirty'].every(key => comparison.suiteIdentity?.[key] === run[key]) &&
      comparison.browserReportSha256 === hash(browserBytes) && comparison.executed === 2 && comparison.passed === 2 &&
      comparison.receipt?.acceptanceBoundary?.startsWith('Synthetic packed-consumer comparison only;')) {
      translationComparison = 'PASS';
    } else translationComparison = 'INVALID';
  } catch { /* Keep the comparison gate visible when evidence is absent. */ }
  if (translationComparison !== 'PASS') issues.push(`Translation side-by-side evidence is ${translationComparison.toLowerCase()}.`);
  lanes.push(`<tr><th>translationSideBySide</th><td>${translationComparison}</td><td>2</td></tr>`);

  const browser = 'evidence/build/test-results/odhin/browser/index.html';
  const cache = 'evidence/build/test-results/odhin/cache-upgrade/index.html';
  for (const [path, title] of [[browser, 'Browser feature report'], [cache, 'Cache-upgrade report']]) {
    if (!existsSync(join(root, path))) issues.push(`${title} is missing.`);
  }
  const auditBase = join(root, 'evidence/audit');
  const auditPath = existsSync(join(auditBase, 'dependency-audit.jsonl')) ? 'evidence/audit/dependency-audit.jsonl' :
    existsSync(join(auditBase, 'test-results/dependency-audit.jsonl')) ? 'evidence/audit/test-results/dependency-audit.jsonl' : null;
  const auditCodePath = auditPath?.replace('dependency-audit.jsonl', 'dependency-audit.exit-code');
  let auditCode = null;
  try {
    const rawCode = readFileSync(join(root, auditCodePath), 'utf8').trim();
    if (/^(0|[1-9]\d*)$/.test(rawCode)) auditCode = Number(rawCode);
  } catch { /* missing audit is incomplete */ }
  let auditSummary = 'Counts unavailable; raw audit is retained in the bundle.';
  try {
    const audit = JSON.parse(readFileSync(join(root, auditPath), 'utf8'));
    const counts = audit.metadata?.vulnerabilities;
    if (counts && ['critical', 'high', 'moderate', 'low', 'info'].every(key => Number.isInteger(counts[key]))) {
      auditSummary = `Advisories: ${['critical', 'high', 'moderate', 'low', 'info'].map(key => `${key} ${counts[key]}`).join(', ')}.`;
    } else if (auditCode === 0) auditSummary = 'Audit completed with exit code 0; advisory counts were not present in the payload.';
  } catch { /* Keep audit summary unavailable for malformed or absent output. */ }
  try {
    const auditIdentityPath = existsSync(join(auditBase, 'audit-identity.json')) ? 'audit-identity.json' :
      existsSync(join(auditBase, 'test-results/audit-identity.json')) ? 'test-results/audit-identity.json' :
        existsSync(join(auditBase, 'identity.json')) ? 'identity.json' : 'test-results/identity.json';
    const auditIdentity = JSON.parse(readFileSync(join(auditBase, auditIdentityPath), 'utf8'));
    if (['sourceSha', 'runId', 'attempt'].some(key => auditIdentity[key] !== expected[key])) issues.push('Dependency-audit evidence is bound to a different source or workflow run.');
  } catch { issues.push('Dependency-audit run identity evidence is missing or invalid.'); }
  if (auditResult !== 'success' || !auditPath || auditCode !== 0) issues.push(auditResult === 'success' ? 'Dependency-audit evidence is missing or failed.' : `Dependency-audit job result: ${auditResult}.`);
  if (buildResult !== 'success') issues.push(`Build job result: ${buildResult}.`);
  if (reportCheckResult === 'failure') issues.push('Odhín report source validation failed.');

  const status = !issues.length ? 'PASS' : (buildResult === 'failure' || auditResult === 'failure' || auditCode > 0 || reportCheckResult === 'failure' ? 'FAIL' : 'INCOMPLETE');
  const browserFrame = existsSync(join(root, browser)) ? `<iframe title="Gallery browser feature groups" src="${browser}" loading="lazy"></iframe>` : '<p>Browser report unavailable.</p>';
  const cacheFrame = existsSync(join(root, cache)) ? `<iframe title="Cache upgrade evidence" src="${cache}" loading="lazy"></iframe>` : '<p>Cache-upgrade report unavailable.</p>';
  const maintenancePath = existsSync(join(auditBase, 'dependency-maintenance.exit-code')) ? 'evidence/audit/dependency-maintenance.exit-code' : 'evidence/audit/test-results/dependency-maintenance.exit-code';
  let maintenanceCode = 'unavailable';
  try { maintenanceCode = readFileSync(join(root, maintenancePath), 'utf8').trim(); } catch { /* Keep missing maintenance evidence visible. */ }
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Core library validation report</title><style>body{font:16px system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#18212b}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:.4rem;text-align:left}iframe{width:100%;height:70vh;border:1px solid #bbb}code{overflow-wrap:anywhere}.status{padding:.75rem;background:#eee;font-weight:bold}</style><h1>Core library validation report</h1><p class="status">Overall: ${status}</p><p>Commit <code>${esc(expected.sourceSha)}</code> · run ${esc(expected.runId)} · attempt ${esc(expected.attempt)}</p><h2>Validation lanes</h2><p>Build job: ${esc(buildResult)}. Dependency audit job: ${esc(auditResult)}.</p><table><thead><tr><th>Lane</th><th>Evidence status</th><th>Required checks</th></tr></thead><tbody>${lanes.join('')}</tbody></table><h2>Translation side-by-side comparison</h2><p>Status: ${translationComparison}. This is a synthetic packed-consumer comparison; it does not establish registry publication, live endpoint behavior, real application integration, document language behavior, assistive-technology acceptance or release approval.</p><h2>Browser validation: 61 feature groups</h2>${browserFrame}<h2>Cache-upgrade browser validation</h2>${cacheFrame}<h2>Dependency audit</h2><p>${esc(auditSummary)} Security audit exit code: ${auditCode === null ? 'unavailable' : esc(auditCode)}. Maintenance scan exit code: ${esc(maintenanceCode)}.</p><h2>Assessment details</h2>${issues.length ? `<ul>${issues.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : '<p>All required reports are bound to this source and workflow run, and both jobs succeeded.</p>'}<p>Raw receipts, reports, traces and audit files are retained in this artifact under <code>evidence/</code>.</p></html>`;
  writeFileSync(output, html);
  return { status, issues };
}

if (require.main === module) {
  const root = process.env.REPORT_ROOT ?? 'validation-bundle';
  const result = createValidationReport({
    evidenceRoot: root,
    output: join(root, 'validation-report.html'),
    expected: { sourceSha: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT },
    buildResult: process.env.BUILD_RESULT ?? 'unknown',
    auditResult: process.env.AUDIT_RESULT ?? 'unknown',
    reportCheckResult: process.env.REPORT_CHECK_RESULT ?? 'skipped'
  });
  console.log(`Consolidated report status: ${result.status}`);
  if (result.issues.length) console.log(result.issues.map(issue => `- ${issue}`).join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `status=${result.status}\n`);
}

module.exports = { createValidationReport };
