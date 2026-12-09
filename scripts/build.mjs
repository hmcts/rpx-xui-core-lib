import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdir, symlink, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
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
  const nodeSourceRoot = 'projects/core-lib/node';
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
      if (!existsSync(nodeSourceRoot)) fail(error);
      else {
        console.error(error);
        process.exitCode = 1;
      }
    } finally {
      running = false;
      if (pending && !stopping) void requestStage();
    }
  }
  function nodeSourceSnapshot() {
    if (!existsSync(nodeSourceRoot)) throw new Error('Node library source root was removed');
    const inputs = [];
    function visit(directory) {
      let entries;
      try {
        entries = readdirSync(directory, { withFileTypes: true });
      } catch (error) {
        if (directory !== nodeSourceRoot && error.code === 'ENOENT') return;
        throw error;
      }
      inputs.push(directory);
      for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory() && entry.name !== 'node_modules') visit(path);
        if (!entry.isDirectory() && /\.(?:ts|json)$/.test(entry.name)) {
          const file = statSync(path, { bigint: true, throwIfNoEntry: false });
          if (file) inputs.push(JSON.stringify([path, String(file.mtimeNs), String(file.ctimeNs)]));
        }
      }
    }
    visit(nodeSourceRoot);
    inputs.sort((left, right) => left < right ? -1 : Number(left > right));
    return JSON.stringify(inputs);
  }
  let subscription;
  function fail(error) {
    console.error(error);
    stopping = true;
    clearInterval(nodeWatchdog);
    subscription?.unsubscribe();
    process.exit(1);
  }
  let previousNodeSnapshot = nodeSourceSnapshot();
  // Filesystem notifications can omit Node edits and directory changes during compilation.
  const nodeWatchdog = setInterval(() => {
    try {
      const snapshot = nodeSourceSnapshot();
      if (snapshot === previousNodeSnapshot) return;
      previousNodeSnapshot = snapshot;
      void requestStage();
    } catch (error) {
      fail(error);
    }
  }, 1000);
  nodeWatchdog.unref();
  subscription = packager.watch().subscribe({
    next: () => { ready = true; void requestStage(); },
    error: fail,
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => { stopping = true; clearInterval(nodeWatchdog); subscription.unsubscribe(); process.exit(); });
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
