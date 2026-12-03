import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

async function openDocumentActions(page, documentName) {
  await page.goto('/?file-view-read');
  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();
  const controls = page.locator('ccd-case-file-view-field');
  await controls.getByLabel('Beers folder, 3 documents').click();
  const row = controls.getByRole('treeitem', { name: new RegExp(documentName) });
  await row.locator('button[aria-haspopup="true"]').click();
  return controls;
}

test('downloads the selected case document with its original filename and bytes', async ({ page }) => {
  const pdf = await readFile(new URL('./fixtures/lager.pdf', import.meta.url));
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf');

  const downloadPromise = page.waitForEvent('download');
  await page.getByText('Download', { exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Lager encyclopedia.pdf');
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  expect(await readFile(downloadPath)).toEqual(pdf);
});

test('opens the selected case document in the print popup', async ({ page }) => {
  await page.context().addInitScript(() => {
    window.print = () => {
      window.name = document.querySelector('h1')?.textContent === 'Case document for printing'
        ? 'core-print-after-load'
        : 'core-print-before-load';
    };
  });
  const printDocument = await readFile(new URL('./fixtures/printable.html', import.meta.url), 'utf8');
  await page.context().route('**/fixtures/lager.pdf', route => route.fulfill({ status: 200, contentType: 'text/html', body: printDocument }));
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf');

  const popupPromise = page.waitForEvent('popup');
  await page.getByText('Print', { exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL('**/fixtures/lager.pdf');
  await expect(popup.getByRole('heading', { name: 'Case document for printing' })).toBeVisible();
  await expect.poll(() => popup.evaluate(() => window.name)).toBe('core-print-after-load');
});
