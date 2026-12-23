import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { on, once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./start.mjs', import.meta.url));
test('rejects an invalid port before deleting existing editor evidence', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'editor-invalid-port-'));
  try {
    mkdirSync(join(cwd, 'test-results/editor'), { recursive: true });
    const reports = ['vitest.json', 'driver.json'].map(name => join(cwd, 'test-results/editor', name));
    for (const port of ['', '0', '65536', '4315x', '-1', '--help', '1e3', '0x10']) {
      for (const report of reports) writeFileSync(report, 'retained evidence');
      const result = spawnSync(process.execPath, [script, port], { cwd, encoding: 'utf8' });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /invalid port/i);
      for (const report of reports) assert.equal(readFileSync(report, 'utf8'), 'retained evidence');
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

function editorWorkspace(t, build) {
  const cwd = mkdtempSync(join(tmpdir(), 'editor-host-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const cli = join(cwd, 'node_modules/@angular/cli/bin');
  mkdirSync(cli, { recursive: true });
  mkdirSync(join(cwd, 'test-results/editor'), { recursive: true });
  writeFileSync(join(cli, 'ng.js'), build);
  return cwd;
}

test('serves the completed JIT build on IPv4 with file MIME types and real 404 responses', async (t) => {
  const cwd = editorWorkspace(t, `
const { existsSync, mkdirSync, writeFileSync } = require('node:fs');
writeFileSync('arguments.json', JSON.stringify(process.argv.slice(2)));
console.log('Building editor fixture');
const timer = setInterval(() => {
  if (!existsSync('finish-build')) return;
  mkdirSync('dist/editor-tests/browser/assets', { recursive: true });
  writeFileSync('dist/editor-tests/browser/index.html', '<title>Built Editor</title>');
  writeFileSync('dist/editor-tests/browser/assets/worker.mjs', 'export {};');
  writeFileSync('dist/editor-tests/browser/assets/case.pdf', 'PDF fixture');
  clearInterval(timer);
}, 10);
`);
  const reports = ['vitest.json', 'driver.json', 'driver-junit.xml'];
  for (const report of reports) writeFileSync(join(cwd, 'test-results/editor', report), 'previous evidence');

  const reservation = createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = /** @type {import('node:net').AddressInfo} */ (reservation.address());
  const closed = once(reservation, 'close');
  reservation.close();
  await closed;

  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [script, String(port)], { cwd, stdio: ['ignore', 'pipe', 'inherit'] });
  const finished = once(child, 'close');
  const stdout = createInterface({ input: child.stdout });
  const lines = on(stdout, 'line', { signal: AbortSignal.timeout(8_000) });
  const request = (path, options = {}) => fetch(`${baseUrl}${path}`, { signal: AbortSignal.timeout(2_000), ...options });
  try {
    assert.deepEqual((await lines.next()).value, ['Building editor fixture']);
    assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'arguments.json'), 'utf8')), ['build', 'editor-tests']);
    await assert.rejects(request('/'));
    assert.equal(readFileSync(join(cwd, 'test-results/editor/vitest.json'), 'utf8'), 'previous evidence');
    for (const report of reports.slice(1)) assert.equal(existsSync(join(cwd, 'test-results/editor', report)), false);

    writeFileSync(join(cwd, 'finish-build'), '');
    assert.deepEqual((await lines.next()).value, [`Editor browser host listening on ${baseUrl}`]);
    for (const [path, mime, body] of [
      ['/?file-view-read&case-file=move-conflict', 'text/html', '<title>Built Editor</title>'],
      ['/assets/worker.mjs?version=1', 'text/javascript', 'export {};'],
      ['/assets/case.pdf', 'application/pdf', 'PDF fixture']
    ]) {
      const response = await request(path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), mime);
      assert.equal(await response.text(), body);
    }

    const head = await request('/assets/case.pdf', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String('PDF fixture'.length));
    assert.equal(await head.text(), '');

    symlinkSync(join(cwd, 'arguments.json'), join(cwd, 'dist/editor-tests/browser/escaped.json'));
    for (const path of ['/missing-chunk.js', '/assets/', '/escaped.json', '/%2f..%2f..%2f..%2farguments.json']) {
      assert.equal((await request(path)).status, 404);
    }
  } finally {
    await lines.return();
    stdout.close();
    child.kill('SIGTERM');
    await finished;
  }
});

test('exits with the failing build status even when a stale Editor build exists', (t) => {
  const cwd = editorWorkspace(t, 'process.exitCode = 17;\n');
  const output = join(cwd, 'dist/editor-tests/browser');
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'index.html'), 'stale build');

  const result = spawnSync(process.execPath, [script, '04315'], { cwd, encoding: 'utf8', timeout: 5_000 });
  assert.equal(result.status, 17, result.stderr);
  assert.doesNotMatch(result.stdout, /Editor browser host listening/);
});
