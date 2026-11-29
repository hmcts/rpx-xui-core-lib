import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { requireBuiltSourceSnapshot, sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';

test('source snapshot changes when tracked or nonignored work changes', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'source-snapshot-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('/usr/bin/git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, 'tracked'), 'original');
  writeFileSync(join(root, '.gitignore'), 'ignored\n');
  execFileSync('/usr/bin/git', ['add', 'tracked', '.gitignore'], { cwd: root });
  const initial = sourceSnapshot(root);
  writeFileSync(join(root, 'ignored'), 'irrelevant');
  assert.equal(sourceSnapshot(root), initial);
  writeFileSync(join(root, 'tracked'), 'changed');
  assert.notEqual(sourceSnapshot(root), initial);
  writeFileSync(join(root, 'tracked'), 'original');
  assert.equal(sourceSnapshot(root), initial);
  writeFileSync(join(root, 'untracked'), 'new');
  assert.notEqual(sourceSnapshot(root), initial);
});

test('package provenance requires a completed normal build for the live source', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'build-source-receipt-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('/usr/bin/git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, '.gitignore'), 'dist/\n');
  const input = join(root, 'source.ts');
  writeFileSync(input, 'original');
  mkdirSync(join(root, 'dist'));
  const receipt = join(root, 'dist/core-build-source.json');
  const source = sourceSnapshot(root);
  const invalid = /Missing or invalid normal Core build receipt.*yarn build/;
  assert.throws(() => requireBuiltSourceSnapshot(root), invalid);
  writeFileSync(receipt + '.tmp', JSON.stringify({ mode: 'normal', sourceSnapshot: source }));
  assert.throws(() => requireBuiltSourceSnapshot(root), invalid);
  for (const contents of ['{', JSON.stringify({ mode: 'normal' }), JSON.stringify({ mode: 'watch', sourceSnapshot: source })]) {
    writeFileSync(receipt, contents);
    assert.throws(() => requireBuiltSourceSnapshot(root), invalid);
  }
  writeFileSync(receipt, JSON.stringify({ mode: 'normal', sourceSnapshot: source }));
  assert.equal(requireBuiltSourceSnapshot(root), source);
  writeFileSync(input, 'modified after building');
  assert.throws(() => requireBuiltSourceSnapshot(root), /Core build source is stale.*yarn build/);
});
