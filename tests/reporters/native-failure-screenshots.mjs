import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, opendirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxFiles = 64;
const maxScannedEntries = 512;
const maxDepth = 16;
const maxOmissionRecords = 64;
const maxBytes = 32 * 1024 * 1024;
const portable = path => path.split(sep).join('/');
function ownedRelative(root, path) {
  const result = relative(root, path);
  assert.ok(result && !isAbsolute(result) && !result.split(sep).includes('..'), 'Native failure screenshot is outside its owned root');
  return result;
}
function inspect(root, path, createDirectories = false) {
  let current = root;
  for (const part of ownedRelative(root, path).split(sep)) {
    current = join(current, part);
    let stat;
    try { stat = lstatSync(current); }
    catch (error) {
      if (!createDirectories || error.code !== 'ENOENT') throw error;
      mkdirSync(current); stat = lstatSync(current);
    }
    assert.ok(!stat.isSymbolicLink(), 'Native failure screenshot paths must not contain symlinks');
    if (createDirectories) assert.ok(stat.isDirectory(), 'Native failure screenshot destination must be a directory');
  }
  return current;
}

// The configured receipt directory is the caller-owned output boundary, including external diagnostic receipts.
export function prepareNativeFailureScreenshots(workspaceRoot, receipt) {
  const root = realpathSync(workspaceRoot);
  const output = resolve(receipt);
  mkdirSync(dirname(output), { recursive: true });
  const directory = realpathSync(dirname(output));
  const artifactRoot = join(directory, `${basename(output)}.failure-screenshots`);
  try {
    const stat = lstatSync(artifactRoot);
    assert.ok(!stat.isSymbolicLink(), 'Native failure screenshot destination must not be a symlink');
    assert.ok(stat.isDirectory(), 'Native failure screenshot destination must be a directory');
    rmSync(artifactRoot, { recursive: true });
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  mkdirSync(artifactRoot);
  return { root, directory, artifactRoot };
}

export function retainNativeFailureScreenshots(preparation, modules) {
  const { root, directory, artifactRoot } = preparation;
  assert.equal(dirname(artifactRoot), directory, 'Native failure screenshot destination root differs');
  assert.ok(lstatSync(directory).isDirectory() && !lstatSync(directory).isSymbolicLink(), 'Native screenshot receipt directory must not be a symlink');
  assert.equal(realpathSync(directory), directory, 'Native screenshot receipt directory differs');
  inspect(directory, artifactRoot);
  assert.equal(realpathSync(artifactRoot), artifactRoot, 'Native failure screenshot destination root differs');
  const failedModules = modules.filter(module => module.state === 'fail');
  if (!failedModules.length) return { files: [], unavailableModules: [], omittedFiles: [], truncated: false, scanTruncated: false, scanTruncation: null };
  const currentModules = failedModules.map(module => {
    assert.ok(typeof module.filepath === 'string' && typeof module.outputRoot === 'string', 'Missing native module output root');
    assert.ok(!lstatSync(module.outputRoot).isSymbolicLink(), 'Native module output root must not be a symlink');
    const outputRoot = realpathSync(module.outputRoot);
    const sourceModule = outputRoot === root;
    let filepath;
    if (sourceModule) {
      assert.ok(isAbsolute(module.filepath) && resolve(module.filepath) === module.filepath, 'Native source module path must be canonical');
      const source = portable(ownedRelative(root, module.filepath));
      assert.ok((source.startsWith('tests/editor/') || source.startsWith('projects/core-lib/case/editor-source/'))
        && source.endsWith('.spec.ts'), 'Native source module is outside approved spec directories');
      filepath = inspect(root, module.filepath);
    } else {
      assert.equal(dirname(outputRoot), join(root, 'dist/test-out'), 'Native module is outside its owned output root');
      inspect(root, outputRoot);
      assert.ok([resolve(module.outputRoot), outputRoot].includes(dirname(resolve(module.filepath))), 'Native module differs from its generated output root');
      filepath = inspect(root, join(outputRoot, basename(module.filepath)));
    }
    assert.ok(lstatSync(filepath).isFile(), 'Native module must be a regular file');
    assert.equal(realpathSync(module.filepath), filepath, 'Native module path differs from its owned path');
    return { ...module, filepath, outputRoot, screenshotRoot: sourceModule ? dirname(filepath) : outputRoot };
  });
  assert.ok(new Set(currentModules.map(module => module.outputRoot)).size <= 1, 'Native modules belong to different generated runs');
  const files = [], unavailableModules = [], omittedFiles = [];
  let retainedBytes = 0, scannedEntries = 0, scanTruncation = null;
  const truncateScan = (path, reason) => { scanTruncation ??= { source: portable(ownedRelative(root, path)), reason }; };
  const omit = (path, reason, bytes) => {
    if (omittedFiles.length >= maxOmissionRecords) { truncateScan(path, 'omission-record-limit'); return; }
    omittedFiles.push({ source: portable(ownedRelative(root, path)), reason, bytes });
  };
  for (const module of currentModules) {
    if (scanTruncation) break;
    let observed = 0;
    const screenshots = join(module.screenshotRoot, '__screenshots__', basename(module.filepath));
    const visit = (path, depth = 0) => {
      if (scanTruncation) return;
      if (scannedEntries >= maxScannedEntries) { truncateScan(path, 'scanned-entry-limit'); return; }
      scannedEntries++;
      if (depth > maxDepth) { truncateScan(path, 'directory-depth-limit'); return; }
      inspect(root, path);
      const stat = lstatSync(path);
      if (stat.isDirectory()) {
        const entries = opendirSync(path);
        try {
          for (let entryBudget = maxScannedEntries; entryBudget > 0 && !scanTruncation; entryBudget--) {
            const entry = entries.readSync();
            if (entry === null) break;
            visit(join(path, entry.name), depth + 1);
          }
        } finally { entries.closeSync(); }
      } else if (path.endsWith('.png')) {
        assert.ok(stat.isFile(), 'Native failure PNG must be a regular file');
        observed++;
        const source = portable(ownedRelative(root, path));
        const reason = files.length >= maxFiles ? 'file-count-limit' : stat.size > maxBytes - retainedBytes ? 'byte-limit' : null;
        if (reason) { omit(path, reason, stat.size); return; }
        const bytes = readFileSync(path);
        if (bytes.length > maxBytes - retainedBytes) {
          omit(path, 'byte-limit', bytes.length); return;
        }
        assert.ok(bytes.subarray(0, pngSignature.length).equals(pngSignature), 'Native failure screenshot is not a PNG');
        const destination = join(artifactRoot, source);
        inspect(directory, dirname(destination), true);
        writeFileSync(destination, bytes, { flag: 'wx' });
        retainedBytes += bytes.length;
        files.push({ source, path: portable(ownedRelative(directory, destination)), sha256: createHash('sha256').update(bytes).digest('hex') });
      }
    };
    let present = true;
    try { lstatSync(screenshots); }
    catch (error) { if (error.code !== 'ENOENT') throw error; present = false; }
    if (present) visit(screenshots);
    if (!observed && !scanTruncation) unavailableModules.push(portable(ownedRelative(root, module.filepath)));
  }
  return { files, unavailableModules, omittedFiles, truncated: omittedFiles.length > 0 || Boolean(scanTruncation), scanTruncated: Boolean(scanTruncation), scanTruncation };
}
