import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import semver from 'semver';

const manifest = 'package/package.json';

/** @param {Buffer} bytes @param {string} flag @param {...string} members */
function inspectArchive(bytes, flag, ...members) {
  return spawnSync('/usr/bin/tar', [flag, '-', ...members], {
    input: bytes, encoding: 'utf8', maxBuffer: 1024 * 1024, timeout: 15_000,
    env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' }
  });
}

/** @param {string} expectedPath */
function readExpectedPackages(expectedPath) {
  const expected = JSON.parse(readFileSync(expectedPath, 'utf8'));
  if (expected?.schemaVersion !== 1 || !Array.isArray(expected.packages) || !expected.packages.length) {
    throw new Error('Expected a nonempty package list with schemaVersion 1');
  }
  const packages = new Map();
  const names = new Set();
  for (const entry of expected.packages) {
    const { name, version, sha256 } = entry ?? {};
    if (typeof name !== 'string' || !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name)
      || typeof version !== 'string' || !/^\d/.test(version) || version !== version.trim() || !semver.valid(version)
      || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new Error('Expected an exact package name, version and SHA-256 for every release-set member');
    }
    if (names.has(name)) throw new Error(`Duplicate expected package name: ${name}`);
    if (packages.has(sha256)) throw new Error(`Duplicate expected SHA-256: ${sha256}`);
    names.add(name);
    packages.set(sha256, { name, version, sha256 });
  }

  return packages;
}

/** @param {Buffer} bytes @param {string} path */
export function readArchiveMetadata(bytes, path) {
  const listing = inspectArchive(bytes, '-tzf');
  const manifests = listing.stdout.split('\n').filter(file => posix.normalize(file) === manifest);
  const metadataEntry = inspectArchive(bytes, '-tvzf', manifest);
  if (listing.status !== 0 || manifests.length !== 1 || manifests[0] !== manifest
    || metadataEntry.status !== 0 || !metadataEntry.stdout.startsWith('-')) {
    throw new Error(`Archive must contain exactly one regular ${manifest}: ${path}`);
  }
  const extracted = inspectArchive(bytes, '-xOzf', manifest);
  if (extracted.status !== 0) throw new Error(`Cannot read ${manifest}: ${path}`);
  return JSON.parse(extracted.stdout);
}

/** @param {string} expectedPath @param {string[]} archives */
function checkReleaseSet(expectedPath, archives) {
  const packages = readExpectedPackages(expectedPath);
  const verified = new Set();
  for (const path of archives) {
    const bytes = readFileSync(path);
    const member = packages.get(createHash('sha256').update(bytes).digest('hex'));
    if (!member) throw new Error(`Unexpected archive SHA-256: ${path}`);
    if (verified.has(member.name)) throw new Error(`Duplicate archive for ${member.name}`);

    const metadata = readArchiveMetadata(bytes, path);
    if (metadata?.name !== member.name || metadata?.version !== member.version) {
      throw new Error(`Package identity differs from the expected name and version: ${member.name}@${member.version}`);
    }
    verified.add(member.name);
  }

  for (const { name } of packages.values()) {
    if (!verified.has(name)) throw new Error(`Missing archive for ${name}`);
  }
  return { scope: 'offline-rehearsal', packages: [...packages.values()] };
}

if (import.meta.main) {
  try {
    const [expectedPath, ...archives] = process.argv.slice(2);
    if (!expectedPath) throw new Error('Usage: node scripts/check-release-set.mjs EXPECTED.json [ARCHIVE.tgz ...]');
    console.log(JSON.stringify(checkReleaseSet(expectedPath, archives), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
