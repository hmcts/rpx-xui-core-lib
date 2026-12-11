import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const fixture = join(root, 'tests/translation-side-by-side');

test('legacy fixture pins package identity, embedded runtime sources, and the source MIT notice', async () => {
  const provenance = JSON.parse(await readFile(join(fixture, 'legacy-package.json'), 'utf8'));
  const archivePath = join(fixture, provenance.package.archive);
  const archive = await readFile(archivePath);
  const sha256 = value => createHash('sha256').update(value).digest('hex');

  assert.equal(provenance.source.commit, '674b66f3ee9f486e78e85f3463a5ffa9ba7b8549');
  assert.equal(sha256(archive), provenance.package.sha256);
  assert.equal(`sha512-${createHash('sha512').update(archive).digest('base64')}`, provenance.package.integrity);

  const manifest = JSON.parse(execFileSync('tar', ['-xOzf', archivePath, 'package/package.json'], { encoding: 'utf8' }));
  assert.equal(manifest.name, 'rpx-xui-translation');
  assert.equal(manifest.version, '1.2.19');
  assert.equal(manifest.exports['.'].default, './fesm2022/rpx-xui-translation.mjs');

  const licensePath = provenance.license.archivePath;
  assert.equal(provenance.license.sourcePath, 'LICENCE');
  assert.equal(provenance.license.sha256, '2dfcf3934777a2c65fe3e19907ea91cdfacb28fca5d811bdd2032d82f958a460');
  const license = execFileSync('tar', ['-xOzf', archivePath, `package/${licensePath}`]);
  assert.equal(sha256(license), provenance.license.sha256);

  const sourceMap = JSON.parse(execFileSync('tar', [
    '-xOzf', archivePath, 'package/fesm2022/rpx-xui-translation.mjs.map'
  ], { encoding: 'utf8' }));
  for (const [sourcePath, expectedHash] of Object.entries(provenance.runtimeSourceFiles)) {
    const sourceIndex = sourceMap.sources.findIndex(path => path.replace(/^(?:\.\.\/)+/, '') === sourcePath);
    assert.notEqual(sourceIndex, -1, `Runtime source ${sourcePath} must be represented in the package source map`);
    assert.equal(typeof sourceMap.sourcesContent?.[sourceIndex], 'string', `Runtime source ${sourcePath} must have embedded source content`);
    assert.equal(sha256(sourceMap.sourcesContent[sourceIndex]), expectedHash, `Embedded runtime source ${sourcePath} must match its pinned hash`);
  }
});
