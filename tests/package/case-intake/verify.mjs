import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { basename, join } from 'node:path';
import { browserOutcomes } from '../../../scripts/check-contracts.mjs';
import { currentIdentity } from '../../../scripts/evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from '../../../scripts/evidence-source-snapshot.mjs';
import { preparePackedWorkspace } from '../../editor/packed-workspace.mjs';
import { assertPackedBytes } from '../../packed-loading/graph.mjs';

const core = '@hmcts/rpx-xui-core-lib';
const entries = ['definitions', 'create-case-filters'];
const browserCases = [
  'installed Create Case intake shows eligible events in order and resets dependent selections',
  'installed Create Case intake chooses the single eligible path and announces it before Start output',
  'installed Definitions reports a failed lookup through the host HTTP and spinner',
  'installed Definitions uses the legacy default status when an error body omits status'
];

/** @param {ReadonlyArray<{ id: string, file: string, passed: boolean }>} outcomes */
export function assertInstalledIntakeOutcomes(outcomes) {
  const byId = (left, right) => left.id.localeCompare(right.id);
  const expected = browserCases.map(title => ({
    id: JSON.stringify(['chromium', title]),
    file: 'tests/package/case-intake/browser.spec.mjs',
    passed: true
  }));
  assert.deepEqual([...outcomes].sort(byId), expected.sort(byId));
}
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const hash = async file => createHash('sha256').update(await readFile(file)).digest('hex');

async function setUpHost(root, workspace) {
  const directory = join(workspace, 'loading-host');
  const loadingFixture = join(root, 'tests/fixtures/packed-loading');
  await mkdir(directory);
  await cp(join(root, 'tests/package/case-intake/main.ts'), join(directory, 'main.ts'));
  await cp(join(loadingFixture, 'index.html'), join(directory, 'index.html'));
  await cp(join(loadingFixture, 'tsconfig.json'), join(directory, 'tsconfig.json'));

  const angular = await readJson(join(loadingFixture, 'angular.json'));
  Object.assign(angular.projects['loading-host'].architect.build.options, {
    sourceMap: { scripts: true, styles: false, vendor: true, hidden: true },
    optimization: true, preserveSymlinks: true, polyfills: ['zone.js'], statsJson: true
  });
  await writeFile(join(workspace, 'angular.json'), JSON.stringify(angular));
}

async function inspectOutput(workspace, evidence) {
  const output = join(workspace, 'loading-dist');
  const statsFile = join(output, 'browser-stats.json');
  const directory = join(output, 'browser');
  const stats = await readJson(statsFile);
  assert.ok(stats.outputs, 'Intake must emit production Angular build stats');
  const inputs = new Set();
  const sources = new Set();
  for (const [file, record] of Object.entries(stats.outputs)) {
    if (!file.endsWith('.js')) continue;
    for (const [name, input] of Object.entries(record.inputs)) {
      if (input.bytesInOutput > 0) inputs.add(name);
    }
    const map = await readJson(join(directory, `${basename(file)}.map`));
    for (const name of map.sources) sources.add(name);
  }
  const byPath = (left, right) => {
    if (left === right) return 0;
    return left < right ? -1 : 1;
  };
  const graph = { inputs: [...inputs].sort(byPath), sourceMaps: [...sources].sort(byPath) };
  await cp(statsFile, join(evidence, 'angular-stats.json'));
  await writeFile(join(evidence, 'graph.json'), JSON.stringify(graph, null, 2) + '\n');

  for (const entry of entries) {
    const installedModule = `node_modules/${core}/fesm2022/hmcts-rpx-xui-core-lib-case-${entry}.mjs`;
    assert.ok([...inputs].some(name => name.endsWith(installedModule)), `Production output must contain ${installedModule}`);
  }
  const forbidden = /(?:case-editor-source|case-editor\.(?:component|module)|\/write-[^/]+\.component|\/field-write\.component|\/palette\.service|(?:^|\/)ngx-editor\/|(?:^|\/)prosemirror-[^/]+\/|@hmcts\/(?:media-viewer|ccpay-web-component|ccd-case-ui-toolkit|rpx-xui-node-lib)\/|hmcts-rpx-xui-core-lib-node(?:-|\.)|\/core-lib\/node\/|node_modules\/(?:express|helmet)\/)/;
  assert.deepEqual([...new Set([...inputs, ...sources])].filter(name => forbidden.test(name)), [],
    'Intake output must exclude the full editor, field writers, and unrelated vendor and Node code');
  return directory;
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, () => resolve(undefined));
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object', 'Expected a loopback port');
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve(undefined)));
  return String(address.port);
}

