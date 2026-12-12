import { test, expect } from '@playwright/test';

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
  await navigation.getByRole('button', { name: /next/i }).click();
  await expect(page.getByTestId('hmcts-contract-page')).toHaveText('2');
  await expect(numberedPages).toHaveCount(3);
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
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations).toEqual([]);
});
