import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { Parser } from 'tar';
import { supportedConditionalPackages, verifiedArchiveFiles } from './native-dependency-integrity.mjs';

const digest = bytes => createHash('sha512').update(bytes).digest('hex');
function archiveText(bytes, name) {
  const parser = new Parser({ strict: true }); parser.push(gunzipSync(bytes)); parser.end();
  const chunks = []; let selected = false;
  for (let event = parser.next(); event; event = parser.next()) {
    if (event.type === 'entry') selected = event.entry.path === `package/${name}`;
    if (event.type === 'body' && selected) chunks.push(event.data);
  }
  assert.ok(chunks.length, 'Required original patch source missing'); return Buffer.concat(chunks).toString('utf8');
}
export function patchFseventsFiles(files, bytes, yarnRelease) {
  // This is the only conditional non-npm locator in this locked supported cohort.
  // Derive the two version-2 changes from the checked-in release; never trust an installed tree.
  const binding = /makeIdent\(null,"fsevents"\)\.identHash,([A-Za-z0-9_$]+)/.exec(yarnRelease);
  assert.ok(binding, 'Pinned Yarn fsevents patch binding unavailable');
  const escaped = binding[1].replaceAll('$', '\\$');
  const compressed = new RegExp(`function ${escaped}\\(\\)\\{[^}]*?Buffer\\.from\\("([A-Za-z0-9+/=]+)","base64"\\)`).exec(yarnRelease);
  assert.ok(compressed, 'Pinned Yarn fsevents patch source unavailable');
  const patch = brotliDecompressSync(Buffer.from(compressed[1], 'base64')).toString('utf8');
  const selected = patch.split(/(?=^diff --git )/m).filter(section => section.includes('\nsemver exclusivity ^2.2\n'));
  assert.equal(selected.length, 2, 'Pinned fsevents patch shape changed');
  const edit = selected.find(section => section.startsWith('diff --git a/fsevents.js b/fsevents.js\n'));
  const addition = selected.find(section => section.startsWith('diff --git a/copy/vfs.js b/vfs.js\n'));
  assert.ok(edit && addition, 'Pinned fsevents patch files changed');
  const removed = edit.split('\n').filter(line => line.startsWith('-') && !line.startsWith('---')).map(line => line.slice(1)).join('\n');
  const added = edit.split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1)).join('\n');
  const original = archiveText(bytes, 'fsevents.js');
  assert.equal(original.split(removed).length, 2, 'Pinned fsevents patch source does not match exactly once');
  const vfs = `${addition.split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1)).join('\n')}\n`;
  return { files: { ...structuredClone(files), 'fsevents.js': { ...files['fsevents.js'], sha512: digest(original.replace(removed, added)) }, 'vfs.js': { type: 'file', executable: false, sha512: digest(vfs) } }, patchSha512: digest(patch) };
}
async function fetchBytes(url) {
  assert.ok(new URL(url).origin === 'https://registry.npmjs.org', 'Only the exact public npm registry is supported');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200, `Registry fetch failed: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer()); assert.ok(bytes.length < 128 * 1024 * 1024, 'Native archive too large'); return bytes;
}
export async function generateNativeManifest(root) {
  const lock = yaml.load(readFileSync(resolve(root, 'yarn.lock'), 'utf8'));
  const packages = supportedConditionalPackages(lock), result = {};
  const yarnFile = '.yarn/releases/yarn-4.19.0.cjs', yarnBytes = readFileSync(resolve(root, yarnFile));
  const official = JSON.parse((await fetchBytes('https://registry.npmjs.org/@yarnpkg%2fcli-dist/4.19.0')).toString('utf8'));
  assert.equal(official.name, '@yarnpkg/cli-dist'); assert.equal(official.version, '4.19.0');
  const yarnFiles = await verifiedArchiveFiles(await fetchBytes(official.dist.tarball), official.dist.integrity);
  assert.equal(yarnFiles['bin/yarn.js']?.sha512, digest(yarnBytes), 'Checked-in Yarn differs from the SRI-verified official release');
  const yarnProvenance = { file: yarnFile, sha512: digest(yarnBytes), package: '@yarnpkg/cli-dist', version: '4.19.0', sourceFile: 'bin/yarn.js', tarball: official.dist.tarball, integrity: official.dist.integrity };
  const artifacts = new Map();
  for (const [locator, item] of Object.entries(packages)) {
    if (!locator.includes('@npm:')) continue;
    const parsed = /^(.+)@npm:([^:]+)$/.exec(locator); assert.ok(parsed, `Unsupported native locator: ${locator}`);
    const [, name, version] = parsed;
    console.error(`Fetching reviewed native integrity source ${name}@${version}`);
    const metadata = JSON.parse((await fetchBytes(`https://registry.npmjs.org/${encodeURIComponent(name)}/${encodeURIComponent(version)}`)).toString('utf8'));
    assert.equal(metadata.name, name); assert.equal(metadata.version, version);
    const { tarball, integrity } = metadata.dist ?? {};
    const bytes = await fetchBytes(tarball), files = await verifiedArchiveFiles(bytes, integrity);
    result[locator] = { name, version, conditions: item.conditions, tarball, integrity, files };
    artifacts.set(locator, bytes);
  }
  for (const [locator, item] of Object.entries(packages)) {
    if (result[locator]) continue;
    const match = /^fsevents@patch:fsevents@npm%3A2\.3\.3#optional!builtin<compat\/fsevents>::version=2\.3\.3&hash=[a-f0-9]+$/.exec(locator);
    assert.ok(match, `Unsupported conditional native transformation: ${locator}`);
    const source = result['fsevents@npm:2.3.3']; assert.ok(source, 'Original registry fsevents missing');
    const patched = patchFseventsFiles(source.files, artifacts.get('fsevents@npm:2.3.3'), yarnBytes.toString('utf8'));
    result[locator] = { ...source, conditions: item.conditions, ...patched };
  }
  return { version: 1, cohort: { os: ['darwin', 'linux'], cpu: ['arm64', 'x64'], libc: ['glibc'] }, yarnRelease: yarnProvenance, packages: result };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Explicit manifest generation takes no arguments and writes proposed JSON to stdout');
  console.log(JSON.stringify(await generateNativeManifest(fileURLToPath(new URL('../', import.meta.url))), null, 2));
}