export async function verifyInstalledCaseIntake({ root, consumer, candidate, evidence, env = process.env }) {
  const identity = currentIdentity(root);
  const sourceSnapshot = requireBuiltSourceSnapshot(root);
  const candidateSha256 = await hash(candidate);
  const consumerLock = join(consumer, 'yarn.lock');
  const consumerLockSha256 = await hash(consumerLock);
  const installLog = join(evidence, 'install-immutable.log');
  assert.equal(await hash(join(evidence, 'yarn.lock')), consumerLockSha256, 'Intake must reuse the immutable package consumer');
  assert.equal(await hash(join(consumer, 'candidate.tgz')), candidateSha256, 'Consumer must use the same Core candidate');

  const output = join(evidence, 'case-intake');
  await mkdir(output, { recursive: true });
  const workspace = await realpath(await preparePackedWorkspace(root, consumer));
  const run = async (name, args, cwd = workspace, environment = env) => {
    const result = spawnSync(process.execPath, args, {
      cwd, env: environment, encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 20 * 1024 * 1024
    });
    const log = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`;
    await writeFile(join(output, `${name}.log`), log);
    assert.equal(result.status, 0, `${name} failed:\n${log}`);
  };

  try {
    const installed = join(workspace, 'node_modules', core);
    assert.equal(await realpath(installed), installed, 'Expected a physical installation of Core');
    const resolveFromConsumer = createRequire(join(workspace, 'package.json'));
    const entrySha256 = {};
    for (const entry of entries) {
      const name = `hmcts-rpx-xui-core-lib-case-${entry}.mjs`;
      const path = resolveFromConsumer.resolve(`${core}/case/${entry}`);
      assert.equal(path, join(installed, 'fesm2022', name));
      assert.equal(await realpath(path), path, 'The public entry must be physically installed');
      const packed = execFileSync('/usr/bin/tar', ['-xOzf', candidate, `package/fesm2022/${name}`]);
      assertPackedBytes(await readFile(path), packed);
      entrySha256[entry] = await hash(path);
    }

    await setUpHost(root, workspace);
    await run('angular-build', [join(workspace, 'node_modules/@angular/cli/bin/ng.js'), 'build', 'loading-host']);
    const browserHost = await inspectOutput(workspace, output);
    const browserInvocation = randomUUID();
    const browserReport = join(output, 'browser.json');
    await run('browser', [
      join(root, 'node_modules/@playwright/test/cli.js'), 'test',
      '-c', join(root, 'tests/package/case-intake/playwright.config.mjs')
    ], root, {
      ...env, CORE_LOADING_ID: browserInvocation, CORE_LOADING_HOST: browserHost,
      CORE_LOADING_PORT: await availablePort(), CORE_LOADING_REPORT: browserReport,
      CORE_LOADING_OUTPUT: join(output, 'browser-artifacts')
    });
    const report = await readJson(browserReport);
    assert.equal(report.config?.metadata?.caseIntakeInvocation, browserInvocation, 'Browser report must match the intake host');
    assertInstalledIntakeOutcomes(browserOutcomes(report, 'packageCaseIntake'));

    assert.equal(requireBuiltSourceSnapshot(root), sourceSnapshot, 'Core source changed during intake verification');
    assert.equal(await hash(candidate), candidateSha256, 'Candidate changed during intake verification');
    assert.equal(await hash(consumerLock), consumerLockSha256, 'Consumer lock changed during intake verification');
    const receipt = {
      ...identity, sourceSnapshot, candidateSha256, consumerLockSha256, entrySha256,
      immutableInstallLogSha256: await hash(installLog), browserInvocation, browserCases,
      browserReportSha256: await hash(browserReport)
    };
    await writeFile(join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
    return receipt;
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}
