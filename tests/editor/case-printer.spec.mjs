import { expect, test } from '@playwright/test';

test('renders the case printer document list with local print-service links', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.evaluate(() => globalThis.createCasePrinterHost());

  await expect(page.getByTestId('printed-case-id')).toHaveText('case-print-123');
  await expect(page.getByRole('heading', { name: 'Print' })).toBeVisible();
  const rows = page.locator('table tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.document-name a')).toHaveText('Final order');
  await expect(rows.nth(0).locator('.document-type')).toHaveText('application/pdf');
  await expect(rows.nth(0).locator('.document-name a')).toHaveAttribute(
    'href', '/print/jurisdictions/TEST/case-types/Test1/cases/case-print-123/documents/final-order.pdf'
  );
  await expect(rows.nth(0).locator('.document-name a')).toHaveAttribute('target', '_blank');
  await expect(rows.nth(0).locator('.document-name a')).toHaveAttribute('rel', 'external');
  await expect(rows.nth(1).locator('.document-name a')).toHaveText('Evidence photo');
  await expect(rows.nth(1).locator('.document-type')).toHaveText('image/jpeg');
  await expect(rows.nth(1).locator('.document-name a')).toHaveAttribute(
    'href', '/print/jurisdictions/TEST/case-types/Test1/cases/case-print-123/documents/evidence.jpg'
  );
  expect(errors).toEqual([]);
});
