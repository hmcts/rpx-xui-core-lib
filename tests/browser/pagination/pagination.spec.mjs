import { test, expect } from '@playwright/test';
import { pageLinkLabels } from './contract-helpers.mjs';

test('CCD pagination mirrors Toolkit page windows, locale formatting and ellipsis classes', async ({ page }) => {
  await page.goto('/pagination?toolkitSource=true');

  const simple = page.getByRole('navigation', { name: 'Toolkit simple page controls' });
  await expect(await pageLinkLabels(simple)).toEqual(['1', '2', '3', '4']);

  const comma = page.getByRole('navigation', { name: 'Toolkit comma page controls' });
  await expect(await pageLinkLabels(comma)).toEqual(['1', '2', '3', '4', '5', '6', '7', '...', '1,000']);
  const german = page.getByRole('navigation', { name: 'Toolkit German page controls' });
  await expect(await pageLinkLabels(german)).toEqual(['1', '2', '3', '4', '5', '6', '7', '...', '1.000']);

  const edges = page.getByRole('navigation', { name: 'Toolkit end ellipsis controls' });
  await expect(await pageLinkLabels(edges)).toEqual(['1', '2', '3', '4', '5', '6', '7', '...', '10']);
  await page.getByRole('button', { name: 'Set final edge page' }).click();
  await expect.poll(() => pageLinkLabels(edges)).toEqual(['1', '...', '4', '5', '6', '7', '8', '9', '10']);
  await page.getByRole('button', { name: 'Set first edge page' }).click();

  const middle = page.getByRole('navigation', { name: 'Toolkit double ellipsis controls' });
  await expect(await pageLinkLabels(middle)).toEqual(['1', '...', '48', '49', '50', '51', '52', '...', '100']);
  await expect(middle.locator('ul.ngx-pagination > li.ellipsis')).toHaveCount(2);
});

test('CCD pagination tracks growing results and externally changed current pages', async ({ page }) => {
  await page.goto('/pagination?toolkitSource=true');

  const growing = page.getByRole('navigation', { name: 'Toolkit growing collection controls' });
  await expect(await pageLinkLabels(growing)).toEqual(['1', '2', '3', '4', '5', '6', '7', '...', '10']);
  await page.getByRole('button', { name: 'Add one Toolkit item' }).click();
  await expect.poll(() => pageLinkLabels(growing)).toEqual(['1', '2', '3', '4', '5', '6', '7', '...', '11']);

  const current = page.getByRole('navigation', { name: 'Toolkit current page controls' });
  await expect(current.locator('[aria-current="page"]')).toContainText('1');
  await page.getByRole('button', { name: 'Set current page to number two' }).click();
  await expect(page.getByTestId('toolkit-external-page')).toHaveText('2');
  await expect(current.locator('[aria-current="page"]')).toContainText('2');
  await page.getByRole('button', { name: 'Set current page to string two' }).click();
  await expect(current.locator('[aria-current="page"]')).toContainText('2');
});

test('CCD pagination works before PaginatePipe and keeps multiple instances independent', async ({ page }) => {
  await page.goto('/pagination?toolkitSource=true');

  const beforePipe = page.getByRole('navigation', { name: 'Toolkit controls before pipe' });
  await beforePipe.locator('[aria-label="Page2"]').click();
  await expect(page.getByTestId('toolkit-before-pipe-page')).toHaveText('2');
  await expect(beforePipe.locator('[aria-current="page"]')).toContainText('2');

  const first = page.getByRole('navigation', { name: 'Toolkit first independent controls' });
  const second = page.getByRole('navigation', { name: 'Toolkit second independent controls' });
  await first.locator('[aria-label="Page2"]').click();
  await expect(page.getByTestId('toolkit-first-independent-page')).toHaveText('2');
  await expect(page.getByTestId('toolkit-second-independent-page')).toHaveText('1');
  await expect(first.locator('[aria-current="page"]')).toContainText('2');
  await expect(second.locator('[aria-current="page"]')).toContainText('1');
  await second.locator('[aria-label="Page2"]').click();
  await expect(page.getByTestId('toolkit-second-independent-page')).toHaveText('2');
});

