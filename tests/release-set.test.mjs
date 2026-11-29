import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/check-release-set.mjs', import.meta.url));
const core = '@example/core';
const facade = 'example-legacy';
const candidate = '1.1.0-preview.0';
const manifest = 'package/package.json';

/** @param {import('node:test').TestContext} context */
function setup(context) {
  const directory = mkdtempSync(join(tmpdir(), 'core-release-set-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'package'));

  /** @param {string} name @param {string} version @param {string[]} [members] */
  function pack(name, version, members = [manifest]) {
    const path = join(directory, `${name.split('/').at(-1)}-${version}.tgz`);
    writeFileSync(join(directory, manifest), JSON.stringify({ name, version }));
    execFileSync('/usr/bin/tar', ['-czf', path, '-C', directory, ...members]);
    const bytes = readFileSync(path);
    return { path, bytes, expected: { name, version, sha256: createHash('sha256').update(bytes).digest('hex') } };
  }

  /** @param {Array<{name: string, version: string, sha256: string}>} packages @param {...string} archives */
  function verify(packages, ...archives) {
    const expected = join(directory, 'expected.json');
    writeFileSync(expected, JSON.stringify({ schemaVersion: 1, packages }));
    return spawnSync(process.execPath, [script, expected, ...archives], { encoding: 'utf8' });
  }

  return { directory, pack, verify };
}

/** @param {ReturnType<ReturnType<typeof setup>['verify']>} result @param {RegExp} issue */
function rejects(result, issue) {
  assert.equal(result.status, 1);
  assert.match(result.stderr, issue);
  assert.equal(result.stdout, '');
}

test('verifies a complete set and keeps a prior verified set available during partial recovery', context => {
  const { pack, verify } = setup(context);
  const previous = [pack(core, '1.0.0'), pack(facade, '1.0.0')];
  const planned = [pack(core, candidate), pack(facade, candidate)];
  const prior = verify(previous.map(archive => archive.expected), ...previous.map(archive => archive.path));
  assert.equal(prior.status, 0, prior.stderr);
  assert.deepEqual(JSON.parse(prior.stdout), {
    scope: 'offline-rehearsal', packages: previous.map(archive => archive.expected)
  });

  const expected = planned.map(archive => archive.expected);
  rejects(verify(expected, planned[0].path), /Missing archive for example-legacy/);
  rejects(verify(expected, planned[0].path, previous[1].path), /Unexpected archive SHA-256/);

  const replay = verify(previous.map(archive => archive.expected), ...previous.map(archive => archive.path));
  assert.equal(replay.status, 0, replay.stderr);
  assert.equal(replay.stdout, prior.stdout);
  for (const archive of previous) assert.deepEqual(readFileSync(archive.path), archive.bytes);

  const complete = verify(expected, planned[1].path, planned[0].path);
  assert.equal(complete.status, 0, complete.stderr);
  assert.deepEqual(JSON.parse(complete.stdout), { scope: 'offline-rehearsal', packages: expected });
});

test('rejects changed bytes and repeated or unexpected archives', context => {
  const { directory, pack, verify } = setup(context);
  const archive = pack(core, candidate);
  const extra = pack(facade, candidate);
  const tampered = join(directory, 'tampered.tgz');
  writeFileSync(tampered, Buffer.concat([archive.bytes, Buffer.from('changed')]));

  rejects(verify([archive.expected], tampered), /Unexpected archive SHA-256/);
  rejects(verify([archive.expected], archive.path, archive.path), /Duplicate archive for @example\/core/);
  rejects(verify([archive.expected], archive.path, extra.path), /Unexpected archive SHA-256/);
});

test('checks package name and version independently of the expected digest', context => {
  const { pack, verify } = setup(context);
  const archive = pack(core, candidate);
  for (const expected of [
    { ...archive.expected, name: facade },
    { ...archive.expected, version: '1.1.0' }
  ]) {
    rejects(verify([expected], archive.path), /Package identity differs from the expected name and version/);
  }
});

test('rejects archives with missing or duplicate package metadata', context => {
  const { directory, pack, verify } = setup(context);
  writeFileSync(join(directory, 'package/other.json'), '{}');
  for (const members of [['package/other.json'], [manifest, manifest], [manifest, `./${manifest}`]]) {
    const archive = pack(core, candidate, members);
    rejects(verify([archive.expected], archive.path), /Archive must contain exactly one regular package\/package\.json/);
  }
});

test('rejects an empty or ambiguous expected set', context => {
  const { pack, verify } = setup(context);
  const archive = pack(core, candidate);
  const sameName = pack(core, '1.2.0');
  for (const { expected, issue } of [
    { expected: [], issue: /Expected a nonempty package list/ },
    { expected: [{ ...archive.expected, version: '^1.1.0' }], issue: /Expected an exact package name, version and SHA-256/ },
    { expected: [archive.expected, sameName.expected], issue: /Duplicate expected package name/ },
    { expected: [archive.expected, { ...archive.expected, name: facade }], issue: /Duplicate expected SHA-256/ }
  ]) {
    rejects(verify(expected, archive.path), issue);
  }
});
