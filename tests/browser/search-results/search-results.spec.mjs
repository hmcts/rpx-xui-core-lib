import { expect, test } from '@playwright/test';

const sharedCase = '1111222233334444';
const excludedCase = '5555666677778888';

async function readJson(page, name) {
  return JSON.parse(await page.getByTestId(name).innerText());
}

test('search results gallery renders synthetic cases and selects only shareable cases', async ({ page }) => {
  await page.goto('/search-results?mode=local');
  const result = page.locator('ccd-search-result');

  await expect(page.getByRole('heading', { name: 'Search results gallery' })).toBeVisible();
  await expect(result.locator('tbody > tr')).toHaveCount(25);
  const shareable = result.getByRole('checkbox', { name: `Select case ${sharedCase}`, exact: true });
  const excluded = result.getByRole('checkbox', { name: `Select case ${excludedCase}`, exact: true });
  await expect(shareable).toBeEnabled();
  await expect(excluded).toBeDisabled();

  await shareable.check();
  await expect.poll(() => readJson(page, 'selected-cases')).toEqual([sharedCase]);
  await result.getByRole('link', { name: 'Reset case selection' }).click();
  await expect.poll(() => readJson(page, 'selected-cases')).toEqual([]);
});

test('search results gallery sorts locally and changes pages', async ({ page }) => {
  await page.goto('/search-results?mode=local');
  const result = page.locator('ccd-search-result');
  const rows = result.locator('tbody > tr');
  await expect(rows).toHaveCount(25);
  await expect(result.locator('[data-test="search-result-summary__text"]')).toHaveText('Showing 1 to 25 of 26 results');
  await expect(rows.first()).toContainText('Zulu party');

  await result.getByRole('link', { name: 'Sort Party', exact: true }).press('Enter');
  await expect(rows.first()).toContainText('Alpha party');
  await expect.poll(() => readJson(page, 'sort-events')).toEqual([]);

  await page.reload();
  await expect(rows).toHaveCount(25);
  await expect(rows.first()).toContainText('Zulu party');
  await result.getByLabel('Next page', { exact: true }).click();
  await expect.poll(() => readJson(page, 'page-change')).toEqual({ page: 2, totalResults: 26 });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Synthetic party 23');
  await expect(result.locator('[data-test="search-result-summary__text"]')).toHaveText('Showing 26 to 26 of 26 results');
});

test('search results gallery emits delegated sort and page changes', async ({ page }) => {
  await page.goto('/search-results?mode=delegated');
  const result = page.locator('ccd-search-result');
  const rows = result.locator('tbody > tr');

  await expect(rows.first()).toContainText('Server party 01');
  await result.getByRole('link', { name: 'Sort Party', exact: true }).press('Enter');
  await expect.poll(() => readJson(page, 'sort-events')).toEqual([{ column: 'party', order: 1, type: 'Text' }]);
  await expect(rows.first()).toContainText('Server party 01');

  await result.getByLabel('Next page', { exact: true }).click();
  await expect.poll(() => readJson(page, 'page-change')).toEqual({ page: 2, totalResults: 49 });
  await expect(rows.first()).toContainText('Server party 26');
  await expect(rows).toHaveCount(24);
  await expect(result.locator('[data-test="search-result-summary__text"]')).toHaveText('Showing 26 to 49 of 49 results');
});

test('search results gallery translates every column heading while keeping case values unchanged', async ({ page }) => {
  const fieldTypes = ['Text', 'Number', 'Date', 'DateTime', 'Complex', 'Label', 'FixedList'];
  const requestedPhrases = [];
  await page.route('**/translations/cy', route => {
    const translations = {
      Reference: 'Cyfeirnod',
      Party: 'Plaid',
      Date: 'Dyddiad',
      Summary: 'Crynodeb',
      'Safe emphasis': 'TRANSLATED USER CONTENT'
    };
    for (const fieldType of fieldTypes) translations[`Party ${fieldType}`] = `Plaid ${fieldType}`;
    const phrases = route.request().postDataJSON().phrases;
    requestedPhrases.push(...phrases);
    return route.fulfill({ json: { translations: Object.fromEntries(phrases.map(phrase => [phrase, translations[phrase] ?? phrase])) } });
  });

  for (const fieldType of fieldTypes) {
    await page.context().clearCookies();
    await page.goto(`/search-results?mode=local&headingType=${fieldType}`);
    await page.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase('RpxTranslations');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Translation database deletion was blocked'));
    }));
    await page.getByRole('button', { name: 'Cymraeg' }).click();

    const result = page.locator('ccd-search-result');
    await expect.poll(() => requestedPhrases).toEqual(expect.arrayContaining([`Party ${fieldType}`]));
    expect(requestedPhrases).not.toContain('Safe emphasis');
    await expect(result.locator('.search-result-column-label')).toHaveText(['Cyfeirnod', 'Plaid', 'Dyddiad', 'Crynodeb', `Plaid ${fieldType}`]);
    await expect(result.locator('table > tbody').first()).toContainText('Safe emphasis');
    await expect(result.locator('table > tbody').first()).not.toContainText('TRANSLATED USER CONTENT');
  }
});