test('CCD pagination preserves Toolkit boolean defaults, literal attributes and auto-hide state', async ({ page }) => {
  await page.goto('/pagination?toolkitSource=true');
  const section = page.getByRole('region', { name: 'Toolkit boolean pagination controls' });

  const autoDefault = section.getByRole('navigation', { name: 'Toolkit auto-hide default' });
  const autoLiteral = section.getByRole('navigation', { name: 'Toolkit auto-hide literal false' });
  const autoState = section.getByRole('navigation', { name: 'Toolkit auto-hide state' });
  await expect(autoDefault.getByRole('list')).toBeVisible();
  await expect(autoDefault.locator('.pagination-previous')).toHaveClass(/disabled/);
  await expect(autoDefault.locator('.pagination-next')).toHaveCount(1);
  await expect(autoLiteral.getByRole('list')).toBeVisible();
  await expect(autoState.getByRole('list')).toBeVisible();
  await section.getByRole('button', { name: 'Toggle Toolkit auto-hide' }).click();
  await expect(autoState.getByRole('list')).toHaveCount(0);
  await section.getByRole('button', { name: 'Toggle Toolkit auto-hide' }).click();
  await expect(autoState.getByRole('list')).toBeVisible();

  const directionDefault = section.getByRole('navigation', { name: 'Toolkit direction default' });
  const directionLiteral = section.getByRole('navigation', { name: 'Toolkit direction literal false' });
  const responsiveLiteral = section.getByRole('navigation', { name: 'Toolkit responsive literal true' });
  await expect(directionDefault.locator('.pagination-previous')).toHaveCount(1);
  await expect(directionDefault.locator('.pagination-next')).toHaveCount(1);
  await expect(directionLiteral.locator('.pagination-previous, .pagination-next')).toHaveCount(0);
  await expect(responsiveLiteral.getByRole('list')).toHaveClass(/responsive/);
});

test('CCD pagination places custom labels and screen-reader names in Toolkit locations', async ({ page }) => {
  await page.goto('/pagination?toolkitSource=true');
  const navigation = page.getByRole('navigation', { name: 'Toolkit label navigation' });
  const list = navigation.getByRole('list');

  await expect(list).toHaveAccessibleName('Toolkit page list');
  await expect(navigation.locator('.pagination-previous > span')).toContainText('Back record');
  const nextAtStart = navigation.locator('.pagination-next > a');
  await expect(nextAtStart).toContainText('Forward record');
  await expect(nextAtStart).toHaveAttribute('aria-label', 'Next page');
  const secondPage = navigation.locator('[aria-label="Page2"]');
  await expect(secondPage).toContainText('record 2');

  await secondPage.click();
  const previousAtPageTwo = navigation.locator('.pagination-previous > a');
  await expect(previousAtPageTwo).toContainText('Back record');
  await expect(previousAtPageTwo).toHaveAttribute('aria-label', 'Previous page');
  await expect(navigation.locator('[aria-current="page"]')).toContainText('Current Toolkit page 2');

  await page.getByRole('button', { name: 'Set final custom label page' }).click();
  await expect(navigation.locator('.pagination-next > span')).toContainText('Forward record');
});

test('CCD pagination shows the Toolkit labels and moves pages with the keyboard', async ({ page }) => {
  await page.goto('/pagination');
  const paging = page.getByRole('region', { name: 'CCD list paging' });
  const navigation = paging.getByRole('navigation');

  await expect(navigation).toHaveAccessibleName('CCD case list pagination');
  await expect(navigation.getByRole('list')).toHaveAttribute('aria-label', 'CCD pages');
  const pageTwo = navigation.locator('[aria-label="Page2"]');
  await expect(pageTwo).toHaveAttribute('tabindex', '0');
  await pageTwo.focus();
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('ccd-page')).toHaveText('2');
  await expect(navigation.getByText('Back', { exact: false })).toBeVisible();
  await expect(navigation.getByText('Forward', { exact: false })).toBeVisible();
  await expect(paging.getByText('CCD item 11', { exact: true })).toBeVisible();
});

test('CCD pagination corrects the current page when the result set shrinks', async ({ page }) => {
  await page.goto('/pagination');
  const paging = page.getByRole('region', { name: 'CCD list paging' });
  const navigation = paging.getByRole('navigation');

  await navigation.locator('[aria-label="Page3"]').click();
  await expect(page.getByTestId('ccd-page')).toHaveText('3');
  await paging.getByRole('button', { name: 'Show one page' }).click();

  await expect(page.getByTestId('ccd-bounds-page')).toHaveText('1');
  await expect(page.getByTestId('ccd-page')).toHaveText('1');
});

