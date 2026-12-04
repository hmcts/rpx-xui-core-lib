import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentIdentity } from './evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from './evidence-source-snapshot.mjs';
import { withEvidenceRunLock } from './evidence-run-lock.mjs';
import { assertEditorCoverageTarget, writeSourceCoverageReport } from './source-coverage-report.mjs';

/** @param {(command: string, args: string[], options: import('node:child_process').SpawnSyncOptions) => ({ status?: number | null, signal?: string, error?: Error } | Promise<{ status?: number | null, signal?: string, error?: Error }>)} [execute] */
export async function runCoverageLayers(root, execute = spawnSync) {
  // Angular's two native targets share a raw output path, so keep these sequential.
  for (const args of [
    ['scripts/core-yarn.mjs', 'test:node:server'],
    ['scripts/run-vitest-contracts.mjs', 'i18n'],
    ['scripts/run-vitest-contracts.mjs', 'editor'],
  ]) {
    const result = await execute(process.execPath, args, { cwd: root, env: process.env, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Source coverage command ${args.join(' ')} exited ${result.status ?? result.signal}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error('Source coverage takes no arguments');
  const root = fileURLToPath(new URL('../', import.meta.url));
  await withEvidenceRunLock(root, async execute => {
    const sourceSnapshot = requireBuiltSourceSnapshot(root);
    process.env.CORE_EVIDENCE_RUN_ID = randomUUID();
    process.env.CORE_SOURCE_COVERAGE = '1';
    rmSync(resolve(root, 'test-results'), { recursive: true, force: true });
    mkdirSync(resolve(root, 'test-results/lane-provenance'), { recursive: true });
    const identity = { ...currentIdentity(root), sourceSnapshot };
    writeFileSync(resolve(root, 'test-results/lane-provenance/run.json'), JSON.stringify(identity) + '\n');
    await runCoverageLayers(root, execute);
    const summary = writeSourceCoverageReport(root, identity);
    assertEditorCoverageTarget(summary.layers.editor.aggregate);
    console.log('Source coverage: test-results/odhin/browser/source-coverage/index.html');
  });
}
