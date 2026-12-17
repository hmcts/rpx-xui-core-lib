import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';

const entry = fileURLToPath(new URL('../scripts/build-cache-upgrade.mjs', import.meta.url));
const helperFile = 'projects/core-lib/i18n/lib/helpers/match-case/match-case.helper.ts';

/** @param {import('node:test').TestContext} t */
function cacheFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'cache-baseline-preflight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('/usr/bin/git', ['init', '--quiet'], { cwd: root });
  writeFileSync(join(root, '.gitignore'), '/test-results/\n/.angular/\n/dist/\n/node_modules/\n');
  const helper = join(root, helperFile);
  mkdirSync(dirname(helper), { recursive: true });
  copyFileSync(new URL(`../${helperFile}`, import.meta.url), helper);
  execFileSync('/usr/bin/git', ['add', '--', '.gitignore', helperFile], { cwd: root });

  const snapshot = sourceSnapshot(root);
  const tarball = join(root, 'test-results/package-evidence/candidate.tgz');
  const archiveBytes = Buffer.from('Cache preflight fixture. Must not be extracted.\n');
  mkdirSync(dirname(tarball), { recursive: true });
  writeFileSync(tarball, archiveBytes);
  writeFileSync(join(root, 'test-results/package.json'), JSON.stringify({ package: {
    sourceSnapshot: snapshot, sha256: createHash('sha256').update(archiveBytes).digest('hex')
  } }));
  assert.equal(sourceSnapshot(root), snapshot, 'Package evidence must not alter the disposable Git source snapshot');
  return { root, helper, tarball, snapshot };
}

/** @param {string} root @param {RegExp} reason */
function assertRejectedBeforeBuild(root, reason) {
  const result = spawnSync(process.execPath, [entry], { cwd: root, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, reason);
  for (const output of ['.angular/cache-upgrade', 'dist', 'node_modules']) {
    assert.equal(existsSync(join(root, output)), false, `Preflight must not create ${output}`);
  }
}

test('cache baseline refuses a changed Core helper before extracting or building', t => {
  const { root, helper, snapshot } = cacheFixture(t);
  const original = readFileSync(helper, 'utf8');
  assert.ok(original.includes('return str2;'));
  writeFileSync(helper, original.replace('return str2;', "return str2 + ' mismatch';"));
  assert.notEqual(sourceSnapshot(root), snapshot);
  assertRejectedBeforeBuild(root, /Cache baseline source snapshot differs from the verified package/);
});

test('matching cache source still requires the verified package digest before extracting', t => {
  const { root, tarball, snapshot } = cacheFixture(t);
  writeFileSync(tarball, 'Tampered cache preflight fixture.\n');
  assert.equal(sourceSnapshot(root), snapshot);
  assertRejectedBeforeBuild(root, /Cache lane must use the verified package artifact/);
});
