import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const port = Number(process.env.CORE_TRANSLATION_COMPARE_PORT || 4387);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: '.',
  testMatch: 'comparison.spec.mjs',
  outputDir: process.env.CORE_TRANSLATION_COMPARE_OUTPUT,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: process.env.CORE_TRANSLATION_COMPARE_REPORT }]],
  use: { browserName: 'chromium', baseURL, trace: 'retain-on-failure', serviceWorkers: 'block' },
  webServer: {
    command: `${process.execPath} ${resolve(root, 'tests/translation-side-by-side/serve.mjs')}`,
    cwd: root,
    url: `${baseURL}/__ready`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      CORE_TRANSLATION_COMPARE_LEGACY_DIST: process.env.CORE_TRANSLATION_COMPARE_LEGACY_DIST,
      CORE_TRANSLATION_COMPARE_CORE_DIST: process.env.CORE_TRANSLATION_COMPARE_CORE_DIST,
      CORE_TRANSLATION_COMPARE_PORT: String(port)
    }
  }
});
