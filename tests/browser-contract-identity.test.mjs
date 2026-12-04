import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import identity from '../scripts/browser-contract-identity.cjs';
import { browserOutcomes } from '../scripts/check-contracts.mjs';
import { bindBrowserContractFiles } from '../scripts/bind-browser-contract-files.mjs';

function report(file = 'browser/feature.spec.mjs', lane = 'browser', repository = '/__w/core/core') {
  const definition = identity.browserDefinitions[lane];
  return { config: { configFile: `${repository}/${definition.config}`, rootDir: `${repository}/${definition.testRoot}` }, errors: [], suites: [{ specs: [{ title: 'required journey', file,
    tests: [{ projectName: 'chromium', expectedStatus: 'passed', status: 'expected', results: [{ status: 'passed' }] }] }] }] };
}

test('browser outcomes preserve their display identity and bind the actual canonical source file', () => {
  const [actual] = browserOutcomes(report());
  assert.equal(actual.id, '["chromium","required journey"]');
  assert.equal(actual.file, 'tests/browser/feature.spec.mjs');
  assert.equal(actual.passed, true);
});

test('Linux evidence replays on a different machine without its absolute producer checkout', () => {
  const [actual] = browserOutcomes(report('/__w/core/core/tests/browser/feature.spec.mjs'));
  assert.equal(actual.file, 'tests/browser/feature.spec.mjs');
});

test('Windows absolute and relative evidence paths normalize without treating drive-relative paths as absolute', () => {
  const data = report('c:\\agent\\core\\tests\\browser\\feature.spec.mjs');
  data.config = { configFile: 'C:\\agent\\core\\tests\\browser\\playwright.config.mjs', rootDir: 'c:\\agent\\core\\tests' };
  assert.equal(browserOutcomes(data)[0].file, 'tests/browser/feature.spec.mjs');
  data.suites[0].specs[0].file = 'browser\\feature.spec.mjs';
  assert.equal(browserOutcomes(data)[0].file, 'tests/browser/feature.spec.mjs');
  data.suites[0].specs[0].file = 'C:browser\\feature.spec.mjs';
  assert.throws(() => browserOutcomes(data), /path/);
});

test('existing local checkout aliases resolve while replay paths need not exist', t => {
  const root = mkdtempSync(join(process.platform === 'darwin' ? '/private/tmp' : tmpdir(), 'browser-contract-alias-'));
  const alias = `${root}-linked`;
  t.after(() => { rmSync(alias, { recursive: true, force: true }); rmSync(root, { recursive: true, force: true }); });
  mkdirSync(join(root, 'tests/browser'), { recursive: true });
  writeFileSync(join(root, 'tests/browser/playwright.config.mjs'), '');
  writeFileSync(join(root, 'tests/browser/feature.spec.mjs'), '');
  symlinkSync(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(browserOutcomes(report(`${alias}/tests/browser/feature.spec.mjs`, 'browser', root))[0].file, 'tests/browser/feature.spec.mjs');
  if (process.platform === 'darwin') assert.equal(browserOutcomes(report(`${root.replace('/private/tmp/', '/tmp/')}/tests/browser/feature.spec.mjs`, 'browser', root))[0].file, 'tests/browser/feature.spec.mjs');
});

for (const file of ['', '../feature.spec.mjs', 'browser/../feature.spec.mjs', 'browser//feature.spec.mjs', '/__w/other/tests/browser/feature.spec.mjs', 'browser/feature.spec.mjs\0']) {
  test(`rejects missing, escaping or noncanonical browser source ${JSON.stringify(file)}`, () => assert.throws(() => browserOutcomes(report(file)), /file|source|path/i));
}

test('configuration and source root must identify the expected evidence lane', () => {
  const data = report();
  data.config.rootDir += '/other/tests';
  assert.throws(() => browserOutcomes(data), /root/);
  data.config = report().config;
  data.config.configFile = '/__w/core/core/tests/editor/playwright.config.mjs';
  assert.throws(() => browserOutcomes(data), /configuration/);
});

test('binding migration rejects ambiguous source declarations instead of choosing the first match', () => {
  const inventory = {}, declarations = {};
  for (const lane of ['browser', 'cacheBrowser', 'editorDrivers']) {
    inventory[lane] = { required: [{ projectName: 'chromium', title: 'required journey' }] };
    declarations[lane] = report(lane === 'browser' ? 'browser/feature.spec.mjs' : 'feature.spec.mjs', lane);
    declarations[lane].suites[0].specs[0].tests[0].results = [];
  }
  const bound = bindBrowserContractFiles(inventory, declarations);
  assert.equal(bound.editorDrivers.required[0].file, 'tests/editor/feature.spec.mjs');
  assert.equal(inventory.browser.required[0].file, undefined);
  assert.deepEqual(bindBrowserContractFiles(bound, declarations), bound);
  const second = structuredClone(declarations.browser.suites[0].specs[0]); second.file = 'browser/another.spec.mjs';
  declarations.browser.suites[0].specs.push(second);
  assert.throws(() => bindBrowserContractFiles(inventory, declarations), /Ambiguous/);
});


test('file-binding migration refuses executed evidence or a silently moved existing binding', () => {
  const inventory = {}, declarations = {};
  for (const lane of ['browser', 'cacheBrowser', 'editorDrivers']) {
    inventory[lane] = { required: [{ projectName: 'chromium', title: 'required journey' }] };
    declarations[lane] = report(lane === 'browser' ? 'browser/feature.spec.mjs' : 'feature.spec.mjs', lane);
    declarations[lane].suites[0].specs[0].tests[0].results = [];
  }
  const bound = bindBrowserContractFiles(inventory, declarations);
  bound.browser.required[0].file = 'tests/browser/unreviewed.spec.mjs';
  assert.throws(() => bindBrowserContractFiles(bound, declarations), /source file changed/);
  declarations.browser.suites[0].specs[0].tests[0].results = [{ status: 'passed' }];
  assert.throws(() => bindBrowserContractFiles(inventory, declarations), /fresh unexecuted/);
});

test('a source symlink cannot escape its declared checkout root', t => {
  const root = mkdtempSync(join(tmpdir(), 'browser-contract-owned-'));
  const external = mkdtempSync(join(tmpdir(), 'browser-contract-external-'));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(external, { recursive: true, force: true }); });
  mkdirSync(join(root, 'tests/browser'), { recursive: true });
  writeFileSync(join(root, 'tests/browser/playwright.config.mjs'), '');
  writeFileSync(join(external, 'feature.spec.mjs'), '');
  symlinkSync(join(external, 'feature.spec.mjs'), join(root, 'tests/browser/feature.spec.mjs'));
  assert.throws(() => browserOutcomes(report('browser/feature.spec.mjs', 'browser', root)), /outside/);
});
