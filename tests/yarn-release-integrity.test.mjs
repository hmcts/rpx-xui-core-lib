import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { verifyYarnRelease } from '../scripts/verify-yarn-release.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'core-yarn-integrity-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'tests', '.yarn/releases']) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ['scripts/verify-yarn-release.mjs', 'scripts/core-yarn.mjs', 'tests/native-dependency-integrity.json', '.yarn/releases/yarn-4.19.0.cjs'])
    cpSync(new URL(`../${file}`, import.meta.url), join(root, file));
  writeFileSync(join(root, '.yarnrc.yml'), 'yarnPath: .yarn/releases/yarn-4.19.0.cjs\n');
  const release = JSON.parse(readFileSync(join(root, 'tests/native-dependency-integrity.json'), 'utf8')).yarnRelease;
  return { root, release };
}

test('bootstrap verifies the official release before node_modules exists', t => {
  const { root } = fixture(t);
  const result = spawnSync(process.execPath, ['scripts/verify-yarn-release.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Official Yarn release bytes verified/);
});

test('bootstrap rejects modified executable bytes rather than executing them', t => {
  const { root } = fixture(t);
  writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), 'throw new Error("unapproved release executed");');
  const result = spawnSync(process.execPath, ['scripts/verify-yarn-release.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Yarn release changed/);
  assert.doesNotMatch(result.stderr, /Error: unapproved release executed/);
});

test('bootstrap rejects missing provenance and symlinked release paths', t => {
  const { root, release } = fixture(t);
  assert.throws(() => verifyYarnRelease(root, { ...release, integrity: '' }), /provenance/);
  const file = join(root, release.file);
  cpSync(file, join(root, 'external.cjs'));
  rmSync(file); symlinkSync(join(root, 'external.cjs'), file);
  assert.throws(() => verifyYarnRelease(root, release), /regular file/);
});

for (const document of ['README.md', 'docs/development.md']) test(`${document} pasted setup stops before executing rejected Yarn bytes`, t => {
  const { root } = fixture(t);
  cpSync(new URL('../scripts/core-yarn.mjs', import.meta.url), join(root, 'scripts/core-yarn.mjs'));
  writeFileSync(join(root, '.yarnrc.yml'), 'yarnPath: .yarn/releases/yarn-4.19.0.cjs\n');
  writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), "require('node:fs').writeFileSync('executed-rejected-release', 'canary');\n");
  const markdown = readFileSync(new URL(`../${document}`, import.meta.url), 'utf8');
  const block = markdown.match(/```sh\n([\s\S]*?)\n```/)[1];
  const start = block.indexOf('node scripts/verify-yarn-release.mjs');
  assert.ok(start >= 0);
  assert.doesNotMatch(block.slice(0, start), /core-yarn/);
  const commands = block.slice(start);
  const allowed = new Set([
    'node scripts/verify-yarn-release.mjs', 'node scripts/core-yarn.mjs --version',
    'node scripts/core-yarn.mjs install --immutable --mode=skip-build',
    'node scripts/native-dependency-integrity.mjs', 'node scripts/core-yarn.mjs rebuild',
    'node scripts/core-yarn.mjs playwright install chromium'
  ]);
  for (const line of commands.split('\n')) assert.ok(allowed.has(line.replace(/ &&$/, '')), `Unreviewed setup command: ${line}`);
  const script = join(root, 'reviewed-setup.sh');
  writeFileSync(script, commands);
  const result = spawnSync('/bin/sh', [script], { cwd: root, encoding: 'utf8', timeout: 10000 });
  assert.equal(existsSync(join(root, 'executed-rejected-release')), false, result.stderr);
  assert.notEqual(result.status, 0);
});

test('bootstrap rejects a different configured Yarn before the setup can execute it', t => {
  const { root } = fixture(t);
  cpSync(new URL('../scripts/core-yarn.mjs', import.meta.url), join(root, 'scripts/core-yarn.mjs'));
  writeFileSync(join(root, '.yarnrc.yml'), 'yarnPath: .yarn/releases/alternate.cjs\n');
  writeFileSync(join(root, '.yarn/releases/alternate.cjs'), "require('node:fs').writeFileSync('executed-rejected-release', 'canary');\n");
  const script = join(root, 'setup.sh');
  writeFileSync(script, 'node scripts/verify-yarn-release.mjs && node scripts/core-yarn.mjs --version\n');
  const result = spawnSync('/bin/sh', [script], { cwd: root, encoding: 'utf8', timeout: 10000 });
  assert.equal(existsSync(join(root, 'executed-rejected-release')), false, result.stderr);
  assert.notEqual(result.status, 0);
});
