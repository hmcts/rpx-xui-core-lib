import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { concatMap, identity, of, Subject } from 'rxjs';
import { basename, join, resolve } from 'node:path';

const root = process.cwd();
const wait = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
const includes = async (path, text) => {
  try { return (await readFile(path, 'utf8')).includes(text); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
};

async function until(predicate, message, signal, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  do {
    signal.throwIfAborted();
    if (await predicate()) return;
    await wait(250);
  } while (Date.now() < deadline);
  throw new Error(`Timed out waiting for ${message}`);
}

test('watch rebuilds Node changes, recovers and stops', { timeout: 240_000 }, async t => {
  const fixture = await mkdtemp(join(tmpdir(), 'core-watch-test-'));
  let child;
  let log = '';
  let childError;
  let stage = 'stage the real library inputs';
  let passed = false;
  let reported = false;
  let latestOutputPresence;
  function reportFailure() {
    if (passed || reported) return;
    reported = true;
    process.stderr.write(`Build watch failed during ${stage}\n${log.slice(-8192)}\n`);
  }
  function abort() {
    reportFailure();
    child?.kill('SIGKILL');
  }
  t.signal.addEventListener('abort', abort, { once: true });
  t.after(reportFailure);
  try {
    await mkdir(join(fixture, 'scripts'), { recursive: true });
    await cp(join(root, 'scripts/build.mjs'), join(fixture, 'scripts/build.mjs'));
    for (const file of ['tsconfig.json', 'package.json', 'LICENCE']) await cp(join(root, file), join(fixture, file));
    // Keep the real package metadata, two small Angular entries and the complete Node program.
    for (const name of ['public-api.ts', 'ng-package.json', 'package.json', 'tsconfig.lib.json', 'browser/window', 'browser/user-agent', 'node']) {
      const path = join('projects/core-lib', name);
      await cp(join(root, path), join(fixture, path), {
        recursive: true,
        filter: source => basename(source) !== 'node_modules',
      });
    }
    await mkdir(join(fixture, 'node_modules/@hmcts'), { recursive: true });
    for (const name of await readdir(join(root, 'node_modules'))) {
      if (name !== '@hmcts') await symlink(resolve(root, 'node_modules', name), join(fixture, 'node_modules', name));
    }
    for (const name of await readdir(join(root, 'node_modules/@hmcts'))) {
      if (name !== 'rpx-xui-core-lib') await symlink(resolve(root, 'node_modules/@hmcts', name), join(fixture, 'node_modules/@hmcts', name));
    }
    await symlink(root, join(fixture, 'node_modules/@hmcts/rpx-xui-core-lib'), 'dir');
    await symlink(resolve(root, 'projects/core-lib/node/node_modules'), join(fixture, 'projects/core-lib/node/node_modules'));
    const buildReceipt = join(fixture, 'dist/core-build-source.json');
    await mkdir(join(fixture, 'dist'));
    await writeFile(buildReceipt, JSON.stringify({ mode: 'normal', sourceSnapshot: 'a'.repeat(64) }));
    child = spawn(process.execPath, ['scripts/build.mjs', '--watch'], { cwd: fixture, stdio: ['ignore', 'pipe', 'pipe'] });
    child.on('error', (error) => { childError = error; });
    child.stdout.on('data', (chunk) => { log += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    const countReady = () => (log.match(/Validation diagnostic build ready/g) ?? []).length;
    const untilAlive = (predicate, message, timeoutMs = 60_000) => {
      stage = message;
      return until(async () => {
        if (childError) throw childError;
        if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Watcher exited before ${message} (code ${child.exitCode}, signal ${child.signalCode})`);
        return predicate();
      }, message, t.signal, timeoutMs);
    };
    async function settled() {
      stage = 'wait for Node directory changes to settle';
      let previous;
      do { previous = countReady(); await wait(1000); } while (countReady() !== previous);
    }
    const nodeFile = join(fixture, 'projects/core-lib/node/http.ts');
    const windowSource = join(fixture, 'projects/core-lib/browser/window/public-api.ts');
    const agentSource = join(fixture, 'projects/core-lib/browser/user-agent/public-api.ts');
    const output = join(fixture, 'dist/core-lib/node/http.js');
    const nodeTypes = join(fixture, 'dist/core-lib/node/http.d.ts');
    const windowJs = join(fixture, 'dist/core-lib/fesm2022/hmcts-rpx-xui-core-lib-browser-window.mjs');
    const secondaryTypes = async (name) => {
      const directory = join(fixture, 'dist/core-lib/browser', name);
      const manifest = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
      return resolve(directory, manifest.typings);
    };
    const agentJs = join(fixture, 'dist/core-lib/fesm2022/hmcts-rpx-xui-core-lib-browser-user-agent.mjs');
    const original = await readFile(nodeFile, 'utf8');
    const windowOriginal = await readFile(windowSource, 'utf8');
    const agentOriginal = await readFile(agentSource, 'utf8');
    const builds = () => (log.match(/Compilation complete\. Watching for file changes/g) ?? []).length;
    await untilAlive(() => countReady() >= 1, 'initial build', 120_000);
    const windowTypes = await secondaryTypes('window');
    const agentTypes = await secondaryTypes('user-agent');
    await assert.rejects(readFile(buildReceipt), { code: 'ENOENT' });
    const beforeNodeEdit = countReady();
    await writeFile(nodeFile, `${original}\nexport const WATCH_TEST = true;\n`);
    await untilAlive(async () => countReady() > beforeNodeEdit && await includes(output, 'WATCH_TEST'), 'Node rebuild');
    const util = join(fixture, 'projects/core-lib/node/util');
    await rename(util, `${util}-renamed`);
    await untilAlive(() => log.includes('Node library compilation failed'), 'directory rename compilation failure');
    const beforeRestore = countReady();
    await rename(`${util}-renamed`, util);
    await untilAlive(() => countReady() > beforeRestore, 'directory restore rebuild');
    await settled();
    const added = join(fixture, 'projects/core-lib/node/test-directory');
    const beforeAdd = countReady();
    await mkdir(added);
    await untilAlive(() => countReady() > beforeAdd, 'directory creation rebuild');
    await settled();
    const beforeRemove = countReady();
    await rm(added, { recursive: true });
    await untilAlive(() => countReady() > beforeRemove, 'directory removal rebuild');
    const beforeEdits = builds();
    for (let i = 0; i < 3; i++) {
      await writeFile(nodeFile, `${original}\nexport const WATCH_FINAL_${i} = true;\n`);
      await writeFile(windowSource, `${windowOriginal}\nexport const WATCH_WINDOW = 'window-${i}';\n`);
      await writeFile(agentSource, `${agentOriginal}\nexport const WATCH_AGENT = 'agent-${i}';\n`);
    }
    await untilAlive(async () => {
      latestOutputPresence = {
        build: builds() > beforeEdits,
        nodeJs: await includes(output, 'WATCH_FINAL_2'),
        nodeTypes: await includes(nodeTypes, 'WATCH_FINAL_2'),
        windowJs: await includes(windowJs, 'window-2'),
        windowTypes: await includes(windowTypes, 'window-2'),
        agentJs: await includes(agentJs, 'agent-2'),
        agentTypes: await includes(agentTypes, 'agent-2'),
      };
      return Object.values(latestOutputPresence).every(Boolean);
    }, 'latest Node and Angular JavaScript and declarations');

    await writeFile(windowSource, windowOriginal + '\nexport const WATCH_WINDOW: number = "invalid";\n');
    await untilAlive(() => log.includes('TS2322') && log.includes('Compilation failed. Watching for file changes'), 'Angular compiler error');
    const beforeCorrection = builds();
    await writeFile(windowSource, windowOriginal + '\nexport const WATCH_WINDOW = "window-recovered";\n');
    await untilAlive(async () => builds() > beforeCorrection &&
      await includes(windowJs, 'window-recovered') && await includes(windowTypes, 'window-recovered') &&
      await includes(agentJs, 'agent-2') && await includes(agentTypes, 'agent-2'), 'corrected Angular outputs');

    stage = 'first watcher shutdown';
    child.kill('SIGTERM');
    const [code, signal] = await new Promise((resolvePromise) => child.once('exit', (...args) => resolvePromise(args)));
    assert.equal(signal, null);
    assert.equal(code, 0);
    child = undefined;
    const previousReady = countReady();
    child = spawn(process.execPath, ['scripts/build.mjs', '--watch'], { cwd: fixture, stdio: ['ignore', 'pipe', 'pipe'] });
    child.on('error', (error) => { childError = error; });
    child.stdout.on('data', (chunk) => { log += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    await untilAlive(() => countReady() > previousReady, 'second watcher startup', 120_000);
    await assert.rejects(readFile(buildReceipt), { code: 'ENOENT' });
    stage = 'fatal Node source-root removal';
    const stopped = new Promise((resolvePromise) => child.once('exit', (...args) => resolvePromise(args)));
    await rename(join(fixture, 'projects/core-lib/node'), join(fixture, 'projects/core-lib/node-removed'));
    let timeout;
    const fatalExit = await Promise.race([stopped, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Watcher did not stop after source root removal')), 10_000); })]).finally(() => clearTimeout(timeout));
    assert.equal(fatalExit[0], 1);
    child = undefined;
    passed = true;
  } catch (error) {
    if (latestOutputPresence) process.stderr.write(`Latest watch outputs: ${JSON.stringify(latestOutputPresence)}\n`);
    reportFailure();
    throw error;
  } finally {
    t.signal.removeEventListener('abort', abort);
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await new Promise((resolvePromise) => child.once('exit', resolvePromise));
    }
    await rm(fixture, { recursive: true, force: true });
  }
});

test('watch batches every changed path once while the previous Angular compilation is active', { timeout: 10_000 }, async t => {
  // Exercise the installed transform with controlled file notifications and compiler completions.
  const require = createRequire(import.meta.url);
  const vendor = join(root, 'node_modules/ng-packagr/src/lib');
  const { packageTransformFactory } = require(join(vendor, 'ng-package/package.transform.js'));
  const { BuildGraph } = require(join(vendor, 'graph/build-graph.js'));
  const { STATE_DONE, STATE_PENDING } = require(join(vendor, 'graph/node.js'));
  const { isEntryPoint } = require(join(vendor, 'ng-package/nodes.js'));
  const watcher = require(join(vendor, 'file-system/file-watcher.js'));
  const discovery = require(join(vendor, 'ng-package/discover-packages.js'));
  const changes = new Subject();
  const batches = [];
  const compilations = [];
  let completions = 0;
  t.mock.method(discovery, 'discoverPackages', async () => ({
    src: 'watch-test', dest: 'watch-test-dist', primary: { moduleId: 'watch-test' }, secondaries: []
  }));
  t.mock.method(watcher, 'createFileWatch', () => ({ onFileChange: changes, watcher: {} }));
  t.mock.method(watcher, 'invalidateEntryPointsAndCacheOnFileChange', (graph, paths) => {
    batches.push(paths);
    graph.find(isEntryPoint).state = STATE_PENDING;
    return true;
  });
  const compile = graphs => graphs.pipe(concatMap(async graph => {
    await new Promise(resolveBuild => compilations.push(resolveBuild));
    graph.find(isEntryPoint).state = STATE_DONE;
    return graph;
  }));
  const transform = packageTransformFactory('watch-test/ng-package.json', { watch: true }, identity, identity, compile);
  const subscription = of(new BuildGraph()).pipe(transform).subscribe(() => { completions++; });
  t.after(() => subscription.unsubscribe());
  await until(() => compilations.length === 1, 'initial controlled compilation', t.signal);
  for (const filePath of ['window.ts', 'user-agent.ts', 'window.ts']) {
    changes.next({ filePath });
    // Each notification falls outside ng-packagr's 100 ms debounce window.
    await wait(150);
  }
  assert.deepEqual(batches, [], 'an active compiler keeps its current graph');
  compilations[0]();
  await until(() => compilations.length === 2, 'one compilation of all pending paths', t.signal);
  assert.deepEqual(batches, [['window.ts', 'user-agent.ts']]);
  compilations[1]();
  await until(() => completions === 2, 'both controlled compilations to finish', t.signal);
  // ng-packagr 22 can schedule one additional empty compilation after the
  // actual changed-path batch. No path may be invalidated twice.
  assert.ok(compilations.length >= 2 && compilations.length <= 3);
  assert.deepEqual(batches.filter(paths => paths.length), [['window.ts', 'user-agent.ts']]);
  assert.ok(batches.slice(1).every(paths => paths.length === 0));
  for (const complete of compilations.slice(2)) complete();
});
