import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { sourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';
import { preparePackedWorkspace } from '../editor/packed-workspace.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, 'test-results/form-controls-packed');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const initialSnapshot = sourceSnapshot(root);
const [consumer, expectedSha256, port] = process.argv.slice(2);
assert.ok(consumer && expectedSha256 && /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535, 'Run the packed controls browser check through test:package');
const sha256 = createHash('sha256').update(await readFile(join(consumer, 'candidate.tgz'))).digest('hex');
assert.equal(sha256, expectedSha256, 'Packed controls must use the verified package artifact');
const workspace = await preparePackedWorkspace(root, consumer);
function run(command, args, cwd = workspace) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status ?? result.signal}`);
}
try {
  await cp(join(root, 'apps/test-host'), join(workspace, 'apps/test-host'), { recursive: true });
  const resultsData = 'tests/package/search-results/results-data.ts';
  await cp(join(root, resultsData), join(workspace, resultsData));
  const installed = join(workspace, 'node_modules/@hmcts/rpx-xui-core-lib');
  const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  if (manifest.name !== '@hmcts/rpx-xui-core-lib') throw new Error('Unexpected packed library identity');
  const config = {
    testDir: join(root, 'tests/browser'),
    testMatch: ['**/gov-controls/*.spec.mjs', '**/invitation/*.spec.mjs', '**/commonlib-primitives/*.spec.mjs', '**/style-contract/*.spec.mjs'],
    outputDir: join(output, 'artifacts'),
    fullyParallel: true, workers: 4, retries: 0,
    reporter: [['list'], ['json', { outputFile: join(output, 'browser.json') }]],
    projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
    use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
    webServer: {
      command: `'${process.execPath.replaceAll("'", String.raw`'\''`)}' node_modules/@angular/cli/bin/ng.js serve test-host --host 127.0.0.1 --port ${port}`,
      cwd: workspace, url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: 120_000
    }
  };
  await writeFile(join(workspace, 'packed-controls.config.mjs'), `export default ${JSON.stringify(config)};\n`);
  run(process.execPath, [join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', join(workspace, 'packed-controls.config.mjs')]);
  const report = JSON.parse(await readFile(join(output, 'browser.json'), 'utf8'));
  const inventory = JSON.parse(await readFile(join(root, 'tests/contracts.json'), 'utf8'));
  const expected = inventory.browser.required.filter(row => ['gov-controls', 'invitation', 'commonlib-primitives', 'style-contract'].includes(row.feature)).map(row => row.title).sort((a, b) => a.localeCompare(b));
  function titles(suite) { return [...(suite.specs ?? []).map(spec => spec.title), ...(suite.suites ?? []).flatMap(titles)]; }
  assert.deepEqual(titles(report).sort((a, b) => a.localeCompare(b)), expected, 'Packed browser cases differ from required feature inventory');
  assert.equal(report.stats.expected, expected.length);
  for (const status of ['unexpected', 'skipped', 'flaky']) assert.equal(report.stats[status], 0);
  assert.equal(sourceSnapshot(root), initialSnapshot, 'Source changed during packed controls checks');
  const foundation = await readFile(join(workspace, 'apps/test-host/foundation.scss'));
  const govuk = JSON.parse(await readFile(join(workspace, 'node_modules/govuk-frontend/package.json'), 'utf8'));
  const angular = JSON.parse(await readFile(join(workspace, 'angular.json'), 'utf8'));
  assert.equal(angular.projects['test-host'].architect.build.options.styles.filter(path => path === 'apps/test-host/foundation.scss').length, 1);
  await writeFile(join(output, 'artifact.json'), JSON.stringify({ sha256, version: manifest.version, sourceSnapshot: initialSnapshot,
    foundationSourceSha256: createHash('sha256').update(foundation).digest('hex'), govukVersion: govuk.version }) + '\n');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
