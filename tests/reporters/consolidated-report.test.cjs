const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { createHash } = require('node:crypto');
const inventory = require('../../tests/contracts.json');
const { createValidationReport } = require('../../scripts/consolidated-validation-report.cjs');

function evidence() {
  const root = mkdtempSync(join(tmpdir(), 'core-report-'));
  const identity = { sourceSha: 'a'.repeat(40), runId: '12345', attempt: '2', invocationId: '123e4567-e89b-42d3-a456-426614174000', sourceSnapshot: 'b'.repeat(64), dirty: false };
  const write = (path, value) => { const target = join(root, path); mkdirSync(require('node:path').dirname(target), { recursive: true }); writeFileSync(target, value); return target; };
  const buildWrite = (path, value) => write(join('evidence/build', path), value);
  buildWrite('test-results/lane-provenance/run.json', JSON.stringify(identity));
  buildWrite('test-results/lane-provenance/completion.json', JSON.stringify({ schemaVersion: 1, scope: 'test:all', completed: true, ...identity }));
  for (const [lane, config] of Object.entries(inventory)) {
    const raw = lane === 'browser' ? '<html>61 feature groups</html>' : lane === 'cacheBrowser' ? '<html>Cache upgrade</html>' : `report:${lane}`;
    buildWrite(config.report, raw);
    buildWrite(`test-results/lane-provenance/${lane}.json`, JSON.stringify({ schemaVersion: 1, lane, ...identity, completed: true, reportSha256: createHash('sha256').update(raw).digest('hex') }));
  }
  buildWrite('test-results/odhin/browser/index.html', '<html>61 feature groups</html>');
  buildWrite('test-results/odhin/cache-upgrade/index.html', '<html>Cache upgrade</html>');
  const comparisonBrowser = '<json>two passed translation comparisons</json>';
  buildWrite('test-results/translation-side-by-side/run-1/playwright.json', comparisonBrowser);
  buildWrite('test-results/translation-side-by-side/comparison.json', JSON.stringify({
    schemaVersion: 1, completed: true, suiteIdentity: identity,
    receipt: { acceptanceBoundary: 'Synthetic packed-consumer comparison only; does not establish release approval.' },
    browserReport: 'translation-side-by-side/run-1/playwright.json',
    browserReportSha256: createHash('sha256').update(comparisonBrowser).digest('hex'), executed: 2, passed: 2
  }));
  write('evidence/audit/dependency-audit.jsonl', '{"metadata":{}}\n');
  write('evidence/audit/dependency-audit.exit-code', '0\n');
  write('evidence/audit/identity.json', JSON.stringify({ sourceSha: identity.sourceSha, runId: identity.runId, attempt: identity.attempt }));
  return { root, identity };
}

test('generates one report with bound lane, browser, cache and audit evidence', () => {
  const fixture = evidence();
  try {
    const out = join(fixture.root, 'validation-report.html');
    const result = createValidationReport({ evidenceRoot: fixture.root, output: out, expected: fixture.identity, buildResult: 'success', auditResult: 'success' });
    const html = readFileSync(out, 'utf8');
    assert.equal(result.status, 'PASS', result.issues.join('; '));
    assert.match(html, /61 feature groups/);
    assert.match(html, /title="Gallery browser feature groups"/);
    assert.match(html, /Cache upgrade/);
    assert.match(html, /Security audit exit code/);
    assert.match(html, /Required checks/);
    assert.match(html, /Translation side-by-side comparison/);
    assert.match(html, /Status: PASS/);
    assert.doesNotMatch(html, /raw report|href="evidence\//);
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('never passes when the commit identity differs or audit evidence is missing', () => {
  const fixture = evidence();
  try {
    const out = join(fixture.root, 'validation-report.html');
    const mismatched = createValidationReport({ evidenceRoot: fixture.root, output: out, expected: { ...fixture.identity, sourceSha: 'c'.repeat(40) }, buildResult: 'success', auditResult: 'success' });
    assert.notEqual(mismatched.status, 'PASS');
    rmSync(join(fixture.root, 'evidence/audit/dependency-audit.exit-code'));
    const missingAudit = createValidationReport({ evidenceRoot: fixture.root, output: out, expected: fixture.identity, buildResult: 'success', auditResult: 'success' });
    assert.notEqual(missingAudit.status, 'PASS');
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('does not pass when translation comparison evidence is absent or unbound', () => {
  const fixture = evidence();
  try {
    const out = join(fixture.root, 'validation-report.html');
    const comparisonPath = join(fixture.root, 'evidence/build/test-results/translation-side-by-side/comparison.json');
    rmSync(comparisonPath);
    const missing = createValidationReport({ evidenceRoot: fixture.root, output: out, expected: fixture.identity, buildResult: 'success', auditResult: 'success' });
    assert.notEqual(missing.status, 'PASS');
    writeFileSync(comparisonPath, JSON.stringify({ schemaVersion: 1, completed: true, suiteIdentity: { ...fixture.identity, sourceSha: 'c'.repeat(40) }, executed: 2, passed: 2 }));
    const failed = createValidationReport({ evidenceRoot: fixture.root, output: out, expected: fixture.identity, buildResult: 'success', auditResult: 'success' });
    assert.notEqual(failed.status, 'PASS');
  } finally { rmSync(fixture.root, { recursive: true, force: true }); }
});

test('workflow exposes one consolidated report artifact and one summary link', () => {
  const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8');
  assert.doesNotMatch(workflow, /name: core-lib-odhin-attempt-\$\{\{ github\.run_attempt \}\}/);
  assert.match(workflow, /consolidated-validation-report\.cjs/);
  assert.match(workflow, /needs: \[build, dependency-audit\]/);
  assert.match(workflow, /name: validation-foundation-evidence-attempt-\$\{\{ github\.run_attempt \}\}/);
  assert.match(workflow, /name: dependency-audit-evidence-attempt-\$\{\{ github\.run_attempt \}\}/);
  assert.match(workflow, /pattern: '\*-evidence-attempt-\$\{\{ github\.run_attempt \}\}'/);
  assert.match(workflow, /merge-multiple: false/);
  assert.equal((workflow.match(/\[Download /g) ?? []).length, 1);
  assert.doesNotMatch(workflow, /Download Odhín browser reports|Download dependency audit report|Download all native validation evidence/);
});
