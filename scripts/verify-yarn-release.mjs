import { resolveYarnPath } from './core-yarn.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Bootstrap must work before installing or executing any third-party package.
export function verifyYarnRelease(root, release) {
  assert.ok(release && release.file === '.yarn/releases/yarn-4.19.0.cjs' && release.package === '@yarnpkg/cli-dist'
    && release.version === '4.19.0' && release.sourceFile === 'bin/yarn.js'
    && release.tarball === 'https://registry.npmjs.org/@yarnpkg/cli-dist/-/cli-dist-4.19.0.tgz'
    && /^sha512-[A-Za-z0-9+/]{86}==$/.test(release.integrity) && /^[a-f0-9]{128}$/.test(release.sha512),
  'Official Yarn release integrity provenance is required');
  const file = resolve(root, release.file);
  assert.ok(lstatSync(file).isFile(), 'Yarn release must be a regular file');
  assert.equal(createHash('sha512').update(readFileSync(file)).digest('hex'), release.sha512, 'Native patch provenance Yarn release changed');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Yarn release verification takes no arguments');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const release = JSON.parse(readFileSync(resolve(root, 'tests/native-dependency-integrity.json'), 'utf8')).yarnRelease;
  verifyYarnRelease(root, release);
  assert.equal(resolveYarnPath(root), resolve(root, release.file), 'Configured Yarn release differs from verified release');
  console.log('Official Yarn release bytes verified');
}
