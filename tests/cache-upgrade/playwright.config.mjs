import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { reporters } from '../reporters/config.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const port = Number(process.env.CORE_CACHE_PORT || 4414);
const host = 'http://127.0.0.1:' + port;
export default defineConfig({
  globalSetup: '../evidence-host/setup.mjs',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  testDir: '.', testMatch: 'cache.spec.mjs', workers: 1, retries: 0,
  outputDir: `${root}/test-results/cache-upgrade-browser`,
  reporter: reporters('cache-upgrade'),
  use: { baseURL: host, trace: 'retain-on-failure' },
  webServer: {
    command: 'node tests/cache-upgrade/serve.mjs',
    cwd: root,
    url: host + '/?app=legacy',
    env: { CORE_HOST_PORT: String(port) },
    reuseExistingServer: false,
    timeout: 10_000,
  },
});
