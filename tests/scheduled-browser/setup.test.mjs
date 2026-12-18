import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { sourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';
import setup from './setup.mjs';

test('focused setup creates metadata and invalidates stale completion before validation or launch failure', async () => {
  const root = mkdtempSync(join(tmpdir(), 'core-matrix-setup-'));
  const previousRoot = process.cwd();
  const previousRepeat = process.env.CORE_MATRIX_REPEAT;
  const previousInvocation = process.env.CORE_MATRIX_INVOCATION_ID;
  let closed = false;
  const launch = mock.method(chromium, 'launch', async () => ({ browserType: () => chromium, version: () => 'synthetic-browser', close: async () => { closed = true; } }));
  try {
    writeFileSync(join(root, '.gitignore'), 'dist/\ntest-results/\n');
    writeFileSync(join(root, '.nvmrc'), `${process.versions.node}\n`);
    writeFileSync(join(root, 'source.ts'), 'export const fixture = true;\n');
    const git = args => execFileSync('/usr/bin/git', args, { cwd: root, stdio: 'ignore' });
    git(['init', '--quiet']); git(['add', '.']);
    git(['-c', 'user.name=Test fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'test: establish source fixture']);
    const snapshot = sourceSnapshot(root);
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, 'dist/core-build-source.json'), JSON.stringify({ mode: 'normal', sourceSnapshot: snapshot }));
    const output = join(root, 'test-results/scheduled-browser/chromium/functional/runtime.json');
    assert.equal(existsSync(output), false);
    process.chdir(root);
    process.env.CORE_MATRIX_REPEAT = '0';
    process.env.CORE_MATRIX_INVOCATION_ID = 'synthetic-output-test';
    await setup({ projects: [{ use: { browserName: 'chromium' } }] });
    const metadata = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(metadata.sourceSnapshot, snapshot);
    assert.equal(metadata.engine, 'chromium');
    assert.equal(metadata.browserVersion, 'synthetic-browser');
    assert.equal(metadata.matrixInvocationId, 'synthetic-output-test');
    assert.equal(metadata.node, process.version);
    assert.equal(closed, true);
    const verified = join(root, 'test-results/scheduled-browser/chromium/verified.json');
    const sibling = join(root, 'test-results/scheduled-browser/chromium/repeat/report.json');
    mkdirSync(join(root, 'test-results/scheduled-browser/chromium/repeat'), { recursive: true });
    writeFileSync(sibling, 'historical sibling report');
    const seedStale = () => {
      writeFileSync(verified, JSON.stringify({ completed: true }));
      writeFileSync(output, JSON.stringify({ stale: true }));
    };
    seedStale();
    writeFileSync(join(root, 'dist/core-build-source.json'), JSON.stringify({ mode: 'normal', sourceSnapshot: '0'.repeat(64) }));
    await assert.rejects(setup({ projects: [{ use: { browserName: 'chromium' } }] }), /Core build source is stale/);
    assert.equal(launch.mock.callCount(), 1, 'Source validation must fail before launching another browser');
    assert.equal(existsSync(verified), false, 'Stale completion must not survive source validation failure');
    assert.equal(existsSync(output), false, 'Old runtime metadata must not survive source validation failure');
    writeFileSync(join(root, 'dist/core-build-source.json'), JSON.stringify({ mode: 'normal', sourceSnapshot: snapshot }));
    seedStale();
    launch.mock.mockImplementation(async () => { throw new Error('synthetic launch failure'); });
    await assert.rejects(setup({ projects: [{ use: { browserName: 'chromium' } }] }), /synthetic launch failure/);
    assert.equal(existsSync(verified), false, 'Stale completion must not survive browser launch failure');
    assert.equal(existsSync(output), false, 'Old runtime metadata must not survive browser launch failure');
    assert.equal(readFileSync(sibling, 'utf8'), 'historical sibling report');
  } finally {
    process.chdir(previousRoot);
    if (previousRepeat === undefined) delete process.env.CORE_MATRIX_REPEAT; else process.env.CORE_MATRIX_REPEAT = previousRepeat;
    if (previousInvocation === undefined) delete process.env.CORE_MATRIX_INVOCATION_ID; else process.env.CORE_MATRIX_INVOCATION_ID = previousInvocation;
    mock.restoreAll();
    rmSync(root, { recursive: true, force: true });
  }
});
