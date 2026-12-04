import assert from 'node:assert/strict';
import { mkdtemp, mkdir, lstat, readFile, readlink, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { preparePackedWorkspace } from './packed-workspace.mjs';

test('isolates the packed package and removes its source aliases', async () => {
  const root = await mkdtemp(join(tmpdir(), 'packed-workspace-test-'));
  let workspace;
  try {
    for (const dir of ['projects', 'tests/editor', 'tests/i18n', 'tests/browser', 'node_modules/@hmcts/rpx-xui-core-lib', 'node_modules/@hmcts/media-viewer', 'node_modules/example']) await mkdir(join(root, dir), { recursive: true });
    await mkdir(join(root, 'projects/core-lib'), { recursive: true });
    await writeFile(join(root, 'projects/core-lib/package.json'), JSON.stringify({ name: '@hmcts/rpx-xui-core-lib', exports: { './node': './node.js' } }));
    for (const file of ['package.json', 'tsconfig.json']) await writeFile(join(root, file), '{}');
    const angular = { projects: { 'editor-tests': { architect: { build: { options: {} } } } } };
    await writeFile(join(root, 'angular.json'), JSON.stringify(angular));
    await mkdir(join(root, 'tests/reporters'), { recursive: true });
    for (const file of ['tests/vitest-setup.ts', 'tests/vitest-zoneless.providers.ts', 'tests/reporters/vitest-evidence-reporter.mjs', 'tests/reporters/native-failure-screenshots.mjs']) {
      await writeFile(join(root, file), '// packed browser support\n');
    }
    const paths = {
      '@hmcts/rpx-xui-core-lib/case/notifier': ['source'],
      '@hmcts/rpx-xui-core-lib/case/editor-source': ['source'],
      '@hmcts/rpx-xui-core-lib/i18n': ['i18n'],
      '@hmcts/rpx-xui-core-lib/browser/session-storage': ['source'],
      '@hmcts/rpx-xui-core-lib/case/models': ['source'],
      '@hmcts/rpx-xui-core-lib/case/reference': ['source'],
      '@hmcts/rpx-xui-core-lib/case/editor-date': ['source'],
      '@hmcts/rpx-xui-core-lib/address/normalization': ['source'],
      '@hmcts/rpx-xui-core-lib/browser/user-agent': ['source'],
      '@hmcts/rpx-xui-core-lib/ui/feature-toggle': ['source'],
      '@hmcts/rpx-xui-core-lib/case/session-guard': ['source'],
      '@hmcts/rpx-xui-core-lib/case/logging': ['source']
    };
    await writeFile(join(root, 'tests/editor/tsconfig.json'), JSON.stringify({ compilerOptions: { paths } }));
    await writeFile(join(root, 'tests/browser/worker-count.mjs'), 'export const configuredWorkerCount = () => 3;\n');
    await writeFile(join(root, 'tests/i18n/translation.spec.ts'), 'export const packedI18nContract = true;\n');
    const consumer = join(root, 'consumer');
    const corePackage = 'node_modules/@hmcts/rpx-xui-core-lib';
    const editor = 'node_modules/ngx-editor';
    for (const [base, rel] of [[consumer, corePackage], [consumer, editor], [root, editor],
      [consumer, 'node_modules/@angular/core'], [root, 'node_modules/@angular/cli']]) {
      await mkdir(join(base, rel), { recursive: true });
    }
    await writeFile(join(consumer, corePackage, 'package.json'), JSON.stringify({ name: '@hmcts/rpx-xui-core-lib', exports: { './case/notifier': './notifier.js' } }));
    await writeFile(join(consumer, corePackage, 'notifier.js'), '');
    await writeFile(join(consumer, editor, 'package.json'), '{"version":"19.0.0-beta.1"}');
    await writeFile(join(root, editor, 'package.json'), '{"version":"source-toolchain-should-not-shadow"}');
    workspace = await preparePackedWorkspace(root, consumer);
    const packedAngular = JSON.parse(await readFile(join(workspace, 'angular.json'), 'utf8'));
    assert.equal(packedAngular.projects['editor-tests'].architect.build.options.preserveSymlinks, true);
    assert.deepEqual(JSON.parse(await readFile(join(root, 'angular.json'), 'utf8')), angular);
    const config = JSON.parse(await readFile(join(workspace, 'tests/editor/tsconfig.json'), 'utf8'));
    assert.deepEqual(config.compilerOptions.paths, {});
    assert.equal(await readFile(join(workspace, 'tests/browser/worker-count.mjs'), 'utf8'), 'export const configuredWorkerCount = () => 3;\n');
    assert.equal(await readFile(join(workspace, 'tests/i18n/translation.spec.ts'), 'utf8'), 'export const packedI18nContract = true;\n');
    for (const file of ['tests/vitest-setup.ts', 'tests/vitest-zoneless.providers.ts', 'tests/reporters/vitest-evidence-reporter.mjs', 'tests/reporters/native-failure-screenshots.mjs']) {
      assert.equal(await readFile(join(workspace, file), 'utf8'), '// packed browser support\n');
    }
    assert.deepEqual(JSON.parse(await readFile(join(root, 'tests/editor/tsconfig.json'), 'utf8')).compilerOptions.paths, paths);
    assert.equal(JSON.parse(await readFile(join(root, 'projects/core-lib/package.json'), 'utf8')).name, '@hmcts/rpx-xui-core-lib');
    assert.equal(await readlink(join(workspace, 'node_modules/@hmcts/media-viewer')), join(root, 'node_modules/@hmcts/media-viewer'));
    assert.equal(await readlink(join(workspace, 'node_modules/@angular/cli')), join(root, 'node_modules/@angular/cli'));
    assert.equal((await lstat(join(workspace, 'node_modules/@angular/core'))).isSymbolicLink(), false);
    const installed = join(workspace, corePackage);
    assert.equal((await lstat(installed)).isSymbolicLink(), false);
    assert.equal((await lstat(join(workspace, editor))).isSymbolicLink(), false);
    assert.equal(JSON.parse(await readFile(join(workspace, editor, 'package.json'), 'utf8')).version, '19.0.0-beta.1');
    const probe = join(workspace, 'projects/core-lib/probe.cjs');
    await writeFile(probe, "process.stdout.write(require.resolve('@hmcts/rpx-xui-core-lib/case/notifier'))");
    const result = spawnSync(process.execPath, [probe], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, await realpath(join(installed, 'notifier.js')));
  } finally {
    if (workspace) await rm(workspace, { recursive: true, force: true });
    await rm(root, { recursive: true, force: true });
  }
});
