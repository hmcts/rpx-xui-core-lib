import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Playwright's DOM snapshot streamer can fail on the PDF canvas; retain the other trace evidence.
// This rendered host supplies Media Viewer's legacy `rpx-xui-translation` peer; replacement-only consumer compatibility remains open.
test.use({ trace: { mode: 'retain-on-failure', snapshots: false, screenshots: true, sources: true } });

test('opens a selected PDF in the media viewer and exposes its document actions', async ({ page }) => {
  const browserDiagnostics = [];
  const pageErrors = [];
  page.on('response', response => {
    if (response.status() >= 400) browserDiagnostics.push({ status: response.status(), url: response.url() });
  });
  page.on('requestfailed', request => browserDiagnostics.push({ failed: request.url(), error: request.failure()?.errorText }));
  page.on('pageerror', error => {
    pageErrors.push(error.message);
    browserDiagnostics.push({ pageError: error.stack });
  });
  await page.route(/\/em-anno\/annotation-sets\/filter\?documentId=/, route => route.fulfill({ status: 204 }));
  await page.route('**/api/markups/**', route => route.fulfill({ json: [] }));
  await page.route('**/em-anno/**/bookmarks', route => route.fulfill({ json: [] }));
  await page.route('**/em-anno/metadata/**', route => route.fulfill({ json: {} }));
  await page.goto('/?file-view-read&case-file-media');
  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();

  const controls = page.locator('ccd-case-file-view-field');
  await controls.getByRole('button', { name: 'Beers folder, 3 documents', exact: true }).click();
  await controls.getByRole('button', { name: 'Lager encyclopedia.pdf', exact: true }).click();

  const mediaViewer = controls.locator('mv-media-viewer');
  await expect(mediaViewer).toHaveCount(1);
  try {
    await expect(mediaViewer.locator('canvas').first()).toBeVisible();
  } catch (error) {
    await test.info().attach('media-viewer-browser-diagnostics.json', {
      body: Buffer.from(JSON.stringify(browserDiagnostics, null, 2)),
      contentType: 'application/json'
    });
    throw error;
  }

  const mediaViewerInputs = await page.evaluate(() => Reflect.get(window, '__coreMediaViewerInputs')?.());
  expect(mediaViewerInputs).not.toBeNull();
  expect(mediaViewerInputs).toEqual({
    url: new URL('/fixtures/case-file-media.pdf', page.url()).href,
    downloadFileName: 'Lager encyclopedia.pdf',
    contentType: 'pdf',
    showToolbar: true,
    caseId: 'case-1'
  });

  await controls.getByLabel('More options for Lager encyclopedia.pdf').click();
  const documentMenu = page.locator('.overlay-menu');
  await expect(documentMenu.getByText('Open in a new tab', { exact: true })).toBeVisible();
  await expect(documentMenu.getByText('Download', { exact: true })).toBeVisible();
  await expect(documentMenu.getByText('Print', { exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('shows a rendered error when the deferred Media Viewer chunk cannot load', async ({ page }) => {
  const bundleRoot = new URL('../../dist/editor-tests/browser/', import.meta.url);
  const mainBundle = await readFile(new URL('main.js', bundleRoot), 'utf8');
  const viewerImport = mainBundle.match(/loadMediaViewer\(\)\s*\{[\s\S]{0,300}?await import\(["']\.\/([^"']+\.js)["']\)/);
  expect(viewerImport).not.toBeNull();

  let blockedRequests = 0;
  await page.route(`**/${viewerImport[1]}`, route => {
    blockedRequests++;
    return route.fulfill({ status: 503, body: 'synthetic viewer chunk failure' });
  });

  await page.goto('/?file-view-read&case-file-media');
  const controls = page.locator('ccd-case-file-view-field');
  await expect(controls.getByRole('heading', { name: 'Case file' })).toBeVisible();
  expect(blockedRequests).toBe(0);

  await controls.getByRole('button', { name: 'Beers folder, 3 documents', exact: true }).click();
  await controls.getByRole('button', { name: 'Lager encyclopedia.pdf', exact: true }).click();
  await expect(controls.getByRole('alert')).toContainText('The document viewer could not be loaded. Please try again.');
  await expect(controls.locator('mv-media-viewer')).toHaveCount(0);
  expect(blockedRequests).toBe(1);
});
