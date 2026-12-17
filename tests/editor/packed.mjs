import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { preparePackedWorkspace } from './packed-workspace.mjs';
import { assertCompatibleProsemirrorPeers, assertSharedProsemirrorResolution, prosemirrorPackages } from './prosemirror-identity.mjs';
import { sourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';
import { packedEditorSelection, verifyPackedEditorSelection } from './packed-selection.mjs';
import { currentIdentity } from '../../scripts/evidence-identity.mjs';
import { renderFeatureReport } from './feature-report.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, 'test-results/editor-packed');
await rm(output, { recursive: true, force: true });
const initialSnapshot = sourceSnapshot(root);
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status ?? result.signal}`);
}
run(process.execPath, ['--test', 'tests/editor/packed-selection.test.mjs']);
const evidence = join(root, 'test-results/package-evidence');
const packageReport = JSON.parse(await readFile(join(root, 'test-results/package.json'), 'utf8'));
assert.ok(packageReport.tests.some(test => test.id === 'package.installed-runtime') && packageReport.tests.every(test => test.status === 'passed'),
  'Run test:package successfully before the packed editor check');
assert.equal(packageReport.package.sourceSnapshot, initialSnapshot, 'Packed editor needs a package run from the current source snapshot');
const { sha256, consumerLockSha256: lockSha256, translationCounterpart } = packageReport.package;

/** @param {string} name @param {string} expected */
async function verifyRetainedFile(name, expected) {
  const bytes = await readFile(join(evidence, name));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, `Packed editor ${name} must match the verified package run`);
  return bytes;
}

const consumer = await realpath(await mkdtemp(join(tmpdir(), 'core-editor-installed-')));
let workspace;
try {
  await writeFile(join(consumer, 'candidate.tgz'), await verifyRetainedFile('candidate.tgz', sha256));
  await writeFile(join(consumer, 'yarn.lock'), await verifyRetainedFile('yarn.lock', lockSha256));
  await cp(join(evidence, 'package.json'), join(consumer, 'package.json'));
  await cp(join(root, 'tests/fixtures/package/.yarnrc.yml'), join(consumer, '.yarnrc.yml'));
  const translationArchive = 'translation-counterpart/rpx-xui-translation-0.0.0-core-preview.0.tgz';
  await writeFile(join(consumer, 'translation-counterpart.tgz'), await verifyRetainedFile(translationArchive, translationCounterpart.sha256));
  run(process.execPath, [join(root, '.yarn/releases/yarn-4.19.0.cjs'), 'install', '--immutable'], { cwd: consumer });
  const consumerManifest = JSON.parse(await readFile(join(consumer, 'package.json'), 'utf8'));
  const installedVersions = {};
  for (const name of ['ngx-editor', ...prosemirrorPackages]) {
    const path = join(consumer, 'node_modules', name);
    assert.equal(await realpath(path), path, `${name} must be installed in the packed consumer`);
    const manifest = JSON.parse(await readFile(join(path, 'package.json'), 'utf8'));
    assert.equal(manifest.version, consumerManifest.dependencies[name], `${name} must be supplied by the consumer`);
    installedVersions[name] = manifest.version;
  }
  workspace = await preparePackedWorkspace(root, consumer);
  const packageDirectory = join(workspace, 'node_modules/@hmcts/rpx-xui-core-lib');
  const metadata = JSON.parse(await readFile(join(packageDirectory, 'package.json'), 'utf8'));
  if (metadata.name !== '@hmcts/rpx-xui-core-lib') throw new Error('Packed package has an unexpected name');
  const editorManifestPath = join(workspace, 'node_modules/ngx-editor/package.json');
  const editorManifest = JSON.parse(await readFile(editorManifestPath, 'utf8'));
  assertCompatibleProsemirrorPeers(metadata, editorManifest);
  const coreEntry = metadata.exports?.['./case/editor-source']?.default;
  const editorEntry = editorManifest.exports?.['.']?.default;
  if (!coreEntry || !editorEntry) throw new Error('Packed Core editor or ngx-editor ESM entry point is missing');
  assertSharedProsemirrorResolution(join(packageDirectory, coreEntry), join(dirname(editorManifestPath), editorEntry));
  const required = JSON.parse(await readFile(join(root, 'tests/editor/required-specs.json'), 'utf8'));
  const selection = packedEditorSelection(required, metadata.exports);
  console.log(`Testing packed ${metadata.name}@${metadata.version} in an isolated workspace (${selection.cases.length} native cases across ${selection.files.length} specs)`);
  const receipt = join(workspace, 'test-results/editor/vitest.json');
  await rm(receipt, { force: true });
  const includes = selection.files.map(file => `--include=${file}`);
  run(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'run', 'editor-tests:vitest', '--watch=false', ...includes], {
    cwd: workspace,
    env: { ...process.env, XUI_VITEST_RECEIPT: receipt }
  });
  const reportText = await readFile(receipt, 'utf8');
  const nativeJUnit = verifyPackedEditorSelection(reportText, await readFile(`${receipt}.xml`, 'utf8'), await realpath(workspace));
  await writeFile(join(workspace, 'test-results/editor/features.html'), renderFeatureReport(JSON.parse(reportText)));
  run(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '-c', 'tests/editor/playwright.config.mjs'], { cwd: workspace });
  if (sourceSnapshot(root) !== initialSnapshot) throw new Error('Source changed during the packed editor run');
  await mkdir(output, { recursive: true });
  await writeFile(join(output, 'artifact.json'), JSON.stringify({ sha256, lockSha256, versions: installedVersions, sourceSnapshot: initialSnapshot, ...currentIdentity(root),
    scope: 'Installed Core public entrypoint Vitest smoke and full Editor Playwright in the packed workspace with copied fixtures and linked tooling. Consumer peer admission has a separate gate.',
    nativeSelection: selection,
    nativeJUnit: { ...nativeJUnit, nativePath: 'vitest.json', junitPath: 'vitest.json.xml' } }) + '\n');
} finally {
  try {
    if (workspace) {
      const report = join(workspace, 'test-results/editor');
      await mkdir(output, { recursive: true });
      await cp(report, output, { recursive: true, force: true }).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  } finally {
    if (workspace) await rm(workspace, { recursive: true, force: true });
    await rm(consumer, { recursive: true, force: true });
  }
}
