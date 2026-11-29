import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { browserOutcomes } from '../../../scripts/check-contracts.mjs';
import { preparePackedWorkspace } from '../../editor/packed-workspace.mjs';

const expectedCases = [
  'installed Case list retains keyboard selection, consumer sorting and paging outputs',
  'installed Case search sorts rows locally, follows the case route and handles empty results',
  'installed search client and pagination builder preserve host HTTP and loading contracts',
  'ordinary installed results defer the advanced and vendor chunks until the host opens its advanced route'
];

const payment = '@hmcts/ccpay-web-component';
const viewer = '@hmcts/media-viewer';
const core = '@hmcts/rpx-xui-core-lib';
const resultsEntry = `${core}/case/search-results`;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));

async function specifyHost(root, workspace) {
  const directory = join(workspace, 'loading-host');
  await mkdir(directory);
  await cp(join(root, 'tests/package/search-results'), directory, { recursive: true });
  const source = join(root, 'tests/fixtures/packed-loading');
  await cp(join(source, 'index.html'), join(directory, 'index.html'));
  const tsconfig = await readJson(join(source, 'tsconfig.json'));
  // The pinned MC app accepts the null-valued ViewChild reset and an async boolean input.
  tsconfig.compilerOptions.strictNullChecks = false;
  await writeFile(join(directory, 'tsconfig.json'), JSON.stringify(tsconfig));
  tsconfig.files = ['no-payment.ts'];
  await writeFile(join(directory, 'tsconfig.no-payment.json'), JSON.stringify(tsconfig));

  const angular = await readJson(join(source, 'angular.json'));
  const build = angular.projects['loading-host'].architect.build;
  Object.assign(build.options, {
    outputPath: 'search-results-dist',
    sourceMap: { scripts: true, styles: false, vendor: true, hidden: true },
    optimization: true,
    preserveSymlinks: true,
    polyfills: ['zone.js'],
    statsJson: true
  });
  build.configurations = {
    'no-payment': {
      browser: 'loading-host/no-payment.ts',
      tsConfig: 'loading-host/tsconfig.no-payment.json',
      outputPath: 'no-payment-dist'
    }
  };
  await writeFile(join(workspace, 'angular.json'), JSON.stringify(angular));
}