test('CCD pagination only hides one-page controls when autoHide is enabled', async ({ page }) => {
  await page.goto('/pagination');

  const hidden = page.getByRole('region', { name: 'CCD single-page auto-hide' }).getByRole('navigation');
  const visible = page.getByRole('region', { name: 'CCD single-page visible' }).getByRole('navigation');
  const defaults = page.getByRole('region', { name: 'CCD default labels' }).getByRole('navigation');

  await expect(hidden.getByRole('list')).toHaveCount(0);
  await expect(visible.getByRole('list')).toBeVisible();
  await expect(visible.getByRole('list')).toHaveClass(/responsive/);
  await expect(visible.getByRole('listitem', { name: /previous/i })).toHaveCount(0);
  await expect(visible.getByRole('listitem', { name: /next/i })).toHaveCount(0);
  await expect(defaults.getByText('Next', { exact: false })).toBeVisible();
  await defaults.locator('[aria-label="Page2"]').click();
  await expect(defaults.getByText('Previous', { exact: false })).toBeVisible();
});

test('CCD pagination has no automated accessibility violations', async ({ page }) => {
  await page.goto('/pagination');
  await expect(page.locator('[aria-label="CCD list paging"]')).toBeVisible();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('[aria-label="CCD list paging"]').analyze();

  expect(result.violations).toEqual([]);
});

test('generic pagination preserves null events and exposes keyboard-operable page actions', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'Search results pagination' });
  await expect(navigation).toBeVisible();
  await expect(navigation).toHaveAttribute('id', 'search-pagination');
  await expect(navigation.getByText('Previous page')).toBeVisible();

  const next = navigation.getByRole('link', { name: 'Next page' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('generic-event')).toHaveText('next:null');
  await expect(page.getByTestId('generic-page')).toHaveText('2');

  const previous = navigation.getByRole('link', { name: 'Previous page' });
  await previous.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('generic-event')).toHaveText('previous:null');
  await expect(page.getByTestId('generic-page')).toHaveText('1');
  await expect(navigation.getByRole('link', { name: 'Previous page' })).toHaveCount(0);
  await expect(navigation.locator('.hmcts-pagination__item--prev > span')).toHaveText('Previous page');
});

test('generic pagination restores next navigation after leaving the final page', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'Search results pagination' });
  const next = navigation.getByRole('link', { name: 'Next page' });

  await next.click();
  await expect(page.getByTestId('generic-page')).toHaveText('2');
  await next.click();
  await expect(page.getByTestId('generic-page')).toHaveText('3');
  await expect(next).toHaveCount(0);
  await navigation.getByRole('link', { name: 'Previous page' }).click();
  await expect(page.getByTestId('generic-page')).toHaveText('2');
  await expect(next).toBeVisible();
});

test('generic pagination disables next after the final result page', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'Search results pagination' });
  await navigation.getByRole('link', { name: 'Next page' }).click();
  await navigation.getByRole('link', { name: 'Next page' }).click();

  await expect(navigation.getByRole('link', { name: 'Next page' })).toHaveCount(0);
  await expect(navigation.locator('span.hmcts-pagination__link').filter({ hasText: 'Next page' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Previous page' })).toBeVisible();
});

test('HMCTS paginator is independently usable and keeps separate list state', async ({ page }) => {
  await page.goto('/pagination');
  const first = page.getByRole('navigation', { name: 'First list pagination' });
  const second = page.getByRole('navigation', { name: 'Second list pagination' });
  await first.getByRole('button', { name: /page 2/i }).click();
  await expect(page.getByTestId('hmcts-page')).toHaveText('2');
  await expect(page.getByTestId('hmcts-second-page')).toHaveText('1');
  await expect(first.locator('[aria-current="page"]')).toHaveText('2');
  await expect(second.locator('[aria-current="page"]')).toHaveText('1');
});

test('HMCTS paginator reflects the final page and its visible result range', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'First list pagination' });
  await navigation.getByRole('button', { name: /page 3/i }).click();

  await expect(navigation.locator('[aria-current="page"]')).toHaveText('3');
  await expect(navigation.getByRole('button', { name: /next/i })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: /previous/i })).toBeVisible();
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 21 to 25 of 25 results');
});

test('HMCTS paginator hides page controls and result count for a single-page list', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'Single result pagination' });

  await expect(navigation.locator('.hmcts-pagination__list')).toHaveCount(0);
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveCount(0);
  await expect(navigation.getByRole('button')).toHaveCount(0);
});

test('HMCTS paginator reports a zero range for an empty result set', async ({ page }) => {
  await page.goto('/pagination');
  const section = page.getByRole('region', { name: 'HMCTS empty list paging' });
  const navigation = section.getByRole('navigation', { name: 'Empty list pagination' });
  await section.getByRole('button', { name: 'Show no results' }).click();

  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 0 to 0 of 0 results');
});

