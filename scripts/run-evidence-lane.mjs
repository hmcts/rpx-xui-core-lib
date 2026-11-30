import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { currentIdentity } from './evidence-identity.mjs';
import { makeLaneReceipt } from './evidence-lane-receipts.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { prepareNativeJUnit, recordNativeJUnit, nativeJUnitSupport } from './native-junit.mjs';

const [lane, command] = process.argv.slice(2);
const inventory = JSON.parse(readFileSync(new URL('../tests/contracts.json', import.meta.url), 'utf8'));
const allowed = { refDataUnit: 'test:ref-data', locationUnit: 'test:locations', windowUnit: 'test:window', cookieUnit: 'test:cookie', cookieBannerUnit: 'test:cookie-banner', featureToggleUnit: 'test:feature-toggle', roleUnit: 'test:roles', unit: 'test', nodeUnit: 'test:node:utils', nodeServerUnit: 'test:node:server', i18nUnit: 'test:i18n', editorUnit: 'test:editor', package: 'test:package', browser: 'test:browser', cacheBrowser: 'test:cache-upgrade' };
if (!process.env.CORE_EVIDENCE_RUN_ID || allowed[lane] !== command) throw new Error('Evidence lane must run under the supervised full suite');
const identity = currentIdentity(process.cwd());
const run = JSON.parse(readFileSync('test-results/lane-provenance/run.json', 'utf8'));
if (['sourceSha', 'runId', 'attempt', 'invocationId'].some(key => run[key] !== identity[key])) throw new Error('Evidence run identity mismatch');
if (sourceSnapshot(process.cwd()) !== run.sourceSnapshot) throw new Error('Source changed before evidence lane');
const producedLanes = lane === 'editorUnit' ? [lane, 'editorDrivers'] : [lane];
for (const produced of producedLanes) {
  rmSync(resolve('test-results/lane-provenance', `${produced}.json`), { force: true });
  rmSync(resolve(inventory[produced].report), { force: true });
}
const junit = inventory[lane].report.endsWith('.tap') ? prepareNativeJUnit(process.cwd(), lane) : null;
const supportPath = 'test-results/native-junit/build-watch-support.xml';
if (lane === 'nodeUnit') rmSync(resolve(supportPath), { force: true });
const result = spawnSync(process.execPath, ['.yarn/releases/yarn-4.19.0.cjs', command], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
if (sourceSnapshot(process.cwd()) !== run.sourceSnapshot) throw new Error('Source changed during evidence lane');
if (junit) recordNativeJUnit(process.cwd(), junit);
if (lane === 'nodeUnit') nativeJUnitSupport(process.cwd(), supportPath);
const receipts = producedLanes.map(produced => [produced, makeLaneReceipt(produced, { ...identity, sourceSnapshot: run.sourceSnapshot }, readFileSync(resolve(inventory[produced].report)), true)]);
for (const [produced, receipt] of receipts) {
  const destination = resolve('test-results/lane-provenance', `${produced}.json`);
  writeFileSync(`${destination}.tmp`, JSON.stringify(receipt) + '\n');
  renameSync(`${destination}.tmp`, destination);
}
