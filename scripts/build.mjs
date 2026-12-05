import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdir, symlink, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, watch } from 'node:fs';
import { join } from 'node:path';

const buildReceipt = 'dist/core-build-source.json';
await rm(buildReceipt, { force: true });

const { ngPackagr } = await import('ng-packagr');
const packager = ngPackagr()
  .forProject('projects/core-lib/ng-package.json')
  .withTsConfig('projects/core-lib/tsconfig.lib.json');

async function ensureDirectoryLink(target, link) {
  try {
    await symlink(target, link, 'dir');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    try {
      if (await realpath(link) === await realpath(target)) return;
    } catch (resolutionError) {
      if (resolutionError.code !== 'ENOENT') throw resolutionError;
    }
    if (!(await lstat(link)).isSymbolicLink()) throw error;
    await rm(link, { force: true });
    await symlink(target, link, 'dir');
  }
}

async function stage() {
  const nodeBuild = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'projects/core-lib/node/tsconfig.json'], { stdio: 'inherit' });
  if (nodeBuild.status !== 0) throw new Error('Node library compilation failed');
  const nodeModulesLink = 'dist/core-lib/node/node_modules';
  await ensureDirectoryLink('../../../projects/core-lib/node/node_modules', nodeModulesLink);
  await writeFile('dist/core-lib/node/package.json', '{"type":"commonjs"}\n');
  await copyFile('LICENCE', 'dist/core-lib/LICENCE');
  await mkdir('node_modules/@hmcts', { recursive: true });
  const link = 'node_modules/@hmcts/rpx-xui-core-lib';
  await ensureDirectoryLink('../../dist/core-lib', link);
  console.log('Validation diagnostic build ready');
}

if (process.argv.includes('--watch')) {
  let ready = false;
  let running = false;
  let pending = false;
  let stopping = false;
  async function requestStage() {
    pending = true;
    if (!ready || running || stopping) return;
    running = true;
    pending = false;
    try {
      await stage();
      if (!stopping) process.exitCode = 0;
    } catch (error) {
      if (!existsSync('projects/core-lib/node')) fail(error);
      else {
        console.error(error);
        process.exitCode = 1;
      }
    } finally {
      running = false;
      if (pending && !stopping) void requestStage();
    }
  }
  const nodeWatchers = new Map();
  let rootWatchdog;
  let subscription;
  let parentWatcher;
  function fail(error) {
    console.error(error);
    stopping = true;
    closeWatchers();
    subscription?.unsubscribe();
    process.exit(1);
  }
  function watchDirectory(directory) {
    if (nodeWatchers.has(directory)) return;
    const watcher = watch(directory, (event, filename) => {
      if (event === 'rename') {
        try { refreshWatchers(); } catch (error) { fail(error); return; }
      }
      if (!filename || (event === 'rename' && filename !== 'node_modules') || /\.(?:ts|json)$/.test(filename)) void requestStage();
    });
    watcher.on('error', fail);
    nodeWatchers.set(directory, watcher);
  }
  function closeWatchers() {
    parentWatcher?.close();
    clearInterval(rootWatchdog);
    for (const watcher of nodeWatchers.values()) watcher.close();
    nodeWatchers.clear();
  }
  function refreshWatchers() {
    const seen = new Set();
    function visit(directory) {
      try {
        watchDirectory(directory);
        const entries = readdirSync(directory, { withFileTypes: true });
        seen.add(directory);
        for (const entry of entries) {
          if (entry.isDirectory() && entry.name !== 'node_modules') visit(join(directory, entry.name));
        }
      } catch (error) {
        if (error.code !== 'ENOENT' || directory === 'projects/core-lib/node') throw error;
      }
    }
    visit('projects/core-lib/node');
    for (const [directory, watcher] of nodeWatchers) {
      if (!seen.has(directory)) { watcher.close(); nodeWatchers.delete(directory); }
    }
  }
  parentWatcher = watch('projects/core-lib', () => {
    try { refreshWatchers(); } catch (error) { fail(error); }
  });
  parentWatcher.on('error', fail);
  refreshWatchers();
  rootWatchdog = setInterval(() => {
    if (!existsSync('projects/core-lib/node')) fail(new Error('Node library source root was removed'));
  }, 1000);
  rootWatchdog.unref();
  subscription = packager.watch().subscribe({
    next: () => { ready = true; void requestStage(); },
    error: fail,
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => { stopping = true; closeWatchers(); subscription.unsubscribe(); process.exit(); });
  }
} else {
  // The isolated historical cache build has no Git checkout and is never packaged.
  const snapshot = existsSync('.git') ? (await import('./evidence-source-snapshot.mjs')).sourceSnapshot : undefined;
  const source = snapshot?.(process.cwd());
  await packager.build();
  await stage();
  if (snapshot) {
    if (snapshot(process.cwd()) !== source) throw new Error('Core source changed during build. Run yarn build again.');
    const temporaryReceipt = buildReceipt + '.tmp';
    await writeFile(temporaryReceipt, JSON.stringify({ mode: 'normal', sourceSnapshot: source }) + '\n');
    await rename(temporaryReceipt, buildReceipt);
  }
}
