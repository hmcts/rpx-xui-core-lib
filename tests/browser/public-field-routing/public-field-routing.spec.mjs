import { expect, test } from '@playwright/test';

test('public read and write field wrappers route the supported categories', async ({ page }) => {
  await page.goto('/public-field-routing');
  await expect(page.getByRole('heading', { name: 'Public field routing', exact: true })).toBeVisible();
  const orderSummary = page.getByRole('region', { name: 'Order summary read', exact: true });

  /** @type {Array<[string, import('@playwright/test').Locator]>} */
  const categories = [
    ['text write', page.getByRole('textbox', { name: 'Field form (Optional)', exact: true })],
    ['text read', page.getByText('Read-only value', { exact: true })],
    ['date write', page.getByRole('textbox', { name: 'Day', exact: true })],
    ['fixed list write', page.getByRole('combobox', { name: 'Fixed list field (Optional)', exact: true })],
    ['dynamic list write', page.getByRole('combobox', { name: 'Dynamic list (Optional)', exact: true })],
    ['complex write', page.getByTestId('structured-fields').getByRole('textbox', { name: 'Complex line (Optional)', exact: true })],
    ['collection write', page.getByTestId('restricted-collection').getByRole('textbox')],
    ['document write', page.getByTestId('document-control').locator('#supporting-document')],
    ['label read', page.getByText('A read-only label', { exact: true })],
    ['case link read', page.getByRole('link', { name: '1234-5678-9012-3456', exact: true })],
    ['order summary read', orderSummary.getByText('Order Summary', { exact: true })]
  ];

  for (const [category, contract] of categories) {
    await expect(contract, `${category} must render through its public field wrapper`).toBeVisible();
  }
  await expect(orderSummary.getByRole('table')).toBeVisible();
});
