import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sourceSnapshot } from '../scripts/evidence-source-snapshot.mjs';
import { verifyHostIdentity } from './evidence-host/setup.mjs';

const expected = { invocationId: 'synthetic-unique-invocation', sourceSha: 'source', sourceSnapshot: 'snapshot' };
test('canonical browser configurations isolate gallery and cache host ports', () => {
  const paths = ['browser', 'cache-upgrade', 'visual'].map(lane => new URL('./' + lane + '/playwright.config.mjs', import.meta.url).href);
  const probe = [
    'const [gallery, cache, visual] = await Promise.all(process.argv.slice(1).map(path => import(path).then(module => module.default)));',
    'console.log(JSON.stringify({',
    '  gallery: [gallery.use.baseURL, gallery.webServer.url],',
    '  cache: [cache.use.baseURL, cache.webServer.url, cache.webServer.env?.CORE_HOST_PORT || process.env.CORE_HOST_PORT || "4414"],',
    '  visual: [visual.use.baseURL, visual.webServer.url, visual.webServer.command.split(" ").at(-1)],',
    '}));',
  ].join('\n');
  for (const { overrides, galleryPort, cachePort } of [
    { overrides: {}, galleryPort: '4307', cachePort: '4414' },
    { overrides: { CORE_HOST_PORT: '4537', CORE_CACHE_PORT: '4544' }, galleryPort: '4537', cachePort: '4544' },
  ]) {
    const actual = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', probe, ...paths], {
      env: { ...process.env, CORE_HOST_PORT: '', CORE_CACHE_PORT: '', ...overrides },
      encoding: 'utf8',
    }));
    const gallery = 'http://127.0.0.1:' + galleryPort;
    const cache = 'http://127.0.0.1:' + cachePort;
    assert.deepEqual(actual, {
      gallery: [gallery, gallery],
      cache: [cache, cache + '/?app=legacy', cachePort],
      visual: [gallery, gallery, galleryPort],
    });
  }
});

test('requires matching invocation and source from the actual responding host', async t => {
  let current = expected;
  const server = createServer((_request, response) => response.end(JSON.stringify(current)));
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test server address');
  const base = `http://127.0.0.1:${address.port}`;
  await verifyHostIdentity(base, expected);
  current = { ...expected, invocationId: 'different-checkout' };
  await assert.rejects(verifyHostIdentity(base, expected), /identity mismatch/);
  current = { ...expected, sourceSnapshot: 'different-source' };
  await assert.rejects(verifyHostIdentity(base, expected), /identity mismatch/);
});

test('an unrelated SPA returning 200 cannot pass host identity', async t => {
  const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Other app</title>'));
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test server address');
  await assert.rejects(verifyHostIdentity(`http://127.0.0.1:${address.port}`, expected));
});

test('the supervised gallery serves the verified Core build with its fixture and identity proxy', t => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'core-gallery-host-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd });
  for (const dir of ['scripts', 'apps', 'node_modules/@angular/cli/bin', 'dist', 'test-results/lane-provenance']) {
    mkdirSync(join(cwd, dir), { recursive: true });
  }
  writeFileSync(join(cwd, '.gitignore'), 'dist/\ntest-results/\n.angular/\nnode_modules/\n');
  symlinkSync(fileURLToPath(new URL('../apps/test-host', import.meta.url)), join(cwd, 'apps/test-host'), 'dir');
  writeFileSync(join(cwd, 'scripts/dev.mjs'), "console.log('developer watcher');");
  writeFileSync(join(cwd, 'node_modules/@angular/cli/bin/ng.js'), `
    (async () => {
      const args = process.argv.slice(2);
      if (!args.includes('--proxy-config')) { console.log(JSON.stringify({ args })); return; }
      const proxy = (await import(args[args.indexOf('--proxy-config') + 1])).default;
      const route = '/__core-evidence/' + process.env.CORE_EVIDENCE_RUN_ID;
      const response = await fetch(proxy[route].target + route);
      console.log(JSON.stringify({ args, routes: Object.keys(proxy), identity: await response.json() }));
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `);
  const identity = { ...expected, sourceSnapshot: sourceSnapshot(cwd) };
  const run = join(cwd, 'test-results/lane-provenance/run.json');
  writeFileSync(run, JSON.stringify(identity));
  writeFileSync(join(cwd, 'dist/core-build-source.json'), JSON.stringify({ mode: 'normal', sourceSnapshot: identity.sourceSnapshot }));
  const launch = (id = identity.invocationId, port = '4490') => spawnSync(process.execPath, [fileURLToPath(new URL('./evidence-host/start.mjs', import.meta.url)), 'gallery'], {
    cwd, env: { ...process.env, CORE_EVIDENCE_RUN_ID: id, CORE_HOST_PORT: port }, encoding: 'utf8', timeout: 10000,
  });
  const result = launch();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /developer watcher/);
  const { args, routes, identity: servedIdentity } = JSON.parse(result.stdout);
  const proxy = join(cwd, '.angular/evidence-proxy', identity.invocationId + '-gallery.mjs');
  assert.deepEqual(args, ['serve', 'test-host', '--port', '4490', '--proxy-config', proxy]);
  assert.deepEqual(servedIdentity, identity);
  for (const route of ['/translations', '/search-filters-fixture', '/create-case-filters-fixture']) assert.ok(routes.includes(route));
  assert.equal(existsSync(proxy), false);

  for (const port of ['--host=0.0.0.0', '0', '65536', '12.3']) {
    const invalid = launch(identity.invocationId, port);
    assert.equal(invalid.status, 1, port);
    assert.match(invalid.stderr, /Invalid port/);
    assert.equal(invalid.stdout, '');
  }

  writeFileSync(run, JSON.stringify({ ...identity, sourceSnapshot: 'different-run-snapshot' }));
  const mismatch = launch();
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /gallery.*snapshot/i);
  writeFileSync(run, JSON.stringify(identity));
  writeFileSync(join(cwd, 'source-changed'), 'stale');
  const stale = launch();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /Core build source is stale/);
  const focused = launch('');
  assert.equal(focused.status, 0, focused.stderr);
  assert.match(focused.stdout, /developer watcher/);
  const built = spawnSync(process.execPath, [fileURLToPath(new URL('./evidence-host/start.mjs', import.meta.url)), 'gallery'], {
    cwd, env: { ...process.env, CORE_EVIDENCE_RUN_ID: undefined, CORE_USE_BUILT_HOST: 'true', CORE_HOST_PORT: '4491' }, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).args, ['serve', 'test-host', '--port', '4491']);
  rmSync(join(cwd, 'dist/core-build-source.json'));
  const missing = spawnSync(process.execPath, [fileURLToPath(new URL('./evidence-host/start.mjs', import.meta.url)), 'gallery'], {
    cwd, env: { ...process.env, CORE_EVIDENCE_RUN_ID: undefined, CORE_USE_BUILT_HOST: 'true' }, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /completed Core build/i);
});
