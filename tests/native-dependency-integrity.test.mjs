import assert from 'node:assert/strict';
import { chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { verifyNativeDependencies, supportedConditionalPackages, verifiedArchiveFiles } from '../scripts/native-dependency-integrity.mjs';
import { create } from 'tar';
import { patchFseventsFiles } from '../scripts/update-native-dependency-integrity.mjs';
import { fileURLToPath } from 'node:url';

const digest = value => createHash('sha512').update(value).digest('hex');
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'native-integrity-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const locator = '@example/linux-x64@npm:1.0.0';
  const location = 'node_modules/@example/linux-x64';
  mkdirSync(join(root, location, 'bin'), { recursive: true });
  writeFileSync(join(root, location, 'package.json'), '{"name":"@example/linux-x64","version":"1.0.0"}');
  writeFileSync(join(root, location, 'bin/native'), 'approved'); chmodSync(join(root, location, 'bin/native'), 0o755);
  mkdirSync(join(root, '.yarn/releases'), { recursive: true }); writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), 'reviewed release');
  const files = { 'package.json': { type: 'file', executable: false, sha512: digest(readFileSync(join(root, location, 'package.json'))) }, bin: { type: 'directory' }, 'bin/native': { type: 'file', executable: true, sha512: digest('approved') } };
  const lock = { p: { resolution: locator, version: '1.0.0', conditions: 'os=linux & cpu=x64 & libc=glibc' } };
  const state = { [locator]: { locations: [location] } };
  const manifest = { version: 1, yarnRelease: { file: '.yarn/releases/yarn-4.19.0.cjs', package: '@yarnpkg/cli-dist', version: '4.19.0', sourceFile: 'bin/yarn.js', tarball: 'https://registry.npmjs.org/@yarnpkg/cli-dist/-/cli-dist-4.19.0.tgz', integrity: `sha512-${Buffer.alloc(64).toString('base64')}`, sha512: digest('reviewed release') }, packages: { [locator]: { name: '@example/linux-x64', version: '1.0.0', conditions: lock.p.conditions, tarball: 'https://registry.npmjs.org/@example/linux-x64/-/linux-x64-1.0.0.tgz', integrity: `sha512-${Buffer.alloc(64).toString('base64')}`, files } } };
  return { root, locator, location, manifest, lock, state };
}
function verify(f) { return verifyNativeDependencies(f.root, f.manifest, f.lock, f.state, { os: 'linux', cpu: 'x64', libc: 'glibc' }); }

