import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { writeFeatureMatrix } from './feature-evidence-matrix.mjs';
import { withEvidenceRunLock } from './evidence-run-lock.mjs';
import { assertEditorCoverageTarget, renderCoverageSection, writeSourceCoverageReport } from './source-coverage-report.mjs';

withEvidenceRunLock(process.cwd(), () => {
const runId = randomUUID();
process.env.CORE_EVIDENCE_RUN_ID = runId;
process.env.CORE_SOURCE_COVERAGE = '1';
rmSync('test-results', { recursive: true, force: true });
mkdirSync('test-results/lane-provenance', { recursive: true });
const identity = { ...currentIdentity(process.cwd()), sourceSnapshot: sourceSnapshot(process.cwd()) };
writeFileSync('test-results/lane-provenance/run.json', JSON.stringify(identity) + '\n');
const result = spawnSync(process.execPath, ['.yarn/releases/yarn-4.19.0.cjs', 'test:all:sequence'], { stdio: 'inherit', env: process.env });
if (result.error) throw result.error;
if (result.status === 0) {
  writeFeatureMatrix(process.cwd(), currentIdentity(process.cwd()), true);
  const coverage = writeSourceCoverageReport(process.cwd(), identity);
  const report = 'test-results/odhin/browser/index.html';
  const html = readFileSync(report, 'utf8');
  if (!html.includes('</body>') || html.includes('id="source-coverage-evidence"')) throw new Error('Cannot attach source coverage');
  writeFileSync(report, html.replace('</body>', `${renderCoverageSection(coverage)}</body>`));
  const verification = spawnSync(process.execPath, ['tests/reporters/browser-check.cjs', report, '--feature-matrix', '--source-coverage'], { stdio: 'inherit', env: process.env });
  if (verification.error) throw verification.error;
  if (verification.status !== 0) throw new Error('Modified feature evidence report failed browser verification');
  assertEditorCoverageTarget(coverage.layers.editor.aggregate);
} else {
  try { writeFeatureMatrix(process.cwd(), currentIdentity(process.cwd()), false); } catch (error) {
    console.error('Unable to add feature evidence to the failed run report:', error.message);
  }
}
process.exitCode = result.status ?? 1;

});
