import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentIdentity } from './evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from './evidence-source-snapshot.mjs';
import { withEvidenceRunLock } from './evidence-run-lock.mjs';
import { prepareNativeJUnit, recordNativeJUnit, verifyNativeJUnitReceipt, nativeJUnitSupport } from './native-junit.mjs';

export const unitLayers = [
  ['refDataUnit', 'test:ref-data'], ['locationUnit', 'test:locations'], ['windowUnit', 'test:window'],
  ['cookieUnit', 'test:cookie'], ['cookieBannerUnit', 'test:cookie-banner'],
  ['featureToggleUnit', 'test:feature-toggle'], ['roleUnit', 'test:roles'], ['unit', 'test'],
  ['nodeUnit', 'test:node:utils'], ['nodeServerUnit', 'test:node:server'],
  ['i18nUnit', 'i18n'], ['editorUnit', 'editor']
];

/** @param {(command: string, args: string[], options: import('node:child_process').SpawnSyncOptions) => ({ status?: number | null, signal?: string, error?: Error } | Promise<{ status?: number | null, signal?: string, error?: Error }>)} [execute] */
export async function runUnitLayers(root, execute = spawnSync) {
  const receipts = [], support = [];
  for (const [lane, command] of unitLayers) {
    const internallyRecorded = ['nodeServerUnit', 'i18nUnit', 'editorUnit'].includes(lane);
    const preparation = internallyRecorded ? null : prepareNativeJUnit(root, lane);
    const supportPath = 'test-results/native-junit/build-watch-support.xml';
    if (lane === 'nodeUnit') rmSync(resolve(root, supportPath), { force: true });
    const args = lane === 'i18nUnit' || lane === 'editorUnit'
      ? ['scripts/run-vitest-contracts.mjs', command] : ['scripts/core-yarn.mjs', command];
    const result = await execute(process.execPath, args, { cwd: root, env: process.env, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Native unit lane ${lane} exited ${result.status ?? result.signal}`);
    if (preparation) recordNativeJUnit(root, preparation);
    receipts.push(verifyNativeJUnitReceipt(root, lane));
    if (lane === 'nodeUnit') support.push(nativeJUnitSupport(root, supportPath));
  }
  return { receipts, support };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error('Native unit suite takes no arguments');
  const root = fileURLToPath(new URL('../', import.meta.url));
  await withEvidenceRunLock(root, async execute => {
    let sourceSnapshot;
    try { sourceSnapshot = requireBuiltSourceSnapshot(root); }
    catch (error) { throw new Error('Native unit suite requires a current normal Core build. Run yarn build, then yarn test:unit.', { cause: error }); }
    const previousRun = process.env.CORE_EVIDENCE_RUN_ID;
    process.env.CORE_EVIDENCE_RUN_ID = randomUUID();
    try {
      rmSync(resolve(root, 'test-results/native-junit'), { recursive: true, force: true });
      mkdirSync(resolve(root, 'test-results/native-junit'), { recursive: true });
      const { receipts, support } = await runUnitLayers(root, execute);
      const manifest = { schemaVersion: 1, completed: true, scope: 'Native product tests only; excludes browser drivers, packaging and full-suite acceptance',
        ...currentIdentity(root), sourceSnapshot, lanes: receipts, support };
      writeFileSync(resolve(root, 'test-results/native-junit/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
      console.log(`Native unit suite: ${receipts.length} lanes; test-results/native-junit/manifest.json`);
    } finally {
      if (previousRun === undefined) delete process.env.CORE_EVIDENCE_RUN_ID;
      else process.env.CORE_EVIDENCE_RUN_ID = previousRun;
    }
  });
}
