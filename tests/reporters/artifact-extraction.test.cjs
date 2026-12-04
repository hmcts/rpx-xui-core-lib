const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const script = path.join(__dirname, '../../scripts/extract-odhin-artifact.py');

function makeZip(root, entries) {
  const archive = path.join(root, 'report.zip');
  const create = `import json,sys,zipfile
for row in json.load(sys.stdin):
  info=zipfile.ZipInfo(row['name'])
  info.create_system=3
  info.external_attr=(row.get('mode',0o100644) << 16)
  with zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED) as z: z.writestr(info, row['data'])
`;
  fs.writeFileSync(archive, Buffer.alloc(0));
  const result = spawnSync('python3', ['-c', create, archive], { input: JSON.stringify(entries), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return archive;
}

function extract(archive, destination, maxBytes = 1024) {
  fs.mkdirSync(destination, { recursive: true });
  return spawnSync('python3', [script, archive, destination, String(maxBytes)], { encoding: 'utf8' });
}

test('extracts a small regular report archive into the requested directory', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-extract-safe-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const archive = makeZip(root, [{ name: 'browser/index.html', data: 'report' }]);
  const destination = path.join(root, 'out');
  const result = extract(archive, destination);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(destination, 'browser/index.html'), 'utf8'), 'report');
});

test('rejects path traversal before writing outside the report directory', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-extract-traversal-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const archive = makeZip(root, [{ name: '../escape.txt', data: 'outside' }]);
  const destination = path.join(root, 'out');
  const result = extract(archive, destination);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unsafe archive path/);
  assert.equal(fs.existsSync(path.join(root, 'escape.txt')), false);
});

test('rejects symlink entries and archives whose expanded bytes exceed the limit', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-extract-bounds-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const symlinkArchive = makeZip(root, [{ name: 'browser/link', data: '../outside', mode: 0o120777 }]);
  const symlinkResult = extract(symlinkArchive, path.join(root, 'symlink-out'));
  assert.notEqual(symlinkResult.status, 0);
  assert.match(symlinkResult.stderr, /symlink/);
  const oversized = makeZip(root, [{ name: 'browser/large.txt', data: 'x'.repeat(1024) }]);
  const result = extract(oversized, path.join(root, 'large-out'), 100);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /expanded size limit/);
  assert.equal(fs.existsSync(path.join(root, 'large-out/browser/large.txt')), false);
});
