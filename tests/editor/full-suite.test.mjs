import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('full local suite requires source, selective-loading and packed editor checks', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const commands = manifest.scripts['test:all:sequence'].split(' && ');
  const expected = ['node scripts/run-evidence-lane.mjs editorUnit test:editor', 'yarn test:editor:loading', 'yarn test:editor:packed'];
  const editor = commands.indexOf(expected[0]);
  const i18n = commands.indexOf('node scripts/run-evidence-lane.mjs i18nUnit test:i18n');
  const host = commands.indexOf('yarn build:host');
  const packaged = commands.indexOf('node scripts/run-evidence-lane.mjs package test:package');
  assert.ok(i18n >= 0 && i18n < editor, 'Translation must precede the native Editor lane');
  assert.ok(host >= 0 && editor < host, 'native Editor failures must precede host/browser/package work');
  for (const command of expected.slice(1)) {
    assert.ok(packaged >= 0 && packaged < commands.indexOf(command), `${command} needs the verified package first`);
  }
  const gate = commands.indexOf('node scripts/check-lane-contracts.mjs');
  assert.ok(gate >= 0);
  for (const command of expected) {
    assert.equal(commands.filter(entry => entry === command).length, 1, `${command} must run exactly once`);
    assert.ok(commands.indexOf(command) < gate, `${command} must run before the contract gate`);
  }
});

test('keeps standalone Translation discovery and required evidence separate from Editor integration', async () => {
  const readJson = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
  const [workspace, editorTsConfig, editorCoverageTsConfig, contracts, editorRequired] = await Promise.all([
    readJson('../../angular.json'), readJson('./tsconfig.vitest.json'), readJson('./tsconfig.coverage.json'),
    readJson('../contracts.json'), readJson('./required-specs.json')
  ]);
  const translation = workspace.projects['translation-tests'].architect.vitest;
  const editor = workspace.projects['editor-tests'].architect.vitest;
  assert.ok(translation.options.include.includes('**/*.spec.ts'));
  assert.ok(translation.configurations.coverage.include.includes('**/*.spec.ts'));
  assert.ok(translation.configurations.coverage.include.includes('../../projects/core-lib/i18n/**/*.ts'));
  assert.equal(translation.configurations.coverage.codeCoverage, true);
  for (const config of [editor.options, editor.configurations.coverage, editorTsConfig, editorCoverageTsConfig]) {
    assert.ok(config.include.includes('**/*.spec.ts'), 'Editor discovery must keep its own integration specs');
    assert.ok(!config.include.some(pattern => pattern.startsWith('../i18n/')),
      'Standalone Translation specs belong to the dedicated Translation target');
  }

  const standalone = new Set(contracts.i18nUnit.required);
  assert.ok(standalone.has('canonical translation provider scope applies the host HTTP interceptor to a Welsh request from a child translation module'));
  for (const required of [contracts.editorUnit.required, editorRequired]) {
    assert.ok(required.includes('editor translation identity uses the canonical Core module and service'));
    assert.deepEqual(required.filter(id => standalone.has(id)), [], 'Standalone Translation contracts must run in only one lane');
  }
});

test('shared receipt tooling and checkbox contracts each execute in their owning lane', async () => {
  const { scripts } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const owners = [
    ['tests/vitest-evidence.test.mjs', 'test:contracts'],
    ['tests/editor/evidence-integration.test.mjs', 'test:contracts'],
    ['tests/commonlib-checkbox/contracts.test.mjs', 'test']
  ];
  for (const [file, owner] of owners) {
    const owningCommands = ['test:contracts', 'test:i18n', 'test:editor', 'test'].flatMap(command =>
      scripts[command].split(/\s+/).filter(token => token === file).map(() => command));
    assert.deepEqual(owningCommands, [owner]);
  }
});
