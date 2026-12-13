import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compareSource, readRemoteMaster, requireExpectedIdentity } from '../scripts/migration-factory.mjs';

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

test('remote discovery binds a full commit to the exact master ref', async () => {
  const master = { ref: 'refs/heads/master', object: { type: 'commit', sha: 'a'.repeat(40) } };
  const response = (record) => new Response(JSON.stringify(record));
  assert.equal(await readRemoteMaster(response(master)), master.object.sha);

  for (const invalid of [
    null,
    {},
    { ...master, ref: 'refs/heads/master-preview' },
    { ...master, ref: 'refs/tags/master' },
    { ...master, object: { ...master.object, type: 'tag' } },
    { ...master, object: { ...master.object, sha: 'a'.repeat(39) } },
    { ...master, object: { ...master.object, sha: master.object.sha + '\n' } },
    { ...master, object: { ...master.object, sha: 'A'.repeat(40) } },
    { ...master, object: { ...master.object, sha: [master.object.sha] } },
  ]) {
    await assert.rejects(readRemoteMaster(response(invalid)), /Expected the remote master commit/);
  }
  await assert.rejects(readRemoteMaster(new Response('{"ref":')), SyntaxError);
});

test('remote discovery rejects HTTP errors, redirects and overlarge bodies', async () => {
  await assert.rejects(readRemoteMaster(new Response('Unavailable', { status: 503 })), /Could not read public master ref/);
  await assert.rejects(readRemoteMaster(Response.redirect('https://example.invalid/')), /Could not read public master ref/);
  await assert.rejects(readRemoteMaster(new Response('a'.repeat(16 * 1024 + 1))), /exceeds 16 KiB/);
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
