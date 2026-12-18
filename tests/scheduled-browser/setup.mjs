import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';
import { engines } from './contracts.mjs';
import { currentIdentity } from '../../scripts/evidence-identity.mjs';
import { requireBuiltSourceSnapshot } from '../../scripts/evidence-source-snapshot.mjs';

export default async function setup(config) {
  const engine = config.projects[0].use.browserName;
  assert(engines.includes(engine), 'Unknown scheduled browser engine');
  const root = process.cwd();
  const directory = resolve('test-results/scheduled-browser', engine);
  const runtimePath = resolve(directory, process.env.CORE_MATRIX_REPEAT === '1' ? 'repeat' : 'functional', 'runtime.json');
  rmSync(resolve(directory, 'verified.json'), { force: true });
  rmSync(runtimePath, { force: true });
  const requiredNodeVersion = readFileSync(resolve(root, '.nvmrc'), 'utf8').trim();
  assert.equal(process.versions.node, requiredNodeVersion, `Scheduled assurance requires Node ${requiredNodeVersion} from .nvmrc`);
  const browserType = { chromium, firefox, webkit }[engine];
  const identity = { ...currentIdentity(root), sourceSnapshot: requireBuiltSourceSnapshot(root) };
  const browser = await browserType.launch();
  try {
    assert.equal(browser.browserType().name(), engine);
    mkdirSync(dirname(runtimePath), { recursive: true });
    writeFileSync(runtimePath, JSON.stringify({ ...identity, engine,
      matrixInvocationId: process.env.CORE_MATRIX_INVOCATION_ID, browserVersion: browser.version(), executable: browserType.executablePath(), node: process.version,
      platform: process.platform, arch: process.arch }) + '\n');
  } finally { await browser.close(); }
}
