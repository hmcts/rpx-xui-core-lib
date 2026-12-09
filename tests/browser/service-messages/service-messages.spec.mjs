import { tabKey } from '../keyboard.mjs';
import { test, expect } from '@playwright/test';

test('renders sanitized message and dismisses it with the keyboard across reloads', async ({ page, browserName }) => {
  await page.goto('/service-messages');
  const message = page.locator('xuilib-service-message');
  await expect(message.locator('strong')).toHaveText('available');
  await expect(message.locator('[onerror]')).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, "serviceMessageExecuted"))).toBeUndefined();
  await page.keyboard.press(tabKey(browserName));
  const hide = page.getByRole('button', { name: 'Hide message' });
  await expect(hide).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(message).toHaveCount(0);
  await page.reload();
  await expect(message).toHaveCount(0);
});

test('keyboard dismissal preserves a sibling service message until it is dismissed too', async ({ page, context }) => {
  await page.goto('/service-messages?multi');
  const messages = page.locator('xuilib-service-message');
  const first = messages.filter({ hasText: 'Primary maintenance notice' });
  const sibling = messages.filter({ hasText: 'Sibling service notice' });
  await expect(messages).toHaveCount(2);
  await expect(first).toBeVisible();
  await expect(sibling).toBeVisible();

  const firstDismiss = first.getByRole('button', { name: 'Hide message' });
  await firstDismiss.focus();
  await expect(firstDismiss).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first).toHaveCount(0);
  await expect(sibling).toBeVisible();

  const dismissedCookie = () => context.cookies().then(cookies => cookies.find(cookie => cookie.name === 'core-test-hidden'));
  await expect.poll(async () => (await dismissedCookie())?.value)
    .toBe(encodeURIComponent(JSON.stringify(['Primary maintenance notice'])));
  const firstDismissal = await dismissedCookie();
  expect(firstDismissal).toMatchObject({ path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' });

  await page.reload();
  await expect(first).toHaveCount(0);
  await expect(sibling).toBeVisible();
  await sibling.getByRole('button', { name: 'Hide message' }).click();
  await expect(messages).toHaveCount(0);
  await expect.poll(async () => (await dismissedCookie())?.value)
    .toBe(encodeURIComponent(JSON.stringify(['Primary maintenance notice', 'Sibling service notice'])));

  await page.reload();
  await expect(messages).toHaveCount(0);
});

test('service messages have no automated accessibility violations', async ({ page }) => {
  await page.goto('/service-messages');
  await expect(page.getByRole('button', { name: 'Hide message' })).toBeVisible();
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const result = await new AxeBuilder({ page }).include('xuilib-service-messages').analyze();
  expect(result.violations).toEqual([]);
});

test('a corrupt dismissal cookie does not hide service messages', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'core-test-hidden', value: '%not-json', url: baseURL }]);
  await page.goto('/service-messages');
  await expect(page.getByRole('button', { name: 'Hide message' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide message' }).click();
  await expect(page.locator('xuilib-service-message')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('xuilib-service-message')).toHaveCount(0);
});
