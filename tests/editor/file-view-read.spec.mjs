import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

async function openDocumentActions(page, documentName, query = '') {
  await page.goto(`/?file-view-read${query}`);
  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();
  const controls = page.locator('ccd-case-file-view-field');
  await controls.getByLabel('Beers folder, 3 documents').click();
  const row = controls.getByRole('treeitem', { name: new RegExp(documentName) });
  await row.getByRole('button', { name: new RegExp(`^More options for ${documentName}$`) }).click();
  return controls;
}

async function visibleDocumentNames(controls) {
  const documents = controls.locator('cdk-nested-tree-node.document-tree-container__node--document > button.case-file__node');
  return documents.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
}

test('case-file search filters document names, shows no matches and restores categories after clearing', async ({ page }) => {
  await page.goto('/?file-view-read&case-file-search-parity');
  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();
  const controls = page.locator('ccd-case-file-view-field');
  const search = controls.getByRole('searchbox', { name: 'Search by document name' });

  await search.fill('Lager');
  await expect.poll(() => visibleDocumentNames(controls)).toEqual(['Lager encyclopedia.pdf']);

  await search.fill('No matching document');
  await expect(controls.getByText('No results found', { exact: true })).toBeVisible();
  await expect(controls.getByRole('treeitem')).toHaveCount(0);
  await expect.poll(() => visibleDocumentNames(controls)).toEqual([]);

  await search.clear();
  const beersFolder = controls.getByRole('button', { name: 'Beers folder, 3 documents', exact: true });
  await expect(beersFolder).toBeVisible();
  await beersFolder.click();
  await expect(beersFolder).toHaveAttribute('aria-expanded', 'true');
  await expect(controls.getByRole('button', { name: 'Ale encyclopedia.pdf', exact: true })).toBeVisible();
});

test('case-file search preserves filtered documents in both alphabetical sort directions', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/?file-view-read&case-file-search-parity');
  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();
  const controls = page.locator('ccd-case-file-view-field');
  const search = controls.getByRole('searchbox', { name: 'Search by document name' });
  await search.fill('encyclopedia');

  const sortButton = controls.locator('ccd-case-file-view-folder-sort button');
  await sortButton.click();
  await page.getByRole('menuitem', { name: 'A to Z ascending' }).click();
  await expect.poll(() => visibleDocumentNames(controls)).toEqual([
    'Ale encyclopedia.pdf', 'Lager encyclopedia.pdf', 'Stout encyclopedia.pdf'
  ]);

  await sortButton.click();
  await page.getByRole('menuitem', { name: 'Z to A descending' }).click();
  await expect.poll(() => visibleDocumentNames(controls)).toEqual([
    'Stout encyclopedia.pdf', 'Lager encyclopedia.pdf', 'Ale encyclopedia.pdf'
  ]);
  expect(pageErrors).toEqual([]);
});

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

test('opens the selected document through the action menu with Enter', async ({ page }) => {
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf');

  const openAction = page.locator('.overlay-menu__item').filter({ hasText: 'Open in a new tab' });
  await openAction.focus();
  await expect(openAction).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay-menu')).toBeHidden();

  const [action] = await page.evaluate(() => Reflect.get(window, '__coreFileViewWindowActions'));
  expect(action.action).toBe('openOnNewTabWithMessage');
  const url = new URL(action.url, page.url());
  expect(url.pathname).toBe('/media-viewer');
  expect(url.searchParams.get('mvToken')).toBe(action.token);
  expect(JSON.parse(action.message).document_filename).toBe('Lager encyclopedia.pdf');
});

test('opens the move-folder dialog from an authorized document menu', async ({ page }) => {
  const controls = await openDocumentActions(page, 'Lager encyclopedia\\.pdf');
  await page.getByText('Change folder', { exact: true }).click();

  const dialog = page.locator('mat-dialog-container');
  await expect(dialog.getByRole('heading', { name: 'Move File' })).toBeVisible();
  await dialog.getByRole('radio', { name: 'Folder icon Wines', exact: true }).check();

  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  await close.focus();
  await expect(close).toBeFocused();
  await page.keyboard.press('Space');

  await expect(dialog).toBeHidden();
  const sourceFolderToggle = page.getByRole('button', { name: 'Beers folder, 3 documents', exact: true });
  const sourceFolder = controls.getByRole('treeitem').filter({ has: sourceFolderToggle });
  await expect(sourceFolder.getByRole('button', { name: 'Lager encyclopedia.pdf', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('core-file-view-moves') ?? '[]'))).toEqual([]);
});

