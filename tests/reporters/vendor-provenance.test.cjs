const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
test('vendored reporter rejects verification and output paths outside approved roots', () => {
  const script = path.join(__dirname, 'vendor-odhin.py');
  const externalOutput = `/etc/odhin-output-${process.pid}.tgz`;
  const verifyLink = path.join(root, `odhin-verify-${process.pid}`);
  const outputLink = path.join(os.tmpdir(), `odhin-output-${process.pid}`);
  try {
    fs.symlinkSync('/etc/passwd', verifyLink);
    fs.symlinkSync(externalOutput, outputLink);
    for (const { args, pattern } of [
      { args: ['--verify', '/etc/passwd'], pattern: /Verification archive must be a regular file inside the repository/ },
      { args: ['--verify', verifyLink], pattern: /Verification archive must be a regular file inside the repository/ },
      { args: ['--source', '.', '--output', externalOutput], pattern: /Output path must be inside the temporary directory/ },
      { args: ['--source', '.', '--output', outputLink], pattern: /Output archive cannot replace a symbolic link/ },
    ]) {
      const result = spawnSync('python3', [script, ...args], { cwd: root, encoding: 'utf8' });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, pattern);
    }
    assert.equal(fs.existsSync(externalOutput), false);
  } finally {
    fs.rmSync(verifyLink, { force: true });
    fs.rmSync(outputLink, { force: true });
  }
});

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

test('vendored reporter rejects archive paths outside its trusted input and output roots', () => {
  const verify = spawnSync('python3', ['tests/reporters/vendor-odhin.py', '--verify', '/etc/passwd'], { cwd: root, encoding: 'utf8' });
  assert.notEqual(verify.status, 0);
  assert.match(verify.stderr, /Verification archive must be a regular file inside the repository/);

  const output = spawnSync('python3', ['tests/reporters/vendor-odhin.py', '--source', '/missing-source', '--output', path.join(root, '.git/config')], { cwd: root, encoding: 'utf8' });
  assert.notEqual(output.status, 0);
  assert.match(output.stderr, /Output path must be inside the temporary directory/);
});

test('vendored reporter accepts its documented private mktemp output directory', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-private-output-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const output = path.join(fixture, 'odhin-core.tgz');
  const result = spawnSync('python3', ['-c', "import importlib.util, sys; sys.dont_write_bytecode = True; from pathlib import Path; s=importlib.util.spec_from_file_location('vendor', 'tests/reporters/vendor-odhin.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.resolve_output_path(sys.argv[1]))", output], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), path.join(fs.realpathSync(fixture), 'odhin-core.tgz'));
});

test('vendored reporter rejects output directly inside a public temporary directory', () => {
  const result = spawnSync('python3', ['-c', "import importlib.util, sys; sys.dont_write_bytecode = True; s=importlib.util.spec_from_file_location('vendor', 'tests/reporters/vendor-odhin.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); m.resolve_output_path('/tmp/odhin-core.tgz')"], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Output directory must not be group- or world-writable/);
});

test('vendored reporter rejects an output inside the repository even when it is under the temp root', () => {
  const result = spawnSync('python3', ['-c', [
    'import importlib.util, sys',
    'sys.dont_write_bytecode = True',
    'from pathlib import Path',
    "s=importlib.util.spec_from_file_location('vendor', 'tests/reporters/vendor-odhin.py')",
    'm=importlib.util.module_from_spec(s); s.loader.exec_module(m)',
    'm.tempfile.gettempdir = lambda: str(Path.cwd().parent.parent)',
    'try: m.resolve_output_path(str(Path.cwd() / ".git/config"))',
    'except ValueError as error: assert "temporary directory" in str(error)',
    'else: raise AssertionError("repository output accepted beneath simulated temp root")',
  ].join('\n')], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('vendored reporter refuses a symbolic-link output target', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-output-link-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const target = path.join(fixture, 'target.tgz');
  const output = path.join(fixture, 'output.tgz');
  fs.writeFileSync(target, 'untouched');
  fs.symlinkSync(target, output);

  const result = spawnSync('python3', ['tests/reporters/vendor-odhin.py', '--source', '/missing-source', '--output', output], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Output archive cannot replace a symbolic link/);
  assert.equal(fs.readFileSync(target, 'utf8'), 'untouched');
});

test('vendored reporter generates its deterministic archive inside the temporary directory', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-output-valid-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const source = path.join(fixture, 'package');
  const upstream = path.join(root, '.yarn/patches/odhin-reports-playwright-1.1.8-upstream.tgz');
  const unpack = spawnSync('python3', ['-c', [
    'import sys, tarfile',
    'from pathlib import Path',
    'archive, destination = Path(sys.argv[1]), Path(sys.argv[2])',
    'with tarfile.open(archive) as tar:',
    ' for member in tar:',
    '  parts = Path(member.name).parts',
    '  if not member.isfile() or not parts or parts[0] != "package" or ".." in parts: raise ValueError("unsafe pinned fixture")',
    '  target = destination.joinpath(*parts[1:])',
    '  target.parent.mkdir(parents=True, exist_ok=True)',
    '  target.write_bytes(tar.extractfile(member).read())',
  ].join('\n'), upstream, source], { encoding: 'utf8' });
  assert.equal(unpack.status, 0, unpack.stdout + unpack.stderr);

  const output = path.join(fixture, 'core.tgz');
  const generated = spawnSync('python3', ['tests/reporters/vendor-odhin.py', '--source', source, '--output', output], { cwd: root, encoding: 'utf8' });
  assert.equal(generated.status, 0, generated.stdout + generated.stderr);
  const bytes = fs.readFileSync(output);
  assert.deepEqual(bytes, fs.readFileSync(path.join(root, '.yarn/patches/odhin-reports-playwright-1.1.8-core.tgz')));
  const digest = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  assert.equal(generated.stdout.trim(), digest);
});

test('vendored reporter atomically replaces an archive without modifying an existing hardlink', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'odhin-output-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const output = path.join(fixture, 'output.tgz');
  const hardlink = path.join(fixture, 'hardlink.tgz');
  fs.writeFileSync(output, 'original');
  fs.linkSync(output, hardlink);

  const write = spawnSync('python3', ['-c', [
    'import runpy, sys',
    'from pathlib import Path',
    'runpy.run_path(sys.argv[1])["write_output"](Path(sys.argv[2]), b"replacement")',
  ].join('; '), path.join(root, 'tests/reporters/vendor-odhin.py'), output], { encoding: 'utf8' });
  assert.equal(write.status, 0, write.stdout + write.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), 'replacement');
  assert.equal(fs.readFileSync(hardlink, 'utf8'), 'original');
});
