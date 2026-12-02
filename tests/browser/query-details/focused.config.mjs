import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: 'query-details.spec.mjs',
  outputDir: process.env.QUERY_DETAILS_OUTPUT_DIR ?? 'test-results/query-details',
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4342', browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: {
    command: 'CORE_HOST_PORT=4342 node scripts/dev.mjs',
    cwd: root,
    url: 'http://127.0.0.1:4342',
    reuseExistingServer: false,
    timeout: 120_000
  }
});
