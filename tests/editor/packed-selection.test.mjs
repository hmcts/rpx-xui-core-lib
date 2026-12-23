import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
import { packedEditorSelection, packedEditorSpecs, verifyPackedEditorSelection } from './packed-selection.mjs';

const readJSON = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const required = readJSON('./required-specs.json');
const vitestVersion = readJSON('../../package.json').devDependencies.vitest;
const prefix = '@hmcts/rpx-xui-core-lib/';
const fixtureExports = Object.fromEntries(packedEditorSpecs.flatMap(spec => spec.entries).map(entry => [`./${entry}`, { default: './test.mjs' }]));

test('packed Editor imports only the selected public Core entries and keeps the full source contracts', () => {
  const selection = packedEditorSelection(required, fixtureExports);
  assert.ok(selection.cases.length > 0 && selection.cases.length < required.length);
  for (const spec of packedEditorSpecs) {
    assert.match(spec.file, /^[a-z0-9-]+\.spec\.ts$/);
    assert.ok(spec.cases.length > 0);
    const source = readFileSync(new URL(spec.file, import.meta.url), 'utf8');
    const syntax = ts.createSourceFile(spec.file, source, ts.ScriptTarget.Latest, false);
    const imports = syntax.statements.filter(ts.isImportDeclaration);
    const importedModules = imports.map(item => {
      const module = item.moduleSpecifier;
      assert.ok(ts.isStringLiteral(module));
      return { name: module.text, runtime: Boolean(item.importClause && !item.importClause.isTypeOnly) };
    });
    assert.ok(importedModules.every(item => !item.name.startsWith('.')),
      `${spec.file} must not import copied sources or local implementation fixtures`);
    const coreImports = importedModules.filter(item => item.name.startsWith(prefix));
    assert.ok(coreImports.every(item => item.runtime));
    assert.deepEqual([...new Set(coreImports.map(item => item.name.slice(prefix.length)))].sort(), spec.entries,
      `${spec.file} must use the exact declared public entrypoints`);
  }
  assert.throws(() => packedEditorSelection(required.filter(id => id !== selection.cases[0]), fixtureExports), /Missing required source Editor contract/);
  assert.throws(() => packedEditorSelection(required, { ...fixtureExports, './i18n': undefined }), /Missing installed public entry/);
});

const workspace = resolve('fixture-packed-workspace');
const sourceDirectory = 'tests/editor';
const specPath = spec => posix.join(sourceDirectory, spec.file);
const testReports = () => {
  const modules = packedEditorSpecs.map(spec => ({ file: join(workspace, specPath(spec)), state: 'pass', errors: [] }));
  const cases = packedEditorSpecs.flatMap(spec => spec.cases.map(fullName => ({ path: specPath(spec), fullName, status: 'pass', issue: '' })));
  return { modules, cases };
};
const attribute = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
/** @returns {[string, string, string]} */
function reports({ modules, cases }) {
  const tests = cases.map(({ fullName, status }) => ({ fullName, ancestorTitles: [], title: fullName, status }));
  const native = JSON.stringify({ schemaVersion: 1, runner: 'vitest', vitestVersion, complete: true, reason: 'passed', modules, tests, errors: [], consoleErrors: [] });
  const xml = '<testsuites><testsuite>' + cases.map(item =>
    `<testcase classname="${attribute(item.path)}" name="${attribute(item.fullName)}">${item.issue ?? ''}</testcase>`
  ).join('') + '</testsuite></testsuites>';
  return [native, xml, workspace];
}

test('accepts only the complete packed Editor Vitest and JUnit pair', () => {
  const receipt = verifyPackedEditorSelection(...reports(testReports()));
  assert.equal(receipt.cases, packedEditorSpecs.flatMap(spec => spec.cases).length);
  assert.match(receipt.nativeSha256, /^[a-f0-9]{64}$/);
  assert.match(receipt.junitSha256, /^[a-f0-9]{64}$/);
});

/** @type {Array<[string, (data: ReturnType<typeof testReports>) => unknown, RegExp]>} */
const invalidReports = [
  ['missing case', data => data.cases.pop(), /contracts differ/],
  ['unexpected case', data => data.cases.push({ ...data.cases[0], fullName: 'Unselected case' }), /contracts differ/],
  ['Vitest skip', data => { data.cases[0].status = 'skip'; }, /unsuccessful native Vitest result/],
  ['JUnit skip', data => { data.cases[0].issue = '<skipped />'; }, /failed or skipped cases/],
  ['missing spec', data => data.modules.pop(), /modules differ/],
  ['unexpected spec', data => data.modules.push({ ...data.modules[0], file: join(workspace, sourceDirectory, 'unexpected.spec.ts') }), /Unexpected packed Editor module path/],
  ['repeated spec', data => { data.modules[0].file = data.modules[1].file; }, /modules differ/],
  ['same filename in another directory', data => { data.modules[0].file = join(workspace, 'other', packedEditorSpecs[0].file); }, /Unexpected packed Editor module path/],
  ['legacy emitted spec', data => { data.modules[0].file = join(workspace, 'dist', 'test-out', 'build', 'spec-collection-composition.spec.js'); }, /Unexpected packed Editor module path/],
  ['relative native spec', data => { data.modules[0].file = specPath(packedEditorSpecs[0]); }, /Expected an absolute packed Editor module path/],
  ['absolute JUnit module', data => { data.cases[0].path = join(workspace, data.cases[0].path); }, /Unexpected packed Editor JUnit module/],
  ['outside spec', data => { data.modules[0].file = resolve('wrong-workspace', specPath(packedEditorSpecs[0])); }, /Unexpected packed Editor module path/],
  ['unexpected JUnit module', data => { data.cases[0].path = posix.join(sourceDirectory, 'unexpected.spec.ts'); }, /Unexpected packed Editor JUnit module/],
  ['reassigned JUnit case', data => {
    const last = data.cases.length - 1;
    [data.cases[0].path, data.cases[last].path] = [data.cases[last].path, data.cases[0].path];
  }, /contracts differ/]
];
for (const [name, change, error] of invalidReports) {
  test(`rejects packed Editor evidence with ${name}`, () => {
    const data = testReports();
    change(data);
    assert.throws(() => verifyPackedEditorSelection(...reports(data)), error);
  });
}