async function inspectChunks(workspace, evidence) {
  const output = join(workspace, 'search-results-dist');
  const statsFile = join(output, 'stats.json');
  const stats = await readJson(statsFile);
  const directory = join(output, 'browser');
  const outputs = {};
  for (const [path, record] of Object.entries(stats.outputs)) {
    if (!path.endsWith('.js')) continue;
    const name = basename(path);
    const inputs = Object.entries(record.inputs)
      .filter(([, input]) => input.bytesInOutput > 0)
      .map(([name]) => name);
    const map = await readJson(join(directory, `${name}.map`));
    outputs[name] = {
      imports: record.imports.filter(item => !item.external).map(item => ({ name: basename(item.path), kind: item.kind })),
      sources: [...new Set([...inputs, ...map.sources])]
    };
  }
  assert.ok(Object.keys(outputs).length > 1, 'The installed app must emit real lazy chunks');

  const contains = pattern => Object.entries(outputs).filter(([, record]) => record.sources.some(source => pattern.test(source))).map(([name]) => name);
  const editors = contains(/(?:case-editor-source|case-editor\.component|case-editor\.module|\/write-[^/]+|\/field-write\.|\/(?:ngx-editor|prosemirror-[^/]+)\/|hmcts-rpx-xui-core-lib-node(?:-|\.)|\/core-lib\/node\/)/);
  const advanced = contains(/case-advanced-read\.mjs|case-history-viewer-field\.component/);
  const hostVendors = contains(/\/(?:ccpay-web-component|media-viewer)\//);
  const results = contains(/case-search-results\.mjs|search-result\.component/);
  const forbiddenCold = [...new Set([...editors, ...advanced, ...hostVendors, ...contains(/case-(?:file-view-read|payment-read)\.mjs/)])];
  assert.ok(results.length && advanced.length && hostVendors.length, 'Graph must retain results, real advanced readers and real host peers');
  assert.deepEqual(editors, [], 'Search fixture compiled writer, full editor or Node code');
  const graph = { outputs, editors, advanced, hostVendors, results, forbiddenCold };
  await cp(statsFile, join(evidence, 'angular-stats.json'));
  await writeFile(join(evidence, 'chunks.json'), JSON.stringify(graph, null, 2) + '\n');
  return directory;
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return String(address.port);
}

export async function verifyInstalledSearchResults({ root, consumer, candidate, evidence, env = process.env }) {
  const output = join(evidence, 'search-results');
  await mkdir(output, { recursive: true });
  const workspace = await realpath(await preparePackedWorkspace(root, consumer));
  const cli = join(workspace, 'node_modules/@angular/cli/bin/ng.js');
  const run = async (name, args, cwd = workspace, environment = env) => {
    const result = spawnSync(process.execPath, args, { cwd, env: environment, encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 20 * 1024 * 1024 });
    const log = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    await writeFile(join(output, `${name}.log`), log);
    if (result.error) throw result.error;
    return { status: result.status, log };
  };

  try {
    const resolveFromConsumer = createRequire(join(workspace, 'package.json'));
    const entry = resolveFromConsumer.resolve(resultsEntry);
    assert.equal(await realpath(entry), entry, 'Results must resolve to the physically installed archive');
    const installed = join(workspace, 'node_modules', core);
    assert.equal(dirname(entry), join(installed, 'fesm2022'));
    const packed = execFileSync('/usr/bin/tar', ['-xOzf', candidate, `package/fesm2022/${basename(entry)}`]);
    assert.deepEqual(await readFile(entry), packed, 'Installed results entry differs from the verified archive');

    await specifyHost(root, workspace);
    const build = await run('angular-build', [cli, 'build', 'loading-host']);
    assert.equal(build.status, 0, build.log);
    const browserHost = await inspectChunks(workspace, output);

    const report = join(output, 'browser.json');
    const browserEnv = {
      ...env,
      CORE_LOADING_HOST: browserHost,
      CORE_LOADING_ID: randomUUID(),
      CORE_LOADING_PORT: await availablePort(),
      CORE_LOADING_REPORT: report,
      CORE_LOADING_OUTPUT: join(output, 'browser-artifacts'),
      CORE_SEARCH_RESULTS_GRAPH: join(output, 'chunks.json')
    };
    const browser = await run('browser', [
      join(root, 'node_modules/@playwright/test/cli.js'), 'test',
      '-c', join(root, 'tests/package/search-results/playwright.config.mjs')
    ], root, browserEnv);
    assert.equal(browser.status, 0, browser.log);
    const outcomes = browserOutcomes(await readJson(report));
    assert.deepEqual(outcomes.map(({ id, passed }) => [id, passed]).sort(),
      expectedCases.map(title => [JSON.stringify(['chromium', title]), true]).sort());

    const vendor = join(workspace, 'node_modules', payment);
    const removed = join(workspace, 'omitted-payment-peer');
    const resolveFromEntry = createRequire(entry);
    assert.ok(resolveFromEntry.resolve(`${viewer}/package.json`));
    assert.ok(resolveFromEntry.resolve(`${payment}/package.json`));
    await rename(vendor, removed);
    try {
      const peerLookup = spawnSync(process.execPath, ['-e', `
        const lookup = require('node:module').createRequire(process.argv[1]);
        try { lookup.resolve(process.argv[2]); }
        catch (error) {
          if (error.code === 'MODULE_NOT_FOUND') process.exit(8);
          throw error;
        }
      `, entry, `${payment}/package.json`], { cwd: workspace, env, encoding: 'utf8' });
      assert.equal(peerLookup.status, 8, 'The missing-peer build must run without a resolvable Payment package');
      const omitted = await run('missing-payment-build', [cli, 'build', 'loading-host', '--configuration', 'no-payment']);
      assert.equal(omitted.status, 1, 'Without the payment peer, the deferred graph must fail to bundle');
      assert.match(omitted.log, /Could not resolve "@hmcts\/ccpay-web-component"/);
      assert.match(omitted.log, /hmcts-rpx-xui-core-lib-case-payment-read\.mjs/);
    } finally {
      await rename(removed, vendor);
    }

    const receipt = {
      candidateSha256: digest(await readFile(candidate)),
      installedEntrySha256: digest(packed),
      browserInvocation: browserEnv.CORE_LOADING_ID,
      browserCases: expectedCases,
      coverage: {
        transport: 'Search client and host pagination caller',
        advanced: 'History rendering and deferred assets in the host vendor route'
      },
      recordedJsFiles: (await readdir(browserHost)).filter(file => file.endsWith('.js')).length,
      omittedPeer: { name: payment, buildStatus: 1, source: 'installed Core payment-read FESM' }
    };
    await writeFile(join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
    return receipt;
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}
