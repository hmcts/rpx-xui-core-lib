import test from 'node:test';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import assert from 'node:assert/strict';
import { requiredJourneys, requiredTitles, repeatedTitles, selectEngineOutput, visualTitles, verifyMatrixReport } from './contracts.mjs';
const titles = ['real first', 'real second'];
const journeys = titles.map(title => ({ title, file: 'tests/browser/fixture.spec.mjs' }));
function report(engine = 'firefox', repeated = false) {
  return {
    config: { configFile: '/ci/source/tests/scheduled-browser/playwright.config.mjs', rootDir: '/ci/source/tests/browser', projects: [{ name: engine, metadata: { browserName: engine }, repeatEach: repeated ? 5 : 1, retries: 0 }] },
    errors: [], suites: [{ specs: titles.map(title => ({ title, file: 'fixture.spec.mjs',
      tests: Array.from({ length: repeated ? 5 : 1 }, () => ({ projectName: engine, expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed', retry: 0 }] })) })) }],
  };
}
test('matrix inventory excludes precisely reviewed Chromium visual contracts and preserves Welsh journeys', () => {
  const contracts = { browser: { required: [...titles, ...visualTitles, ...repeatedTitles].map(title => ({ projectName: 'chromium', title, file: 'tests/browser/fixture.spec.mjs' })) } };
  assert.deepEqual(requiredTitles(contracts), [...titles, ...repeatedTitles]);
  assert.deepEqual(requiredTitles(contracts, true), repeatedTitles);
  assert.deepEqual(requiredJourneys(contracts, true), repeatedTitles.map(title => ({ title, file: 'tests/browser/fixture.spec.mjs' })));
  contracts.browser.required.pop();
  assert.throws(() => requiredTitles(contracts), /Missing upstream browser contract/);
});
test('all three engines require complete first-attempt functional and repeated outcomes', () => {
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    assert.equal(verifyMatrixReport(report(engine), engine, journeys).executions, 2);
    assert.equal(verifyMatrixReport(report(engine, true), engine, journeys, { repeated: true }).executions, 10);
  }
});
test('scheduled engine selection returns only canonical output-directory names', () => {
  const root = '/ci/source';
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    assert.deepEqual(selectEngineOutput(engine, root), {
      engine,
      directory: `/ci/source/test-results/scheduled-browser/${engine}`
    });
  }
  for (const value of ['../outside', 'chromium/../../outside', '', 'constructor', '__proto__']) {
    assert.throws(() => selectEngineOutput(value, root), /engine/i);
  }
});
test('discovery accepts unexecuted results but requires the complete inventory', () => {
  const data = report();
  for (const spec of data.suites[0].specs) spec.tests[0].results = [];
  assert.equal(verifyMatrixReport(data, 'firefox', journeys, { discovery: true }).uniqueContracts, 2);
  assert.throws(() => verifyMatrixReport(data, 'firefox', journeys), /Retried/);
});
const invalid = [
  { name: 'empty discovery', change: data => { data.suites = []; }, error: /Missing or duplicate/ },
  { name: 'missing contract', change: data => { data.suites[0].specs.pop(); }, error: /Missing or duplicate/ },
  { name: 'duplicate contract', change: data => { data.suites[0].specs.push(data.suites[0].specs[0]); }, error: /Missing or duplicate/ },
  { name: 'filtered substitution', change: data => { data.suites[0].specs[0].title = 'unlisted'; }, error: /Unexpected scheduled/ },
  { name: 'wrong project', change: data => { data.config.projects[0].name = 'chromium'; }, error: /Wrong matrix project/ },
  { name: 'wrong engine', change: data => { data.config.projects[0].metadata.browserName = 'chromium'; }, error: /Wrong matrix engine/ },
  { name: 'skip', change: data => { data.suites[0].specs[0].tests[0].expectedStatus = 'skipped'; }, error: /Skipped/ },
  { name: 'expected failure', change: data => { data.suites[0].specs[0].tests[0].expectedStatus = 'failed'; }, error: /Skipped/ },
  { name: 'flaky retry', change: data => { data.suites[0].specs[0].tests[0].status = 'flaky'; }, error: /Failed or flaky/ },
  { name: 'failure', change: data => { data.suites[0].specs[0].tests[0].results[0].status = 'failed'; }, error: /Non-passing/ },
  { name: 'hidden retry', change: data => { data.suites[0].specs[0].tests[0].results[0].retry = 1; }, error: /Retried/ },
  { name: 'global failure', change: data => { data.errors.push({ message: 'host failed' }); }, error: /Global scheduled/ },
];
for (const entry of invalid) test(`rejects ${entry.name} rather than issuing passing matrix evidence`, () => {
  const data = report(); entry.change(data);
  assert.throws(() => verifyMatrixReport(data, 'firefox', journeys), entry.error);
});
test('repeated race pack rejects four of five executions and duplicate replacement', () => {
  const data = report('webkit', true);
  data.suites[0].specs[0].tests.pop();
  assert.throws(() => verifyMatrixReport(data, 'webkit', journeys, { repeated: true }), /Missing or duplicate/);
  assert.throws(() => verifyMatrixReport(report(), 'firefox', []), /Empty or duplicate/);
});

test('manual selected-branch assurance cannot silently skip all jobs or widen publication permissions', () => {
  const workflow = load(readFileSync(new URL('../../.github/workflows/scheduled-assurance.yml', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(workflow.on).sort((a, b) => a.localeCompare(b)), ['workflow_dispatch']);
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.deepEqual(workflow.jobs.browsers.strategy.matrix.engine, ['chromium', 'firefox', 'webkit']);
  assert.equal(Object.keys(workflow.jobs).length, 2);
  for (const job of Object.values(workflow.jobs)) {
    assert.equal(job.if, undefined, 'A manual selected-branch run must execute its assurance jobs');
    assert.equal(job.permissions, undefined, 'Jobs inherit read-only permissions');
  }
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.notEqual(workflow.concurrency.group, '${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}');
});

test('scheduled evidence cannot substitute a same-title test from another file', () => {
  const data = report();
  data.suites[0].specs[0].file = 'different.spec.mjs';
  assert.throws(() => verifyMatrixReport(data, 'firefox', journeys), /source file/i);
});