test('offline native verification accepts exact package files and executable modes', t => assert.equal(verify(fixture(t)).locations, 1));
for (const change of ['tamper', 'missing', 'extra', 'mode', 'symlink']) test(`native verification rejects ${change} before a tool can execute`, t => {
  const f = fixture(t), file = join(f.root, f.location, 'bin/native');
  if (change === 'tamper') writeFileSync(file, 'unapproved');
  if (change === 'missing') rmSync(file);
  if (change === 'extra') writeFileSync(join(f.root, f.location, 'injected.js'), 'unapproved');
  if (change === 'mode') chmodSync(file, 0o644);
  if (change === 'symlink') { rmSync(file); symlinkSync('/bin/sh', file); }
  assert.throws(() => verify(f), /integrity|file|mode|type|symlink/i);
});
test('all nested and duplicate installed locations are checked', t => {
  const f = fixture(t); f.state[f.locator].locations.push('node_modules/parent/node_modules/@example/linux-x64');
  assert.throws(() => verify(f), /location|missing|ENOENT/i);
  const second = join(f.root, f.state[f.locator].locations[1]); cpSync(join(f.root, f.location), second, { recursive: true });
  assert.equal(verify(f).locations, 2);
  writeFileSync(join(second, 'bin/native'), 'tampered second location'); assert.throws(() => verify(f), /integrity/i);
});
test('missing and newly active manifest locators fail closed', t => {
  const f = fixture(t); delete f.manifest.packages[f.locator]; assert.throws(() => verify(f), /manifest/i);
});
test('stale extra manifest entries and malformed conditions fail closed', t => {
  const f = fixture(t); f.manifest.packages.stale = f.manifest.packages[f.locator]; assert.throws(() => verify(f), /manifest/i);
  assert.throws(() => supportedConditionalPackages({ p: { ...f.lock.p, conditions: 'os=linux | anything' } }), /condition/i);
});
test('unsupported platform packages do not enter the supported cohort', () => {
  assert.deepEqual(supportedConditionalPackages({ p: { resolution: 'p@npm:1', conditions: 'os=freebsd & cpu=x64' } }), {});
});
test('Yarn alternatives and negation select the same supported native cohort', () => {
  const shared = { resolution: 'shared@npm:1', conditions: '(os=linux | os=darwin) & cpu=arm64' };
  const fallback = { resolution: 'fallback@npm:1', conditions: '(!cpu=arm | !cpu=arm64 | !cpu=riscv64 | !cpu=x64)' };
  const excluded = { resolution: 'excluded@npm:1', conditions: 'os=darwin & libc=glibc' };
  const darwin = { resolution: 'darwin@npm:1', conditions: 'os=darwin & !libc=glibc' };
  assert.deepEqual(supportedConditionalPackages({ shared, fallback, excluded, darwin }), {
    [shared.resolution]: shared,
    [fallback.resolution]: fallback,
    [darwin.resolution]: darwin
  });
  for (const conditions of ['', '(os=linux)', '(os=linux | anything)', '(os=linux | cpu=arm64)',
    'cpu=arm64 & os=linux', 'os=linux & os=darwin', 'os=linux\n']) {
    assert.throws(() => supportedConditionalPackages({ malformed: { ...shared, conditions } }), /condition/i);
  }
});
test('escaping install paths and parent symlinks fail closed', t => {
  const f = fixture(t); f.state[f.locator].locations = ['../outside']; assert.throws(() => verify(f), /location|path/i);
  const external = mkdtempSync(join(tmpdir(), 'native-external-')); t.after(() => rmSync(external, { recursive: true, force: true }));
  mkdirSync(join(external, 'pkg')); symlinkSync(join(external, 'pkg'), join(f.root, 'node_modules/escaped'));
  f.state[f.locator].locations = ['node_modules/escaped']; assert.throws(() => verify(f), /symlink|escape/i);
});
test('archive digest is verified before package bytes are parsed', async () => {
  await assert.rejects(verifiedArchiveFiles(Buffer.from('not a tarball'), `sha512-${Buffer.alloc(64).toString('base64')}`), /integrity/i);
});
test('SRI-verified tarballs produce file digests without extracting or executing them', async t => {
  const f = fixture(t); const archive = join(f.root, 'package.tgz');
  await create({ gzip: true, file: archive, cwd: join(f.root, f.location), prefix: 'package' }, ['package.json', 'bin']);
  const bytes = readFileSync(archive), sri = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  assert.deepEqual(await verifiedArchiveFiles(bytes, sri), f.manifest.packages[f.locator].files);
});

test('missing compatible installations cannot silently drop native verification', t => {
  const f = fixture(t); delete f.state[f.locator]; assert.throws(() => verify(f), /Missing active/);
});
test('absent incompatible installs do not prevent checking current-host native bytes', t => {
  const f = fixture(t), other = '@example/darwin-arm64@npm:1.0.0';
  f.lock.other = { ...f.lock.p, resolution: other, conditions: 'os=darwin & cpu=arm64' };
  f.manifest.packages[other] = { ...f.manifest.packages[f.locator], name: '@example/darwin-arm64', conditions: f.lock.other.conditions };
  assert.equal(verify(f).locations, 1);
});
test('safe relative links are compared exactly and changed targets fail', t => {
  const f = fixture(t), path = join(f.root, f.location, 'link'); symlinkSync('bin/native', path);
  f.manifest.packages[f.locator].files.link = { type: 'symlink', target: 'bin/native' };
  assert.equal(verify(f).locations, 1); rmSync(path); symlinkSync('package.json', path);
  assert.throws(() => verify(f), /integrity/i);
});
test('empty file manifests and unsupported host matrices fail closed', t => {
  const f = fixture(t); f.manifest.packages[f.locator].files = {}; assert.throws(() => verify(f), /file manifest/);
  assert.throws(() => verifyNativeDependencies(f.root, f.manifest, f.lock, f.state, { os: 'linux', cpu: 'x64', libc: 'musl' }), /supports/);
});
test('an escaping file link is rejected even when copied into the expected manifest', t => {
  const f = fixture(t), path = join(f.root, f.location, 'escape'); symlinkSync('../../../../outside', path);
  f.manifest.packages[f.locator].files.escape = { type: 'symlink', target: '../../../../outside' };
  assert.throws(() => verify(f), /Escaping/);
});


