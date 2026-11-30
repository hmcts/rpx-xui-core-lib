import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import browserConfig from '../browser/playwright.config.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
if (process.env.CI && process.argv.some(arg => arg.startsWith('-u') || arg.startsWith('--update-snapshots'))) {
  throw new Error('CI compares reviewed visual baselines; update snapshots locally and review them.');
}
export default defineConfig({
  ...browserConfig,
  testDir: '.',
  testMatch: 'input.visual.spec.mjs',
  workers: 1,
  retries: 0,
  updateSnapshots: process.env.CI ? 'none' : undefined,
  // Focused visual runs require the documented normal build, rather than another Core watcher.
  webServer: { ...browserConfig.webServer, command: 'node node_modules/@angular/cli/bin/ng.js serve test-host --port 4307' },
  outputDir: `${root}/test-results/visual`,
  snapshotPathTemplate: `${root}/tests/visual/baselines/{arg}-{projectName}-{platform}{ext}`,
  reporter: [['list'], ['html', { outputFolder: `${root}/test-results/visual-html`, open: 'never' }],
    ['json', { outputFile: `${root}/test-results/visual.json` }], ['junit', { outputFile: `${root}/test-results/visual-junit.xml` }]],
});
