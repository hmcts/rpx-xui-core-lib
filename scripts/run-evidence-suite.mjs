import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { writeFeatureMatrix } from './feature-evidence-matrix.mjs';
import { withEvidenceRunLock } from './evidence-run-lock.mjs';
import { assertEditorCoverageTarget, attachSourceCoverageSection } from './source-coverage-report.mjs';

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
} else {
  try { writeFeatureMatrix(process.cwd(), currentIdentity(process.cwd()), false); } catch (error) {
    console.error('Unable to add feature evidence to the failed run report:', error.message);
  }
}
try {
  const coverage = attachSourceCoverageSection(process.cwd(), identity);
  const verification = spawnSync(process.execPath, ['tests/reporters/browser-check.cjs', 'test-results/odhin/browser/index.html', ...(result.status === 0 ? [] : ['--diagnostic-matrix']), '--feature-matrix', '--source-coverage'], { stdio: 'inherit', env: process.env });
  if (verification.error) throw verification.error;
  if (verification.status !== 0) throw new Error('Modified feature evidence report failed browser verification');
  if (result.status === 0) assertEditorCoverageTarget(coverage.layers.editor.aggregate);
} catch (error) {
  if (result.status === 0) throw error;
  console.error('Unable to add source coverage to the failed run report:', error.message);
}
process.exitCode = result.status ?? 1;

});