test('moves the selected document to its destination folder after the reader reloads', async ({ page }) => {
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf');
  await page.getByText('Change folder', { exact: true }).click();

  const dialog = page.locator('mat-dialog-container');
  await expect(dialog.locator('.folder')).toHaveCount(2);
  await dialog.getByText('Wines', { exact: true }).click();
  await expect(dialog.locator('input#wines')).toBeChecked();
  const reload = page.waitForEvent('framenavigated', frame => frame === page.mainFrame());
  await dialog.getByRole('button', { name: 'Save' }).click();
  await reload;
  await page.waitForLoadState('load');

  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('core-file-view-moves') ?? '[]')))
    .toEqual([{
      caseId: 'case-1',
      caseVersion: 7,
      attributePath: 'caseDocuments.Lager encyclopedia.pdf',
      newCategory: 'wines'
    }]);

  const controls = page.getByRole('tree', { name: 'Case documents' });
  const beersToggle = page.getByRole('button', { name: 'Beers folder, 2 documents', exact: true });
  const winesToggle = page.getByRole('button', { name: 'Wines folder, 6 documents', exact: true });
  const beersFolder = controls.getByRole('treeitem').filter({ has: beersToggle });
  const winesFolder = controls.getByRole('treeitem').filter({ has: winesToggle });
  const movedDocument = { name: 'Lager encyclopedia.pdf', exact: true };

  await beersToggle.click();
  await expect(beersToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(beersFolder.getByRole('button', { name: 'Ale guide.pdf', exact: true })).toBeVisible();
  await expect(beersFolder.getByRole('button', movedDocument)).toHaveCount(0);

  await winesToggle.click();
  await expect(winesToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(winesFolder.getByRole('button', movedDocument)).toBeVisible();
});

test('renders actionable move errors in the case-file error summary', async ({ page }) => {
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf', '&case-file=move-conflict');
  await page.getByText('Change folder', { exact: true }).click();

  const dialog = page.locator('mat-dialog-container');
  await dialog.getByText('Wines', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();

  const errors = page.locator('#case-file-view-field-errors');
  await expect(errors.getByRole('alert')).toContainText('There is a problem');
  await expect(errors).toContainText('This case changed since you opened it. Refresh and try again.');
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('core-file-view-moves') ?? '[]')))
    .toEqual([]);
});

test('hides Change folder for a read-only document', async ({ page }) => {
  await openDocumentActions(page, 'Lager encyclopedia\\.pdf', '&read-only');

  await expect(page.locator('.overlay-menu')).toBeVisible();
  await expect(page.locator('.overlay-menu__item')).toHaveCount(3);
  await expect(page.getByText('Change folder', { exact: true })).toHaveCount(0);
});

test('shows an untyped move failure then withholds Change folder on the read-only route', async ({ page }) => {
  const controls = await openDocumentActions(page, String.raw`Lager encyclopedia\.pdf`, '&case-file=move-untyped-failure');
  await page.getByText('Change folder', { exact: true }).click();
  const dialog = page.locator('mat-dialog-container');
  await dialog.getByRole('radio', { name: 'Folder icon Wines', exact: true }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert').getByRole('button', {
    name: "We couldn't move the document. Please try again.", exact: true
  })).toBeVisible();
  const beersFolder = controls.getByRole('treeitem').filter({
    has: page.getByRole('button', { name: 'Beers folder, 3 documents', exact: true })
  });
  await expect(beersFolder.getByRole('button', { name: 'Lager encyclopedia.pdf', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('core-file-view-moves') ?? '[]'))).toEqual([]);

  await openDocumentActions(page, String.raw`Lager encyclopedia\.pdf`, '&read-only');
  await expect(page.locator('.overlay-menu')).toBeVisible();
  await expect(page.getByText('Change folder', { exact: true })).toHaveCount(0);
});

