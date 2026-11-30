import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import assert from 'node:assert/strict';
// Scheduled tests always use this checkout's canonical CSP host.
delete process.env.CORE_CSP_HOST_MODULE;
const root = fileURLToPath(new URL('../../', import.meta.url));
const engine = process.env.CORE_MATRIX_ENGINE;
assert(engine === 'chromium' || engine === 'firefox' || engine === 'webkit', 'Use node tests/scheduled-browser/run.mjs chromium|firefox|webkit');
assert(['0', '1'].includes(process.env.CORE_MATRIX_REPEAT), 'Missing scheduled browser run mode');
const repeated = process.env.CORE_MATRIX_REPEAT === '1';
const output = `${root}/test-results/scheduled-browser/${engine}/${repeated ? 'repeat' : 'functional'}`;
export default defineConfig({
  testDir: '../browser',
  testMatch: repeated ? 'i18n/translation.spec.mjs' : '**/*.spec.mjs',
  testIgnore: '**/visual-input.spec.mjs',
  globalSetup: './setup.mjs',
  projects: [{ name: engine, metadata: { browserName: engine }, use: { browserName: engine } }],
  fullyParallel: true,
  workers: 2,
  forbidOnly: true,
  retries: 0,
  repeatEach: repeated ? 5 : 1,
  outputDir: `${output}/traces`,
  reporter: [['list'], ['json', { outputFile: `${output}/report.json` }], ['junit', { outputFile: `${output}/junit.xml` }], ['html', { outputFolder: `${output}/html`, open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4307', trace: 'retain-on-failure', video: 'off' },
  webServer: { command: 'node node_modules/@angular/cli/bin/ng.js serve test-host --port 4307', cwd: root,
    url: 'http://127.0.0.1:4307', reuseExistingServer: false, timeout: 120_000 },
});
