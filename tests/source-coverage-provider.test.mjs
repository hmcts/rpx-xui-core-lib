import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
