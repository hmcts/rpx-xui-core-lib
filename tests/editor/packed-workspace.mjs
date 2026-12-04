import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** @param {string} root @param {string} consumer */
export async function preparePackedWorkspace(root, consumer) {
  const workspace = await mkdtemp(join(tmpdir(), 'core-editor-packed-'));
  try {
    for (const entry of ['angular.json', 'package.json', 'tsconfig.json', 'projects', 'tests/editor', 'tests/i18n', 'tests/browser',
      'tests/vitest-setup.ts', 'tests/vitest-zoneless.providers.ts', 'tests/reporters/vitest-evidence-reporter.mjs',
      'tests/reporters/native-failure-screenshots.mjs']) {
      await cp(join(root, entry), join(workspace, entry), { recursive: true });
    }
    const sourcePackagePath = join(workspace, 'projects/core-lib/package.json');
    const sourcePackage = JSON.parse(await readFile(sourcePackagePath, 'utf8'));
    sourcePackage.name = '@hmcts/core-editor-source-fixture';
    await writeFile(sourcePackagePath, JSON.stringify(sourcePackage, null, 2) + '\n');
    const modules = join(workspace, 'node_modules');
    await cp(join(consumer, 'node_modules'), modules, { recursive: true, verbatimSymlinks: true });
    // The browser harness uses the repo's build tooling and external fixture integrations where absent from the packed consumer.
    await linkMissingModules(join(root, 'node_modules'), modules);
    const angularPath = join(workspace, 'angular.json');
    const angular = JSON.parse(await readFile(angularPath, 'utf8'));
    // Linked fixture dependencies must resolve Angular in the packed workspace.
    angular.projects['editor-tests'].architect.build.options.preserveSymlinks = true;
    await writeFile(angularPath, JSON.stringify(angular, null, 2) + '\n');
    const configPath = join(workspace, 'tests/editor/tsconfig.json');
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    for (const name of Object.keys(config.compilerOptions.paths)) {
      if (name.startsWith('@hmcts/rpx-xui-core-lib/')) delete config.compilerOptions.paths[name];
    }
    await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
    return workspace;
  } catch (error) {
    await rm(workspace, { recursive: true, force: true });
    throw error;
  }
}

/** @param {string} source @param {string} destination @param {string} [excluded] */
async function linkMissingModules(source, destination, excluded) {
  for (const entry of await readdir(source)) {
    if (entry === excluded) continue;
    if (entry.startsWith('@')) {
      const scope = join(destination, entry);
      await mkdir(scope, { recursive: true });
      await linkMissingModules(join(source, entry), scope, entry === '@hmcts' ? 'rpx-xui-core-lib' : undefined);
      continue;
    }
    try {
      await symlink(join(source, entry), join(destination, entry));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}
