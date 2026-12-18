import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('terms display renders sanitized HTML and excludes unsafe attributes', async ({page}) => {
  await page.goto('/terms-display');
  const terms = page.locator('xuilib-terms-and-conditions');
  const html = terms.locator('xuilib-tc-display-html');
  await expect(html).toHaveCount(1);
  await expect(html.getByRole('heading', { name: 'HTML terms', exact: true })).toBeVisible();
  expect(await terms.ariaSnapshot()).toContain('heading "HTML terms"');
  const projection = page.locator('xuilib-tc-display-html > p[data-testid="projected-html"]');
  await expect(projection).toHaveText('Projected terms');
  await expect(projection.locator('strong')).toHaveText('Projected terms');
  const content = terms;
  await expect(content.getByText('Synthetic terms', { exact: true })).toBeVisible();
  await expect(content.locator('strong')).toHaveText('Synthetic terms');
  await expect(content.locator('a')).toHaveAttribute('href', /^unsafe:/);
  await expect(content.locator('script')).toHaveCount(0);
  expect(await page.locator('body').textContent()).not.toContain('ignored');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('terms display treats plain text as text and handles unsupported MIME types', async ({page}) => {
  await page.goto('/terms-display');
  const content = page.locator('xuilib-terms-and-conditions');
  const html = content.locator('xuilib-tc-display-html');
  const plain = content.locator('xuilib-tc-display-plain');
  const error = content.getByText('An error occured. Please try again.', { exact: true });
  await expect(html).toHaveCount(1);
  await expect(plain).toHaveCount(0);

  await page.getByRole('button', { name: 'Plain text', exact: true }).click();
  const projection = page.locator('xuilib-tc-display-plain > p[data-testid="projected-plain"]');
  await expect(projection).toHaveText('Projected text');
  await expect(projection.locator('strong')).toHaveText('Projected text');
  await expect(html).toHaveCount(0);
  await expect(plain).toHaveCount(1);
  await expect(plain).toBeVisible();
  await expect(plain).toHaveText('<strong>Synthetic text</strong>');
  await expect(content.locator('strong')).toHaveCount(0);

  await page.getByRole('button', { name: 'Unsupported', exact: true }).click();
  await expect(error).toBeVisible();
  await expect(html).toHaveCount(0);
  await expect(plain).toHaveCount(0);

  await page.getByRole('button', { name: 'HTML', exact: true }).click();
  await expect(html).toHaveCount(1);
  await expect(plain).toHaveCount(0);
  await expect(error).toHaveCount(0);
  await expect(html.getByRole('heading', { name: 'HTML terms', exact: true })).toBeVisible();
  await expect(html.locator('strong')).toHaveText('Synthetic terms');
  await expect(html.locator('a')).toHaveAttribute('href', /^unsafe:/);
  await expect(html.locator('script')).toHaveCount(0);
});

test('terms display uses the shared translation service for language changes', async ({page}) => {
  await page.goto('/terms-display');
  await page.getByRole('button', {name: 'Plain text'}).click();
  await page.getByRole('button', {name: 'Cymraeg'}).click();
  await expect(page.locator('xuilib-terms-and-conditions')).toContainText('Testun synthetig');
  await page.getByRole('button', {name: 'English'}).click();
  await expect(page.locator('xuilib-terms-and-conditions')).toContainText('<strong>Synthetic text</strong>');
});


test('translated HTML is rendered through Angular sanitization', async ({page}) => {
  await page.goto('/terms-display');
  await page.getByRole('button', {name: 'Trace sanitizer'}).click();
  await page.getByRole('button', {name: 'Cymraeg'}).click();
  const content = page.locator('xuilib-terms-and-conditions');
  await expect(page.getByTestId('sanitized-input')).toContainText('Telerau synthetig');
  await expect(content.locator('strong')).toHaveText('Telerau synthetig');
  await expect(content.locator('script')).toHaveCount(0);
});
