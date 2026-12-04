import identity from '../../scripts/browser-contract-identity.cjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

export const engines = ['chromium', 'firefox', 'webkit'];
export function selectEngineOutput(requested, root) {
  switch (requested) {
    case 'chromium': return { engine: 'chromium', directory: resolve(root, 'test-results/scheduled-browser/chromium') };
    case 'firefox': return { engine: 'firefox', directory: resolve(root, 'test-results/scheduled-browser/firefox') };
    case 'webkit': return { engine: 'webkit', directory: resolve(root, 'test-results/scheduled-browser/webkit') };
    default: throw new Error('Unknown scheduled browser engine');
  }
}
export const visualTitles = ['en', 'cy'].flatMap(language => ['normal', 'focus', 'error'].map(state => `preserves ${language} ${state} label, hint and control layout`));
export const repeatedTitles = [
  'locale switches reuse persisted translations across English and page reloads',
  'a translation HTTP failure returns the source fallback without caching and retries successfully',
  'a malformed Welsh response falls back without caching and retries successfully',
  'a late Welsh response preserves English and is reused after switching back',
];

export function requiredTitles(contracts, repeated = false) {
  const titles = contracts.browser.required.map(contract => {
    assert.equal(contract.projectName, 'chromium', 'Unexpected normal browser inventory project');
    return contract.title;
  });
  assert.equal(new Set(titles).size, titles.length, 'Duplicate normal browser contract');
  for (const title of [...visualTitles, ...repeatedTitles]) assert(titles.includes(title), `Missing upstream browser contract: ${title}`);
  return repeated ? repeatedTitles : titles.filter(title => !visualTitles.includes(title));
}

export function requiredJourneys(contracts, repeated = false) {
  const byTitle = new Map(contracts.browser.required.map(item => [item.title, item]));
  return requiredTitles(contracts, repeated).map(title => ({ title, file: identity.expectedBrowserFile(byTitle.get(title).file) }));
}

export function verifyMatrixReport(report, engine, journeys, { discovery = false, repeated = false } = {}) {
  assert(engines.includes(engine), 'Unknown scheduled browser engine');
  assert(Array.isArray(journeys) && journeys.length && journeys.every(item => typeof item?.title === 'string') && new Set(journeys.map(item => item.title)).size === journeys.length, 'Empty or duplicate expected inventory');
  const files = new Map(journeys.map(item => [item.title, identity.expectedBrowserFile(item.file)]));
  const titles = journeys.map(item => item.title);
  const context = identity.browserContext(report.config, 'scheduled');
  assert.deepEqual(report.errors, [], 'Global scheduled browser errors');
  assert.equal(report.config.projects.length, 1, 'Expected exactly one matrix project');
  const project = report.config.projects[0];
  assert.equal(project.name, engine, 'Wrong matrix project');
  assert.equal(project.metadata.browserName, engine, 'Wrong matrix engine');
  assert.equal(project.repeatEach, repeated ? 5 : 1, 'Wrong repetition count');
  assert.equal(project.retries, 0, 'Retries conceal first-attempt outcomes');
  const counts = new Map(titles.map(title => [title, 0]));
  function visit(suites) {
    assert(Array.isArray(suites), 'Missing scheduled browser suites');
    for (const suite of suites) {
      for (const spec of suite.specs ?? []) {
        assert(counts.has(spec.title), `Unexpected scheduled browser contract: ${spec.title}`);
        assert.equal(identity.browserFile(spec.file, context), files.get(spec.title), `Scheduled browser source file differs: ${spec.title}`);
        assert(Array.isArray(spec.tests) && spec.tests.length, 'Missing scheduled browser executions');
        for (const test of spec.tests) {
          assert.equal(test.projectName, engine, 'Unexpected execution project');
          assert.equal(test.expectedStatus, 'passed', 'Skipped or expected-failure contract');
          if (!discovery) {
            assert.equal(test.status, 'expected', 'Failed or flaky scheduled contract');
            assert.equal(test.results.length, 1, 'Retried scheduled contract');
            assert.equal(test.results[0].status, 'passed', 'Non-passing scheduled contract');
            assert.equal(test.results[0].retry, 0, 'Retried scheduled contract');
          }
          counts.set(spec.title, counts.get(spec.title) + 1);
        }
      }
      visit(suite.suites ?? []);
    }
  }
  visit(report.suites);
  for (const [title, count] of counts) assert.equal(count, repeated ? 5 : 1, `Missing or duplicate scheduled contract: ${title}`);
  return { engine, uniqueContracts: titles.length, executions: [...counts.values()].reduce((sum, value) => sum + value, 0), repeated };
}