test('HMCTS contract pagination caps the visible page window at maxSize', async ({ page }) => {
  await page.goto('/pagination?hmctsWindow=true');
  const navigation = page.getByRole('navigation', { name: 'HMCTS contract list pagination' });
  const numberedPages = navigation.locator('.hmcts-pagination__item:not(.hmcts-pagination__item--prev):not(.hmcts-pagination__item--next)');

  await expect(numberedPages).toHaveCount(3);
  await expect(numberedPages).toHaveText(['1', 'page ...', 'page 10']);
  const firstPageItem = navigation.locator('.hmcts-pagination__item').nth(1);
  await expect(firstPageItem).toContainText('1');
  await firstPageItem.evaluate((element) => element.setAttribute('data-test-original-page', '1'));
  await navigation.getByRole('button', { name: /next/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('2');
  await expect(numberedPages).toHaveCount(3);
  await expect(firstPageItem).toHaveAttribute('data-test-original-page', '1');
});

test('HMCTS contract pagination exposes first, middle and final ranges', async ({ page }) => {
  await page.goto('/pagination?hmctsContract=true');
  const section = page.getByRole('region', { name: 'HMCTS contract list paging' });
  const navigation = section.getByRole('navigation', { name: 'HMCTS contract list pagination' });

  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 1 to 10 of 25 results');
  await expect(navigation.getByRole('button', { name: /previous/i })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();

  await navigation.getByRole('button', { name: /page 2/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('2');
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 11 to 20 of 25 results');
  await expect(navigation.getByRole('button', { name: /previous/i })).toBeVisible();
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();

  await navigation.getByRole('button', { name: /page 3/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('3');
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 21 to 25 of 25 results');
  await expect(navigation.getByRole('button', { name: /next/i })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: /previous/i })).toBeVisible();
});

test('HMCTS contract pagination renders the records for the selected page', async ({ page }) => {
  await page.goto('/pagination?hmctsContract=true');
  const section = page.getByRole('region', { name: 'HMCTS contract list paging' });
  const navigation = section.getByRole('navigation', { name: 'HMCTS contract list pagination' });
  const records = section.locator(':scope > p');
  await expect(records).toHaveText(Array.from({ length: 10 }, (_, index) => `HMCTS contract item ${index + 1}`));
  await navigation.getByRole('button', { name: /page 2/i }).click();
  await expect(records).toHaveText(Array.from({ length: 10 }, (_, index) => `HMCTS contract item ${index + 11}`));
  await navigation.getByRole('button', { name: /page 3/i }).click();
  await expect(records).toHaveText(Array.from({ length: 5 }, (_, index) => `HMCTS contract item ${index + 21}`));
  await navigation.getByRole('button', { name: /previous/i }).click();
  await expect(records).toHaveText(Array.from({ length: 10 }, (_, index) => `HMCTS contract item ${index + 11}`));
  await navigation.getByRole('button', { name: /previous/i }).click();
  await expect(records).toHaveText(Array.from({ length: 10 }, (_, index) => `HMCTS contract item ${index + 1}`));
});

test('HMCTS contract display flags preserve multi-page navigation independently', async ({ page }) => {
  await page.goto('/pagination?hmctsContract=true');
  const section = page.getByRole('region', { name: 'HMCTS contract list paging' });
  const navigation = section.getByRole('navigation', { name: 'HMCTS contract list pagination' });

  await section.getByRole('button', { name: 'Hide page numbers' }).click();
  await expect(navigation.locator('.hmcts-pagination__list')).toBeVisible();
  await expect(navigation.getByRole('button', { name: /page 2/i })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();
  await navigation.getByRole('button', { name: /next/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('2');
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 11 to 20 of 25 results');
  await expect(navigation.getByRole('button', { name: /previous/i })).toBeVisible();
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();

  await navigation.getByRole('button', { name: /previous/i }).click();
  await section.getByRole('button', { name: 'Show page numbers' }).click();
  await section.getByRole('button', { name: 'Hide result count' }).click();
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: /page 2/i })).toBeVisible();
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();
  await navigation.getByRole('button', { name: /page 2/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('2');
  await expect(navigation.getByRole('button', { name: /previous/i })).toBeVisible();
  await expect(navigation.getByRole('button', { name: /next/i })).toBeVisible();
});

test('HMCTS pagination keeps its page when displays toggle and corrects it after the list shrinks', async ({ page }) => {
  await page.goto('/pagination?hmctsContract=primitives');
  const section = page.getByRole('region', { name: 'HMCTS contract list paging' });
  const navigation = section.getByRole('navigation', { name: 'HMCTS contract list pagination' });
  const currentPage = section.getByTestId('hmcts-contract-page');
  const boundsPage = section.getByTestId('hmcts-contract-bounds-page');
  const records = section.locator(':scope > p');
  const next = navigation.getByRole('button', { name: /next/i });
  const previous = navigation.getByRole('button', { name: /previous/i });
  const pageTwo = navigation.getByRole('button', { name: /page 2/i });
  const pageThree = navigation.getByRole('button', { name: /page 3/i });
  const numberedPages = navigation.getByRole('button', { name: /^page [0-9]+$/i });
  const activePage = navigation.locator('[aria-current="page"]');
  const results = navigation.locator('.hmcts-pagination__results');
  const toggleDisplays = section.getByRole('button', { name: 'Toggle pagination displays', exact: true });

  await expect(currentPage).toHaveText('1');
  await expect(records).toHaveText(['Record 1', 'Record 2']);
  await expect(previous).toHaveCount(0);
  await next.click();
  await expect(currentPage).toHaveText('2');
  await expect(records).toHaveText(['Record 3', 'Record 4']);
  await pageThree.click();
  await expect(currentPage).toHaveText('3');
  await expect(records).toHaveText(['Record 5']);
  await expect(next).toHaveCount(0);
  await previous.click();
  await expect(currentPage).toHaveText('2');
  await expect(records).toHaveText(['Record 3', 'Record 4']);
  await expect(results).toBeVisible();
  await expect(pageThree).toBeVisible();

  await toggleDisplays.click();
  await expect(currentPage).toHaveText('2');
  await expect(records).toHaveText(['Record 3', 'Record 4']);
  await expect(numberedPages).toHaveCount(0);
  await expect(activePage).toHaveCount(0);
  await expect(results).toHaveCount(0);
  await next.click();
  await expect(currentPage).toHaveText('3');
  await expect(records).toHaveText(['Record 5']);
  await expect(numberedPages).toHaveCount(0);
  await expect(activePage).toHaveCount(0);
  await expect(results).toHaveCount(0);
  await expect(next).toHaveCount(0);

  await toggleDisplays.click();
  await expect(pageTwo).toBeVisible();
  await expect(activePage).toHaveText('3');
  await expect(results).toHaveText('Showing 5 to 5 of 5 results');
  await expect(boundsPage).toHaveText('0');
  await section.getByRole('button', { name: 'Reduce records', exact: true }).click();
  await expect(currentPage).toHaveText('1');
  await expect(records).toHaveText(['Record 1', 'Record 2']);
  await expect(results).toHaveText('Showing 1 to 2 of 2 results');
  await expect(next).toHaveCount(0);
  await expect(previous).toHaveCount(0);
  await expect(boundsPage).toHaveText('1');
});

test('HMCTS contract pagination reports the corrected page after its list shrinks', async ({ page }) => {
  await page.goto('/pagination?hmctsContract=true');
  const section = page.getByRole('region', { name: 'HMCTS contract list paging' });
  const navigation = section.getByRole('navigation', { name: 'HMCTS contract list pagination' });

  await navigation.getByRole('button', { name: /page 3/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('3');
  await expect(page.getByTestId('hmcts-contract-bounds-page')).toHaveText('0');
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 21 to 25 of 25 results');
  await section.getByRole('button', { name: 'Show one HMCTS contract page' }).click();

  await expect(page.getByTestId('hmcts-contract-bounds-page')).toHaveText('1');
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('1');
  await expect(navigation.locator('.hmcts-pagination__results')).toHaveText('Showing 1 to 5 of 5 results');
  await expect(navigation.getByRole('button', { name: /previous|next/i })).toHaveCount(0);
});

test('CCD pagination exposes the current page as non-interactive current-page text', async ({ page }) => {
  await page.goto('/pagination');
  const navigation = page.getByRole('navigation', { name: 'CCD case list pagination' });
  const currentPage = navigation.locator('[aria-current="page"]');

  await expect(currentPage).toHaveText(/you're on page\s*1/i);
  await expect(currentPage).not.toHaveAttribute('tabindex');
  await expect(currentPage).not.toHaveAttribute('current');
  await expect(currentPage.locator('xpath=ancestor::a')).toHaveCount(0);
});

test('pagination entries have no automated accessibility violations', async ({ page }) => {
  await page.goto('/pagination');
  await expect(page.locator('main')).toBeVisible();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations).toEqual([]);
});
