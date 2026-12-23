import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import coverage from 'istanbul-lib-coverage';
import { V8CoverageProvider } from '@vitest/coverage-v8/dist/provider.js';

function providerFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'native-coverage-directory-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'unloaded.js'); writeFileSync(file, 'export function untouched(value) { return value ? 1 : 2; }\n');
  const project = { config: { root, environment: 'node', experimental: {} }, isBrowserEnabled: () => false,
    vite: { environments: { ssr: { transformRequest: async () => null } } } };
  const provider = new V8CoverageProvider();
  const initial = coverage.createCoverageMap({ [root]: { path: root, statementMap: {}, fnMap: {}, branchMap: {}, s: {}, f: {}, b: {} } });
  Object.assign(provider, { roots: [root], options: { include: [`${root}/**/*.js`], exclude: [], allowExternal: false, cleanOnRerun: true, processingConcurrency: 1, ignoreClassMethods: [], excludeAfterRemap: false },
    ctx: { projects: [project], getRootProject: () => project, logger: { error: message => { throw new Error(message); } } },
    readCoverageFiles: async ({ onFinished }) => onFinished(project, 'node'), convertCoverage: async () => initial });
  return { provider, root, file };
}

test('native provider cannot let a directory source-map key hide its unexecuted descendant sources', async t => {
  const { provider, file } = providerFixture(t);
  const map = await provider.generateCoverage({ allTestsRun: true });
  assert.ok(map.files().includes(file), 'Directory ignore suppressed the real native zero-hit file');
  const native = map.fileCoverageFor(file);
  assert.ok(Object.keys(native.f).length > 0);
  assert.ok(Object.values(native.f).every(value => value === 0));
  assert.ok(Object.values(native.b).flat().every(value => value === 0));
});
test('native coverage report rejects directory entries instead of publishing them as source files', async t => {
  const { provider, root } = providerFixture(t);
  const map = await provider.generateCoverage({ allTestsRun: true });
  assert.ok(!map.files().includes(root), 'Directory is not executable source coverage');
});

test('uncovered TypeScript decorators and type imports retain zero-hit source counters', async t => {
  const { provider, root } = providerFixture(t);
  const file = join(root, 'unloaded.ts');
  writeFileSync(file, [
    "import type { UnknownValue } from './missing';",
    'function decorate<T extends new (...args: never[]) => object>(value: T) { return value; }',
    '@decorate',
    'export class UnloadedModule {',
    '  value: UnknownValue | undefined;',
    '  read() { return this.value; }',
    '}'
  ].join('\n'));
  provider.options.include = [`${root}/**/*.ts`];
  const map = await provider.generateCoverage({ allTestsRun: true });
  assert.ok(map.files().includes(file), 'Uncovered TypeScript is missing from the source map');
  const native = map.fileCoverageFor(file);
  assert.ok(Object.keys(native.s).length > 0, 'Uncovered executable TypeScript has no statement counters');
  assert.ok(Object.values(native.s).every(hit => hit === 0));
  assert.ok(Object.values(native.f).every(hit => hit === 0));
  assert.ok(Object.values(native.statementMap).some(range => range.start.line === 4), 'Zero-hit counters lost their original TypeScript line');
});

test('executed TypeScript fallback retains the original source without transpilation', async t => {
  const { provider, root } = providerFixture(t);
  const file = join(root, 'executed.ts');
  const source = 'export type Model = { value: string };\nexport const answer: Model = { value: "yes" };\n';
  writeFileSync(file, source);
  const result = await Reflect.get(provider, 'getSources').call(provider, pathToFileURL(file).href, async () => null, []);
  assert.equal(result.code, source);
  assert.equal(result.map, undefined);
});
