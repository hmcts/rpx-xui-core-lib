import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { reporters } from '../reporters/config.mjs';
import { configuredWorkerCount } from './worker-count.mjs';

// Only isolated package-cohort configurations may select another CSP host.
delete process.env.CORE_CSP_HOST_MODULE;

const root = fileURLToPath(new URL('../../', import.meta.url));
const host = 'http://127.0.0.1:' + Number(process.env.CORE_HOST_PORT || 4307);
if (process.env.CI && process.argv.some(arg => arg.startsWith('-u') || arg.startsWith('--update-snapshots'))) throw new Error('CI compares reviewed visual baselines; update snapshots locally and review them.');
export default defineConfig({
  globalSetup: '../evidence-host/setup.mjs',
  outputDir: `${root}/test-results/browser`,
  testDir: '..',
  testMatch: [`${root}/tests/browser/**/*.spec.mjs`, `${root}/tests/visual/input.visual.spec.mjs`],
  snapshotPathTemplate: `${root}/tests/visual/baselines/{arg}-{projectName}-{platform}{ext}`,
  updateSnapshots: process.env.CI ? 'none' : undefined,
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  fullyParallel: true,
  workers: configuredWorkerCount(),
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: reporters('browser'),
  use: { baseURL: host, trace: 'retain-on-failure' },
  webServer: {
    command: 'node tests/evidence-host/start.mjs gallery',
    cwd: root,
    url: host,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
