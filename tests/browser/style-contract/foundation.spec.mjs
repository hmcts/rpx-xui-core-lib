import { expect, test } from '@playwright/test';

// These values belong to the private gallery's pinned GOV.UK baseline, not every consumer theme.
test('gallery foundation styles the public input focus and validation states', async ({ page }) => {
  await page.goto('/gov-input');
  const input = page.getByRole('textbox', { name: 'Synthetic name' });
  await input.fill('Preserved form value');
  await expect(page.getByTestId('form-value')).toHaveText('Preserved form value');
  await expect(input).toHaveCSS('border-top-width', '2px');
  await expect(input).toHaveCSS('border-top-style', 'solid');
  await expect(input).toHaveCSS('font-family', /GDS Transport/);

  await input.focus();
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS('outline-width', '3px');
  await expect(input).toHaveCSS('outline-style', 'solid');

  await page.getByRole('button', { name: 'Show error', exact: true }).click();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#synthetic-name-error')).toBeVisible();
  const errorColour = 'rgb(212, 53, 28)';
  await expect(page.locator('#synthetic-name-error .govuk-error-message')).toHaveCSS('color', errorColour);
  await expect(input).toHaveCSS('border-top-color', errorColour);
  await expect(page.getByTestId('form-value')).toHaveText('Preserved form value');

  await page.getByRole('button', { name: 'Clear error', exact: true }).click();
  await expect(input).toHaveAttribute('aria-invalid', 'false');
  await expect(page.locator('#synthetic-name-error')).toHaveCount(0);
  await expect(input).not.toHaveCSS('border-top-color', errorColour);
});

test('gallery foundation loads its declared font and image assets locally', async ({ page }) => {
  const fonts = [];
  page.on('response', response => {
    if (response.request().resourceType() === 'font') fonts.push({ url: response.url(), status: response.status() });
  });
  await page.goto('/gov-input');
  await expect(page.getByRole('textbox', { name: 'Synthetic name' })).toHaveCSS('font-family', /GDS Transport/);
  const loadedFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return (await document.fonts.load('19px "GDS Transport"')).map(font => ({ family: font.family, status: font.status }));
  });
  expect(loadedFonts).toContainEqual({ family: 'GDS Transport', status: 'loaded' });

  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) {
    expect(new URL(font.url).origin).toBe(new URL(page.url()).origin);
    expect(new URL(font.url).pathname).toMatch(/^\/assets\/fonts\/[^/]+\.woff2?$/);
    expect(font.status).toBe(200);
  }
  const crest = await page.request.get('/assets/images/govuk-crest.svg');
  expect(crest.status()).toBe(200);
  expect(crest.headers()['content-type']).toMatch(/image\/svg\+xml/);
  expect(await crest.text()).toContain('<svg');
});
