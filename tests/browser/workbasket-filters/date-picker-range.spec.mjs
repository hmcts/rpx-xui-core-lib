import { expect, test } from '@playwright/test';

async function workbasket(page) {
  return page.evaluate(() => window.workbasketFiltersFixture());
}

test('Workbasket date range normalizes both selected days and survives a case-type change', async ({ page }) => {
  await page.goto('/workbasket-filters');

  const dateFrom = page.getByLabel('Date From');
  const dateTo = page.getByLabel('Date To');
  await dateFrom.fill('2026-11-01');
  await dateTo.fill('2026-11-16');
  await page.getByRole('button', { name: 'Apply filter' }).click();

  await expect.poll(() => workbasket(page)).toMatchObject({
    formValues: {
      dateFrom: '2026-11-01T00:00:00.000',
      dateTo: '2026-11-16T23:59:59.999'
    }
  });

  await page.getByRole('combobox', { name: 'Case type' }).selectOption({ label: 'Grant review' });
  await expect(dateFrom).toHaveValue('2026-11-01');
  await expect(dateTo).toHaveValue('2026-11-16');
  expect((await workbasket(page)).resets).toBe(0);
});

test('Workbasket date range reports an inverted range and does not persist invalid filters', async ({ page }) => {
  await page.goto('/workbasket-filters');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'date-range-browser-owner' }));
  });

  await page.getByLabel('Date From').fill('2026-11-16');
  await page.getByLabel('Date To').fill('2026-11-01');
  await expect(page.getByLabel('Date To')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Date To must be the same as or later than Date From')).toBeVisible();

  await page.getByRole('button', { name: 'Apply filter' }).click();
  await expect.poll(() => workbasket(page)).toMatchObject({
    applied: { selected: { init: true } },
    formValues: {
      dateFrom: '2026-11-16T00:00:00.000',
      dateTo: '2026-11-01T23:59:59.999'
    }
  });
  expect(await page.evaluate(() => localStorage.getItem('savedQueryParams'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('workbasket-filter-form-group-value'))).toBeNull();
});
