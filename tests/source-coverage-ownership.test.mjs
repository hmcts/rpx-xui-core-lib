import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { sourceCoverageInventory } from '../scripts/source-coverage-runner.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const workspace = JSON.parse(readFileSync(resolve(root, 'angular.json'), 'utf8'));
for (const [layer, project, directory] of [['editor', 'editor-tests', 'case'], ['i18n', 'translation-tests', 'i18n']]) {
  test(`${layer} coverage-only compilation includes every production ownership candidate`, () => {
    const target = workspace.projects[project].architect.vitest, config = target.configurations.coverage;
    assert.notEqual(config.tsConfig, target.options.tsConfig);
    assert.ok(config.coverageInclude.includes(`projects/core-lib/${directory}/**/*.ts`));
    assert.ok(!config.coverageExclude.includes('**/*.map'), 'Partial .map exclude also hides executable .mapper.ts sources');
    assert.ok(!config.include.includes(`../../projects/core-lib/${directory}/**/*.ts`), 'Coverage source must not be discovered as a test');
    assert.ok(!target.options.include.includes(`../../projects/core-lib/${directory}/**/*.ts`), 'Ordinary test target must not acquire coverage-only entries');
    const path = resolve(root, config.tsConfig), parsed = ts.readConfigFile(path, ts.sys.readFile);
    assert.equal(parsed.error, undefined);
    const program = ts.parseJsonConfigFileContent(parsed.config, ts.sys, resolve(path, '..'));
    assert.deepEqual(program.errors, []);
    const files = new Set(program.fileNames.map(file => resolve(file)));
    for (const file of sourceCoverageInventory(root, layer)) assert.ok(files.has(resolve(root, file)), `Native compiler is missing owned source ${file}`);
    assert.ok(config.exclude.includes('**/testing/**'));
  });
}
test('capability ownership keeps testing helpers out and exposes other production separately', () => {
  const all = sourceCoverageInventory(root), combined = sourceCoverageInventory(root, 'combined');
  assert.ok(!all.some(file => /\/(testing|__mocks__|test)\//.test(file)));
  assert.ok(combined.every(file => /^projects\/core-lib\/(case|i18n|node)\//.test(file)));
  assert.ok(all.some(file => /^projects\/core-lib\/ui\//.test(file) && !combined.includes(file)));
  assert.ok(sourceCoverageInventory(root, 'editor').some(file => file.includes('/case/editor-tabs/')), 'Extracted case entries remain owned by Editor');
});

test('Node coverage expands source collection while preserving the original server spec discovery boundary', t => {
  const require = createRequire(import.meta.url), path = resolve(root, 'jest.node-server.config.cjs');
  const prior = process.env.CORE_SOURCE_COVERAGE;
  t.after(() => { if (prior === undefined) delete process.env.CORE_SOURCE_COVERAGE; else process.env.CORE_SOURCE_COVERAGE = prior; delete require.cache[path]; });
  delete process.env.CORE_SOURCE_COVERAGE; delete require.cache[path]; const ordinary = require(path);
  assert.deepEqual(ordinary.roots, ['<rootDir>/projects/core-lib/node/server']);
  process.env.CORE_SOURCE_COVERAGE = '1'; delete require.cache[path]; const covered = require(path);
  assert.deepEqual(covered.roots, ['<rootDir>/projects/core-lib/node']);
  assert.deepEqual(covered.testMatch, ['<rootDir>/projects/core-lib/node/server/**/*.spec.ts']);
  assert.ok(covered.collectCoverageFrom.includes('projects/core-lib/node/**/*.ts'));
  assert.ok(covered.collectCoverageFrom.includes('!projects/core-lib/node/**/*.mock.ts'));
});
