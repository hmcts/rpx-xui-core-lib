import browserIdentity from '../../scripts/browser-contract-identity.cjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { test } from 'node:test';
import { ciWorkerCount } from './worker-count.mjs';

async function loadConfig(mode) {
  const configUrl = new URL('./playwright.config.mjs', import.meta.url);
  configUrl.searchParams.set('mode', mode);
  return import(configUrl.href);
}

async function loadEditorConfig(mode) {
  const configUrl = new URL('../editor/playwright.config.mjs', import.meta.url);
  configUrl.searchParams.set('mode', mode);
  return import(configUrl.href);
}

test('browser suite keeps Playwright defaults locally and scales CI workers to available CPUs', async () => {
  const previousCI = process.env.CI;
  const previousWorkers = process.env.PLAYWRIGHT_WORKERS;
  try {
    delete process.env.CI;
    delete process.env.PLAYWRIGHT_WORKERS;
    const localConfig = (await loadConfig('local')).default;
    assert.equal(localConfig.workers, undefined);

    process.env.CI = 'true';
    const ciConfig = (await loadConfig('ci')).default;
    assert.equal(ciConfig.workers, ciWorkerCount(availableParallelism()));

    const editorConfig = (await loadEditorConfig('ci')).default;
    assert.equal(editorConfig.workers, ciWorkerCount(availableParallelism()));
  } finally {
    if (previousCI === undefined) delete process.env.CI;
    else process.env.CI = previousCI;
    if (previousWorkers === undefined) delete process.env.PLAYWRIGHT_WORKERS;
    else process.env.PLAYWRIGHT_WORKERS = previousWorkers;
  }
});

test('CI worker count reserves one CPU and respects its bounds', () => {
  assert.equal(ciWorkerCount(1), 1);
  assert.equal(ciWorkerCount(2), 1);
  assert.equal(ciWorkerCount(4), 3);
  assert.equal(ciWorkerCount(8), 6);
  assert.equal(ciWorkerCount(32), 6);
});

test('an explicit Playwright worker count is honored and invalid values fail fast', async () => {
  const previousWorkers = process.env.PLAYWRIGHT_WORKERS;
  const previousCI = process.env.CI;
  try {
    delete process.env.CI;
    process.env.PLAYWRIGHT_WORKERS = '8';
    assert.equal((await loadConfig('eight-workers')).default.workers, 8);

    process.env.PLAYWRIGHT_WORKERS = '0';
    await assert.rejects(loadConfig('invalid-workers'), /PLAYWRIGHT_WORKERS must be a positive integer/);
  } finally {
    if (previousWorkers === undefined) delete process.env.PLAYWRIGHT_WORKERS;
    else process.env.PLAYWRIGHT_WORKERS = previousWorkers;
    if (previousCI === undefined) delete process.env.CI;
    else process.env.CI = previousCI;
  }
});


test('main and focused visual discovery select only their actual registered browser contracts', () => {
  assert.notEqual(process.env.CORE_DISCOVERY_PROBE_CHILD, '1', 'Native discovery control must not be collected as a browser test');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const required = JSON.parse(readFileSync(new URL('../contracts.json', import.meta.url), 'utf8')).browser.required;
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, CORE_DISCOVERY_PROBE_CHILD: '1' };
  delete env.NODE_TEST_CONTEXT;
  for (const lane of ['browser', 'visual']) {
    const result = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '-c', `tests/${lane}/playwright.config.mjs`, '--list', '--reporter=json'], { cwd: root, env, encoding: 'utf8', timeout: 30_000 });
    assert.equal(result.status, 0, result.stderr);
    const declaration = JSON.parse(result.stdout);
    const context = browserIdentity.browserContext(declaration.config, lane);
    const actual = [];
    const visit = suites => {
      for (const suite of suites) {
        for (const spec of suite.specs ?? []) {
          assert.ok(lane === 'visual' ? spec.file === 'input.visual.spec.mjs' : spec.file.startsWith('browser/') || spec.file === 'visual/input.visual.spec.mjs', `Unexpected discovery scope: ${spec.file}`);
          for (const project of spec.tests) actual.push(JSON.stringify([project.projectName, spec.title, browserIdentity.browserFile(spec.file, context)]));
        }
        visit(suite.suites ?? []);
      }
    };
    visit(declaration.suites);
    const expected = required.filter(item => lane === 'browser' || item.feature === 'input-visual').map(item => JSON.stringify([item.projectName, item.title, item.file]));
    assert.equal(new Set(actual).size, actual.length, 'Duplicate actual browser contract');
    actual.sort();
    expected.sort();
    assert.deepEqual(actual, expected);
  }
});
