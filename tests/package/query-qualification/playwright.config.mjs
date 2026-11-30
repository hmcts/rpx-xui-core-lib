import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { packedLoadingBaseUrl } from '../../packed-loading/port.mjs';

export default defineConfig({
  testMatch: 'browser.spec.mjs',
  workers: 1,
  retries: 0,
  projects: [{ name: 'chromium' }],
  metadata: { qualificationInvocation: process.env.CORE_LOADING_ID },
  globalSetup: '../../packed-loading/setup.mjs',
  reporter: [['list'], ['json', { outputFile: process.env.CORE_LOADING_REPORT }]],
  outputDir: process.env.CORE_LOADING_OUTPUT,
  use: {
    browserName: 'chromium', baseURL: packedLoadingBaseUrl, serviceWorkers: 'block',
    trace: 'retain-on-failure', video: 'off'
  },
  webServer: {
    command: 'node serve.mjs',
    cwd: fileURLToPath(new URL('../../packed-loading/', import.meta.url)),
    url: `${packedLoadingBaseUrl}/__loading_identity`,
    reuseExistingServer: false,
    timeout: 30000
  }
});
