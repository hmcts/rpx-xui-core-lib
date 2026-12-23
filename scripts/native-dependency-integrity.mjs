import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { gunzipSync } from 'node:zlib';
import { verifyYarnRelease } from './verify-yarn-release.mjs';

const digest = bytes => createHash('sha512').update(bytes).digest('hex');
// Preserve locale-independent UTF-16 ordering for existing manifest and archive comparisons.
function compareCodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
const matrix = ['darwin', 'linux'].flatMap(os => ['arm64', 'x64'].map(cpu => ({
  os, cpu, libc: os === 'linux' ? 'glibc' : ''
})));
function conditionsMatch(conditions, host) {
  assert.equal(typeof conditions, 'string', 'Missing native package conditions');
  const fields = ['os', 'cpu', 'libc'];
  const invalid = `Unsupported native package condition: ${conditions}`;
  let previousField = -1;
  // Yarn emits a conjunction of platform fields, wrapping multi-value fields in an OR group.
  return conditions.split(' & ').map(clause => {
    const grouped = clause.startsWith('(') && clause.endsWith(')');
    const alternatives = grouped ? clause.slice(1, -1).split(' | ') : [clause];
    assert.ok(!grouped || alternatives.length > 1, invalid);
    const terms = alternatives.map(term => {
      const match = /^(!?)(os|cpu|libc)=([a-z0-9_-]+)$/.exec(term);
      assert.ok(match && match[0] === term, invalid);
      return match;
    });
    const field = terms[0][2];
    const fieldIndex = fields.indexOf(field);
    assert.ok(fieldIndex > previousField && terms.every(term => term[2] === field), invalid);
    previousField = fieldIndex;
    return terms.some(([, negation, , value]) => negation ? host[field] !== value : host[field] === value);
  }).every(Boolean);
}
export function supportedConditionalPackages(lock) {
  return Object.fromEntries(Object.values(lock).filter(entry => entry && typeof entry === 'object' && Object.hasOwn(entry, 'conditions'))
    .filter(entry => matrix.some(host => conditionsMatch(entry.conditions, host)))
    .map(entry => [entry.resolution, entry]));
}
function canonicalPath(path) {
  assert.ok(typeof path === 'string' && path && !isAbsolute(path) && !path.includes('\\') && !/[\u0000-\u001f\u007f:]/.test(path)
    && path.split('/').every(part => part && part !== '.' && part !== '..'), 'Invalid native package file path');
  return path;
}
function safeLink(path, target) {
  assert.ok(typeof target === 'string' && target && !isAbsolute(target) && !target.includes('\\') && !/[\u0000-\u001f\u007f:]/.test(target), 'Unsafe native package symlink');
  const normalized = relative('/package', resolve('/package', path, '..', target));
  assert.ok(normalized && normalized !== '..' && !normalized.startsWith(`..${sep}`) && !isAbsolute(normalized), 'Escaping native package symlink');
  return target;
}
export async function verifiedArchiveFiles(bytes, integrity) {
  assert.ok(typeof integrity === 'string' && /^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity), 'Strong SHA-512 registry integrity is required');
  assert.equal(`sha512-${createHash('sha512').update(bytes).digest('base64')}`, integrity, 'Registry archive integrity mismatch');
  const { Parser } = await import('tar');
  const files = Object.create(null), parser = new Parser({ strict: true });
  parser.push(gunzipSync(bytes, { maxOutputLength: 256 * 1024 * 1024 })); parser.end();
  let active, hash;
  for (let event = parser.next(); event; event = parser.next()) {
    if (event.type === 'entry') {
      const entry = event.entry, path = entry.path.replace(/\/$/, ''); active = undefined; hash = undefined;
      if (path === 'package' && entry.type === 'Directory') continue;
      assert.ok(path.startsWith('package/'), 'Native archive must have one package root');
      assert.equal((entry.mode ?? 0) & 0o7000, 0, 'Privileged native archive mode is forbidden');
      const name = canonicalPath(path.slice(8));
      assert.ok(!Object.hasOwn(files, name), 'Duplicate native archive file');
      if (entry.type === 'Directory') files[name] = { type: 'directory' };
      else if (entry.type === 'SymbolicLink') files[name] = { type: 'symlink', target: safeLink(name, entry.linkpath) };
      else {
        assert.equal(entry.type, 'File', 'Unsupported native archive file type');
        active = name; hash = createHash('sha512');
        files[name] = { type: 'file', executable: Boolean(entry.mode & 0o111), sha512: '' };
      }
    } else if (event.type === 'body' && hash) hash.update(event.data);
    else if (event.type === 'entryEnd' && active) { files[active].sha512 = hash.digest('hex'); active = undefined; hash = undefined; }
  }
  assert.ok(files['package.json'], 'Native archive package manifest is missing');
  // Tarballs may omit directory entries; installed directory identity must still be exact.
  for (const name of Object.keys(files)) {
    const parts = name.split('/'); parts.pop();
    while (parts.length) { const parent = parts.join('/'); assert.ok(!Object.hasOwn(files, parent) || files[parent].type === 'directory', 'Archive file conflicts with its directory'); files[parent] = { type: 'directory' }; parts.pop(); }
  }
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
}
function installedFiles(root) {
  const files = Object.create(null);
  const visit = (directory, prefix = '') => {
    for (const name of readdirSync(directory)) {
      const file = prefix ? `${prefix}/${name}` : name; canonicalPath(file);
      const path = resolve(directory, name), stat = lstatSync(path);
      assert.equal(stat.mode & 0o7000, 0, 'Privileged native installed mode is forbidden');
      if (stat.isDirectory()) { files[file] = { type: 'directory' }; visit(path, file); }
      else if (stat.isSymbolicLink()) files[file] = { type: 'symlink', target: safeLink(file, readlinkSync(path)) };
      else { assert.ok(stat.isFile(), 'Unsupported native installed file type'); files[file] = { type: 'file', executable: Boolean(stat.mode & 0o111), sha512: digest(readFileSync(path)) }; }
    }
  };
  visit(root); return files;
}
export function verifyNativeDependencies(root, manifest, lock, state, host = { os: process.platform, cpu: process.arch, libc: process.platform === 'linux' && /** @type {{header?: {glibcVersionRuntime?: string}}} */ (process.report.getReport()).header?.glibcVersionRuntime ? 'glibc' : '' }) {
  assert.ok(matrix.some(item => item.os === host.os && item.cpu === host.cpu && (host.os !== 'linux' || item.libc === host.libc)), 'Native integrity supports Darwin/Linux arm64/x64 glibc only');
  assert.equal(manifest?.version, 1, 'Invalid native integrity manifest version');
  assert.ok(manifest.packages && !Array.isArray(manifest.packages), 'Missing native integrity manifest packages');
  const packages = supportedConditionalPackages(lock);
  assert.deepEqual(Object.keys(manifest.packages).sort(compareCodeUnits), Object.keys(packages).sort(compareCodeUnits), 'Native integrity manifest differs from supported locked cohort');
  verifyYarnRelease(root, manifest.yarnRelease);
  const repository = realpathSync(root); let locations = 0;
  for (const [locator, item] of Object.entries(packages)) {
    const approved = manifest.packages[locator];
    assert.equal(approved.conditions, item.conditions, 'Native integrity conditions changed');
    assert.equal(approved.version, item.version, 'Native integrity version changed');
    assert.ok(typeof approved.name === 'string' && locator.startsWith(`${approved.name}@`), 'Native integrity package name changed');
    assert.ok(/^sha512-[A-Za-z0-9+/]{86}==$/.test(approved.integrity), 'Native integrity registry provenance missing');
    assert.ok(typeof approved.tarball === 'string' && approved.tarball.startsWith('https://registry.npmjs.org/'), 'Native integrity registry URL missing');
    assert.ok(approved.files && Object.keys(approved.files).length, 'Native integrity file manifest missing');
    // The original source of a Yarn patch can be resolved but intentionally not linked.
    const installation = state[locator];
    if (!installation) {
      const patchedSource = Object.keys(packages).some(key => key.startsWith(`${approved.name}@patch:`) && decodeURIComponent(key.split('@patch:')[1]?.split('#')[0] ?? '') === `${approved.name}@npm:${approved.version}` && state[key]);
      assert.ok(!conditionsMatch(item.conditions, host) || patchedSource, `Missing active native install location: ${locator}`);
      continue;
    }
    assert.ok(Array.isArray(installation.locations) && installation.locations.length, 'Missing native install locations');
    for (const location of installation.locations) {
      canonicalPath(location); assert.ok(location.startsWith('node_modules/') || location.includes('/node_modules/'), 'Native install location must be inside node_modules');
      let path = repository;
      for (const part of location.split('/')) { path = resolve(path, part); assert.ok(!lstatSync(path).isSymbolicLink(), 'Native install location contains a symlink escape'); }
      assert.ok(realpathSync(path).startsWith(`${repository}${sep}`), 'Native install location escapes repository');
      const actual = installedFiles(path);
      assert.deepEqual(Object.keys(actual).sort(compareCodeUnits), Object.keys(approved.files).sort(compareCodeUnits), `Native integrity file set differs: ${locator} at ${location}`);
      for (const [file, expected] of Object.entries(approved.files)) { canonicalPath(file); assert.deepEqual(actual[file], expected, `Native integrity file/type/mode mismatch: ${locator}/${file}`); }
      const pkg = JSON.parse(readFileSync(resolve(path, 'package.json'), 'utf8'));
      assert.equal(pkg.name, approved.name, 'Native installed package identity mismatch'); assert.equal(pkg.version, approved.version, 'Native installed package version mismatch');
      locations += 1;
    }
  }
  assert.ok(locations > 0, 'No active native package locations were verified');
  return { packages: Object.keys(packages).length, locations };
}
export function readNativeState(root) {
  return { lock: yaml.load(readFileSync(resolve(root, 'yarn.lock'), 'utf8')), state: yaml.load(readFileSync(resolve(root, 'node_modules/.yarn-state.yml'), 'utf8')) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Native verification takes no arguments; update the reviewed manifest explicitly');
  const root = fileURLToPath(new URL('../', import.meta.url)), { lock, state } = readNativeState(root);
  const manifest = JSON.parse(readFileSync(resolve(root, 'tests/native-dependency-integrity.json'), 'utf8'));
  console.log('Native dependency integrity verified:', verifyNativeDependencies(root, manifest, lock, state));
}
