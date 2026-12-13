import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { writeFeatureMatrix } from './feature-evidence-matrix.mjs';
import { checkContracts } from './check-contracts.mjs';
import { verifyNativeJUnitReceipts } from './native-junit.mjs';
import { withEvidenceRunLock } from './evidence-run-lock.mjs';
import { assertEditorCoverageTarget, attachSourceCoverageSection } from './source-coverage-report.mjs';

await withEvidenceRunLock(process.cwd(), async execute => {
const runId = process.env.CORE_EVIDENCE_RUN_ID ?? randomUUID();
if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(runId)) throw new Error('Invalid Core evidence invocation ID');
process.env.CORE_EVIDENCE_RUN_ID = runId;
process.env.CORE_SOURCE_COVERAGE = '1';
rmSync('test-results', { recursive: true, force: true });
mkdirSync('test-results/lane-provenance', { recursive: true });
const identity = { ...currentIdentity(process.cwd()), sourceSnapshot: sourceSnapshot(process.cwd()) };
writeFileSync('test-results/lane-provenance/run.json', JSON.stringify(identity) + '\n');
const result = await execute(process.execPath, ['.yarn/releases/yarn-4.19.0.cjs', 'test:all:sequence'], { stdio: 'inherit', env: process.env });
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
  const verification = await execute(process.execPath, ['tests/reporters/browser-check.cjs', 'test-results/odhin/browser/index.html', ...(result.status === 0 ? [] : ['--diagnostic-matrix']), '--feature-matrix', '--source-coverage'], { stdio: 'inherit', env: process.env });
  if (verification.error) throw verification.error;
  if (verification.status !== 0) throw new Error('Modified feature evidence report failed browser verification');
  if (result.status === 0) assertEditorCoverageTarget(coverage.layers.editor.aggregate);
} catch (error) {
  if (result.status === 0) throw error;
  console.error('Unable to add source coverage to the failed run report:', error.message);
}
if (result.status === 0) {
  const root = process.cwd();
  const completion = 'test-results/lane-provenance/completion.json';
  try {
    verifyNativeJUnitReceipts(root, identity);
    const current = currentIdentity(root);
    if (['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty'].some(key => current[key] !== identity[key]) || sourceSnapshot(root) !== identity.sourceSnapshot) {
      throw new Error('Source or identity changed before suite completion');
    }
    writeFileSync(completion, JSON.stringify({ schemaVersion: 1, scope: 'test:all', completed: true, ...identity }) + '\n');
    console.log(`Completed suite contracts passed: ${checkContracts(root, identity)}`);
  } catch (error) {
    rmSync(completion, { force: true });
    throw error;
  }
}
process.exitCode = result.status ?? 1;

});