test('fsevents expected patch bytes derive from registry source and the pinned release rather than installed files', async t => {
  const f = fixture(t), source = '  let instance = Native.start(Native.global, path, since, handler);\n';
  writeFileSync(join(f.root, f.location, 'fsevents.js'), source);
  const archive = join(f.root, 'package.tgz');
  await create({ gzip: true, file: archive, cwd: join(f.root, f.location), prefix: 'package' }, ['package.json', 'fsevents.js', 'bin']);
  const bytes = readFileSync(archive), sri = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  const files = await verifiedArchiveFiles(bytes, sri);
  const yarn = readFileSync(fileURLToPath(new URL('../.yarn/releases/yarn-4.19.0.cjs', import.meta.url)), 'utf8');
  const patched = patchFseventsFiles(files, bytes, yarn);
  assert.notEqual(patched.files['fsevents.js'].sha512, files['fsevents.js'].sha512);
  assert.match(patched.files['vfs.js'].sha512, /^[a-f0-9]{128}$/);
  assert.deepEqual(patched.files['bin/native'], files['bin/native']);
  assert.equal(files['vfs.js'], undefined);
  assert.throws(() => patchFseventsFiles(files, bytes, 'changed release'), /patch binding/);
});
test('missing official Yarn provenance or altered tracked release cannot pass', t => {
  const f = fixture(t); writeFileSync(join(f.root, f.manifest.yarnRelease.file), 'altered');
  assert.throws(() => verify(f), /Yarn release changed/);
  delete f.manifest.yarnRelease; assert.throws(() => verify(f), /provenance/);
});

for (const name of ['__proto__', 'constructor', 'toString']) test(`unlisted installed prototype-like file ${name} is rejected`, t => {
  const f = fixture(t); writeFileSync(join(f.root, f.location, name), 'unapproved'); assert.throws(() => verify(f), /file set differs/);
});
test('SRI-verified archive preserves prototype-like filenames as ordinary own entries', async t => {
  const f = fixture(t), names = ['__proto__', 'constructor', 'toString'];
  for (const name of names) writeFileSync(join(f.root, f.location, name), `approved ${name}`);
  const archive = join(f.root, 'package.tgz'); await create({ gzip: true, file: archive, cwd: join(f.root, f.location), prefix: 'package' }, ['package.json', ...names]);
  const bytes = readFileSync(archive), sri = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  const files = await verifiedArchiveFiles(bytes, sri);
  for (const name of names) { assert.ok(Object.hasOwn(files, name)); assert.equal(files[name].sha512, digest(`approved ${name}`)); }
});
for (const mode of [0o4755, 0o2755]) test(`unexpected privileged native mode ${mode.toString(8)} is rejected`, t => {
  const f = fixture(t); chmodSync(join(f.root, f.location, 'bin/native'), mode); assert.equal(lstatSync(join(f.root, f.location, 'bin/native')).mode & 0o7000, mode & 0o7000, 'Run filesystem-mode fixtures outside sandbox; mode bits were stripped'); assert.throws(() => verify(f), /mode/i);
});

for (const mode of [0o4755, 0o2755]) test(`SRI-verified archive refuses privileged mode ${mode.toString(8)}`, async t => {
  const f = fixture(t); chmodSync(join(f.root, f.location, 'bin/native'), mode);
  assert.equal(lstatSync(join(f.root, f.location, 'bin/native')).mode & 0o7000, mode & 0o7000, 'Run filesystem-mode fixtures outside sandbox; mode bits were stripped');
  const archive = join(f.root, 'package.tgz'); await create({ gzip: true, file: archive, cwd: join(f.root, f.location), prefix: 'package' }, ['package.json', 'bin']);
  const bytes = readFileSync(archive), sri = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  await assert.rejects(verifiedArchiveFiles(bytes, sri), /mode/i);
});
