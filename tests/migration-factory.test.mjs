import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compareSource, parseRemoteMaster, requireExpectedIdentity } from '../scripts/migration-factory.mjs';

test('source discovery compares exact commits, preserving unusual names and renames', context => {
  const root = mkdtempSync(join(tmpdir(), 'core-factory-source-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('/usr/bin/git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  git('init', '-b', 'main');
  const previousPath = 'legacy\tfilter.js';
  const newPath = 'new\nfilter.js';
  writeFileSync(join(root, previousPath), 'legacy filter contract\n');
  git('add', '--all');
  git('commit', '-m', 'Baseline');
  const baseline = git('rev-parse', 'HEAD');
  renameSync(join(root, previousPath), join(root, newPath));
  writeFileSync(join(root, 'new behaviour.js'), 'added assertion\n');
  git('add', '--all');
  git('commit', '-m', 'Update filter');
  const head = git('rev-parse', 'HEAD');
  writeFileSync(join(root, 'new behaviour.js'), 'uncommitted change\n');

  assert.deepEqual(compareSource(root, baseline, baseline), []);
  assert.deepEqual(compareSource(root, baseline, head), [
    { status: 'R100', path: newPath, previousPath },
    { status: 'A', path: 'new behaviour.js' },
  ]);
  assert.throws(() => compareSource(root, head, baseline));
  assert.throws(() => compareSource(root, baseline, '3'.repeat(40)));
  assert.throws(() => compareSource(root, baseline, 'HEAD'));
});

test('remote discovery requires one full commit for the exact master ref', () => {
  const head = 'a'.repeat(40);
  const record = `${head}\trefs/heads/master\n`;
  assert.equal(parseRemoteMaster(record), head);

  for (const invalid of [
    '',
    head,
    record.trimEnd(),
    record + record,
    record + '\n',
    record.replace('master', 'master-preview'),
    record.replace('heads', 'tags'),
    record.replace('\t', ' '),
    record.replace(head, head.slice(1)),
    record.replace(head, head.toUpperCase()),
  ]) {
    assert.throws(() => parseRemoteMaster(invalid), /Expected exactly one remote master ref/);
  }
});

test('verification requires a complete independently captured attempt identity', () => {
  const localId = '12345678-1234-1234-1234-123456789abc';
  const identity = {
    sourceSha: 'a'.repeat(40), sourceSnapshot: 'b'.repeat(64), dirty: false,
    runId: localId, attempt: '1', invocationId: localId,
  };
  assert.deepEqual(requireExpectedIdentity(identity), identity);
  assert.deepEqual(requireExpectedIdentity({ ...identity, runId: '1234567', attempt: '2' }),
    { ...identity, runId: '1234567', attempt: '2' });
  for (const key of Object.keys(identity)) {
    const incomplete = { ...identity };
    delete incomplete[key];
    assert.throws(() => requireExpectedIdentity(incomplete), `Missing ${key}`);
  }
  assert.throws(() => requireExpectedIdentity({ ...identity, runId: 'local' }));
  assert.throws(() => requireExpectedIdentity({ ...identity, attempt: '0' }));
});