test('renders the service error page when case-file categories cannot be loaded', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/?file-view-read&case-file=unavailable');

  await expect(page.getByRole('heading', { name: 'Sorry, there is a problem with the service' })).toBeVisible();
  await expect(page.getByText('Try again later.')).toBeVisible();
  expect(pageErrors).toEqual([]);

  await page.goto('/?file-view-read&case-file=delayed-unavailable');
  const search = page.getByRole('searchbox', { name: 'Search by document name' });
  await expect(search).toBeVisible();
  const requests = await page.evaluate(() => Reflect.get(window, '__coreFailCategoryRequest')());

  expect.soft(requests).toBe(1);
  await expect(page.getByRole('heading', { name: 'Sorry, there is a problem with the service' })).toBeVisible();
  await expect(page.getByText('Try again later.')).toBeVisible();
  await expect(search).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('renders an empty case-file shell when no categories or documents are returned', async ({ page }) => {
  await page.goto('/?file-view-read&case-file=empty');

  await expect(page.getByRole('heading', { name: 'Case file' })).toBeVisible();
  await expect(page.locator('ccd-case-file-view-field').getByRole('treeitem')).toHaveCount(0);
  await expect(page.locator('mv-media-viewer')).toHaveCount(0);
});

test('renders the READONLY Case file launcher through both public field wrappers', async ({ page }) => {
  await page.goto('/?file-view-read&case-file-palette');

  for (const mode of ['read', 'write']) {
    await test.step(`render case file through the public ${mode} wrapper`, async () => {
      const viewer = page.locator(`ccd-field-${mode} ccd-case-file-view-field`);
      await expect(viewer.getByRole('heading', { name: 'Case file', exact: true })).toBeVisible();
      const documentTree = viewer.getByRole('tree', { name: 'Case documents', exact: true });
      const beersFolder = documentTree.getByRole('button', { name: 'Beers folder, 3 documents', exact: true });
      const lagerDocument = documentTree.getByRole('button', { name: 'Lager encyclopedia.pdf', exact: true });

      await expect(beersFolder).toHaveAttribute('aria-expanded', 'false');
      await expect(lagerDocument).toBeHidden();
      await beersFolder.click();
      await expect(beersFolder).toHaveAttribute('aria-expanded', 'true');
      await expect(lagerDocument).toBeVisible();
    });
  }
});

test('opens an HTML case-file document directly without mounting Media Viewer', async ({ page }) => {
  const filename = 'Lager history.html';
  const documentPath = '/fixtures/printable.html';
  await page.addInitScript(({ filename, documentPath }) => {
    sessionStorage.setItem('core-file-view-documents', JSON.stringify({
      case_version: 7,
      categories: [{
        category_id: 'beers',
        category_name: 'Beers',
        category_order: 1,
        documents: [{
          document_filename: filename,
          document_binary_url: new URL(documentPath, location.origin).href,
          attribute_path: 'caseDocuments.lagerHistory',
          upload_timestamp: '2026-11-03T12:00:00.000Z',
          content_type: 'text/html'
        }],
        sub_categories: []
      }],
      uncategorised_documents: []
    }));
  }, { filename, documentPath });
  await page.goto('/?file-view-read&case-file-palette&case-file-media');

  const viewer = page.locator('ccd-field-read ccd-case-file-view-field');
  const tree = viewer.getByRole('tree', { name: 'Case documents', exact: true });
  await tree.getByRole('button', { name: 'Beers folder, 1 documents', exact: true }).click();
  const htmlDocument = tree.getByRole('button', { name: filename, exact: true });
  await htmlDocument.click();
  await expect(htmlDocument).toHaveClass(/(?:^|\s)node--selected(?:\s|$)/);

  const windowActions = await page.evaluate(() => Reflect.get(window, '__coreFileViewWindowActions'));
  expect(windowActions).toEqual([{ action: 'openOnNewTab', url: new URL(documentPath, page.url()).href }]);
  await expect(viewer.locator('mv-media-viewer')).toHaveCount(0);
});
