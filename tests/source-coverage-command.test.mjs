import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runCoverageLayers } from '../scripts/run-source-coverage.mjs';

test('standalone source coverage writes its report before enforcing the Editor target', () => {
  const runner = readFileSync(fileURLToPath(new URL('../scripts/run-source-coverage.mjs', import.meta.url)), 'utf8');
  const report = runner.indexOf('writeSourceCoverageReport(root, identity)');
  const threshold = runner.indexOf('assertEditorCoverageTarget(summary.layers.editor.aggregate)');
  assert.ok(report >= 0 && threshold > report);
});

for (const result of [{ status: 1 }, { status: null, signal: 'SIGTERM' }, { error: new Error('Cannot start runner') }]) {
  test(`source coverage stops after ${result.error?.message ?? result.signal ?? 'a failed native suite'}`, async () => {
    const calls = [];
    await assert.rejects(() => runCoverageLayers('/fixture', (...args) => { calls.push(args); return result; }));
    assert.equal(calls.length, 1, 'later native suites must not run after a failure');
  });
}

test('source coverage runs both shared-output Angular suites sequentially after Node', async () => {
  const calls = [];
  await runCoverageLayers('/fixture', (command, args, options) => {
    assert.equal(command, process.execPath);
    assert.equal(options.cwd, '/fixture');
    assert.equal(options.env, process.env);
    calls.push(args);
    return { status: 0 };
  });
  assert.deepEqual(calls, [
    ['scripts/core-yarn.mjs', 'test:node:server'],
    ['scripts/run-vitest-contracts.mjs', 'i18n'],
    ['scripts/run-vitest-contracts.mjs', 'editor'],
  ]);
});
