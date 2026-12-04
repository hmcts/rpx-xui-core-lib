const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
test('vendored reporter verification rejects modified pristine bytes before using their file hashes', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-provenance-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const file of [
    'tests/reporters/vendor-odhin.py', 'tests/reporters/upstream-1.1.8.files.json',
    'tests/reporters/upstream-1.1.8.provenance.json',
    '.yarn/patches/odhin-reports-playwright-1.1.8-upstream.tgz',
    '.yarn/patches/odhin-reports-playwright-1.1.8-core.tgz',
    '.yarn/patches/odhin-reports-playwright-1.1.8-core-security.patch',
    '.yarn/patches/odhin-reports-playwright-npm-1.1.8-a445ed88b7.patch'
  ]) {
    fs.mkdirSync(path.dirname(path.join(fixture, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(fixture, file));
  }
  const pristine = path.join(fixture, '.yarn/patches/odhin-reports-playwright-1.1.8-upstream.tgz');
  const bytes = fs.readFileSync(pristine); bytes[bytes.length - 1] ^= 1; fs.writeFileSync(pristine, bytes);
  const result = spawnSync('python3', ['tests/reporters/vendor-odhin.py', '--verify', '.yarn/patches/odhin-reports-playwright-1.1.8-core.tgz'], { cwd: fixture, encoding: 'utf8' });
  assert.notEqual(result.status, 0, 'the modified pristine source must not be ignored');
  assert.match(result.stderr, /registry archive integrity mismatch/);
});
