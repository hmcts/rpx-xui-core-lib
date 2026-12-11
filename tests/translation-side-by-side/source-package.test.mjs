import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const fixture = join(root, 'tests/translation-side-by-side');

test('legacy package archive is the integrity-pinned build from the selected source revision', async () => {
  const provenance = JSON.parse(await readFile(join(fixture, 'legacy-package.json'), 'utf8'));
  const archive = await readFile(join(fixture, provenance.package.archive));

  assert.equal(provenance.source.commit, '674b66f3ee9f486e78e85f3463a5ffa9ba7b8549');
  assert.equal(createHash('sha256').update(archive).digest('hex'), provenance.package.sha256);
  assert.equal(`sha512-${createHash('sha512').update(archive).digest('base64')}`, provenance.package.integrity);

  const manifest = JSON.parse(execFileSync('tar', ['-xOzf', join(fixture, provenance.package.archive), 'package/package.json'], { encoding: 'utf8' }));
  assert.equal(manifest.name, 'rpx-xui-translation');
  assert.equal(manifest.version, '1.2.19');
  assert.equal(manifest.exports['.'].default, './fesm2022/rpx-xui-translation.mjs');
});
