import { tabKey } from '../keyboard.mjs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('contact details show optional fields and translate labels', async ({ page }) => {
  await page.goto('/contact');
  const contact = page.locator('xuilib-contact-details');
  await expect(contact.locator('.contact-details')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show contact' }).click();
  await expect(contact.getByRole('heading', { name: 'Help desk' })).toBeVisible();
  await expect(contact.locator('.hmcts-badge')).toHaveClass('hmcts-badge hmcts-badge--blue');
  await expect(contact.getByRole('link', { name: 'help@example.test' })).toHaveAttribute('href', 'mailto:help@example.test');
  await expect(contact.getByRole('link', { name: 'Support site' })).toHaveAttribute('href', 'https://example.test/help');
  await expect(contact.locator('.phone')).toHaveText('Phone: 0300 123 4567');
  await expect(contact.locator('.opening-times')).toHaveText('Opening times: Monday to Friday');
  await page.route('**/translations/cy', async route => {
    const response = await route.fetch();
    const json = await response.json();
    delete json.translations['Help desk'];
    await route.fulfill({ response, json });
  });
  const response = page.waitForResponse(candidate =>
    candidate.url().endsWith('/translations/cy') && candidate.request().postDataJSON()?.phrases?.includes('Help desk')
  );
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  const requestedHelpDesk = await response;
  expect(requestedHelpDesk.status()).toBe(200);
  expect(await requestedHelpDesk.json()).not.toHaveProperty(['translations', 'Help desk']);
  await expect(contact.locator('.phone')).toHaveText('Ffôn: 0300 123 4567');
  await expect(contact.getByRole('heading', { name: 'Help desk', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear contact' }).click();
  await expect(contact.locator('.contact-details')).toHaveCount(0);
  await page.getByRole('button', { name: 'Partial contact' }).click();
  await expect(contact.getByRole('heading', { name: 'Help desk' })).toBeVisible();
  await expect(contact.locator('.hmcts-badge')).toHaveText('Open');
  await expect(contact.locator('.opening-times')).toContainText('Monday to Friday');
  await expect(contact.locator('.email')).toHaveCount(0);
  await expect(contact.locator('.phone')).toHaveCount(0);
  await expect(contact.locator('.contactDetails')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
});

test('contact details translate text values and preserve phone, email, and contact destinations', async ({ page }) => {
  await page.goto('/contact');
  const contact = page.locator('xuilib-contact-details');
  await page.getByRole('button', { name: 'Show contact' }).click();
  await expect(contact.getByRole('heading', { name: 'Help desk' })).toBeVisible();

  const translations = {
    'Help desk': 'Canolfan gymorth',
    Open: 'Ar agor',
    'Support site': 'Safle cymorth',
    'Monday to Friday': 'Dydd Llun i ddydd Gwener',
  };
  await page.route('**/translations/cy', route => route.fulfill({ json: { translations } }));
  const translatedResponse = page.waitForResponse(response =>
    response.url().endsWith('/translations/cy')
      && response.request().postDataJSON()?.phrases?.includes('Monday to Friday'),
  );
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await translatedResponse).status()).toBe(200);

  await expect(contact.getByRole('heading', { name: 'Canolfan gymorth' })).toBeVisible();
  await expect(contact.locator('.hmcts-badge')).toHaveText('Ar agor');
  await expect(contact.getByRole('link', { name: 'Safle cymorth' })).toHaveAttribute('href', 'https://example.test/help');
  await expect(contact.locator('.phone')).toHaveText('Phone: 0300 123 4567');
  await expect(contact.locator('.opening-times')).toHaveText('Opening times: Dydd Llun i ddydd Gwener');
  await expect(contact.getByRole('link', { name: 'help@example.test' })).toHaveAttribute('href', 'mailto:help@example.test');
});

test('contact links are keyboard reachable and remain accessible through data changes', async ({ page, browserName }) => {
  await page.goto('/contact');
  await expect(page.getByRole('button', { name: 'Show contact' })).toBeVisible();
  await page.keyboard.press(tabKey(browserName));
  await expect(page.getByRole('button', { name: 'Show contact' })).toBeFocused();
  await page.keyboard.press('Enter');
  const contact = page.locator('xuilib-contact-details');
  await expect(contact.getByRole('heading', { name: 'Help desk' })).toBeVisible();
  for (const name of ['Cymraeg', 'Clear contact', 'Partial contact']) {
    await page.keyboard.press(tabKey(browserName));
    await expect(page.getByRole('button', { name })).toBeFocused();
  }
  await page.keyboard.press(tabKey(browserName));
  const email = contact.getByRole('link', { name: 'help@example.test' });
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('href', 'mailto:help@example.test');
  await page.keyboard.press(tabKey(browserName));
  const support = contact.getByRole('link', { name: 'Support site' });
  await expect(support).toBeFocused();
  await expect(support).toHaveAttribute('href', 'https://example.test/help');
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Partial contact' }).click();
  await expect(contact.getByRole('link')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Clear contact' }).click();
  await expect(contact.locator('.contact-details')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show contact' }).click();
  await expect(contact.getByRole('link')).toHaveCount(2);
  await page.route('https://example.test/help', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Support</title>' }));
  for (let step = 0; step < 5; step++) await page.keyboard.press(tabKey(browserName));
  await expect(support).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('https://example.test/help');
});
