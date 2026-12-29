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

for (const scenario of [
  { role: 'caseworker-divorce', headings: ['Divorce service notice', 'Shared service notice'] },
  { role: 'caseworker-probate', headings: ['Probate service notice', 'Shared service notice'] },
  { role: 'caseworker-civil', headings: [] },
  { role: 'none', headings: [] }
]) {
  test(`L1 role filtering selects only eligible messages for ${scenario.role}`, async ({ page }) => {
    await page.goto(`/service-messages?set=roles&role=${scenario.role}`);
    await expect(page.locator('xuilib-service-message h2')).toHaveText(scenario.headings);
    await expect(page.locator('xuilib-service-message')).toHaveCount(scenario.headings.length);
  });
}

test('L1 a single wildcard message is eligible without user roles', async ({ page }) => {
  await page.goto('/service-messages?set=wildcard&role=none');
  await expect(page.locator('xuilib-service-message h2')).toHaveText('Notice for everyone');
  await expect(page.locator('xuilib-service-message')).toHaveCount(1);
});

test('L1 date windows exclude future, expired and exact-start messages while including the exact end', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-13T12:00:00Z'));
  await page.goto('/service-messages?set=dates');
  await expect(page.locator('xuilib-service-message h2')).toHaveText([
    'Active dated notice', 'Undated notice', 'No start date notice', 'No end date notice', 'Ends exactly now'
  ]);
  await expect(page.locator('xuilib-service-message')).toHaveCount(5);
});

test('L1 dismissal cookies isolate message sets even when they contain the same message', async ({ page, context }) => {
  await page.goto('/service-messages?set=multi');
  const first = page.locator('xuilib-service-message').filter({ hasText: 'Primary maintenance notice' });
  const sibling = page.locator('xuilib-service-message').filter({ hasText: 'Sibling service notice' });
  await first.getByRole('button', { name: 'Hide message' }).click();
  const dismissedValue = encodeURIComponent(JSON.stringify(['Primary maintenance notice']));
  await expect.poll(async () => (await context.cookies()).find(cookie => cookie.name === 'core-test-hidden')?.value)
    .toBe(dismissedValue);

  await page.goto('/service-messages?set=isolated');
  const isolated = page.locator('xuilib-service-message');
  await expect(isolated).toHaveCount(1);
  await isolated.getByRole('button', { name: 'Hide message' }).click();
  await expect.poll(async () => (await context.cookies()).find(cookie => cookie.name === 'core-test-hidden-isolated')?.value)
    .toBe(dismissedValue);
  await page.reload();
  await expect(isolated).toHaveCount(0);

  await page.goto('/service-messages?set=multi');
  await expect(first).toHaveCount(0);
  await expect(sibling).toBeVisible();
});

test('L1 service messages preserve safe bilingual markup and strip unsafe markup', async ({ page }) => {
  await page.goto('/service-messages?set=bilingual');
  const messages = page.locator('xuilib-service-message');
  await expect(messages).toHaveCount(2);
  await expect(messages.nth(0).locator('h2').nth(0).locator('strong')).toHaveText('planned maintenance');
  await expect(messages.nth(0).locator('h2').nth(1)).toHaveText('Mae gwaith cynnal a chadw ar gael.');
  await expect(messages.nth(0).locator('h2').nth(1).locator('strong')).toHaveText('gwaith cynnal a chadw');
  await expect(messages.locator('script, [onerror]')).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, '__unsafeEnglish'))).toBeUndefined();
});

test('L1 standalone messages retain safe bilingual HTML and sanitize scripts, event handlers and javascript URLs', async ({ page }) => {
  await page.goto('/service-messages?fixture=standalone');
  const message = page.locator('xuilib-service-message');
  const localizedHeadings = message.locator('.hmcts-banner__message > h2');
  const english = localizedHeadings.nth(0);
  const welsh = localizedHeadings.nth(1);
  await expect(english.locator('strong').first()).toHaveText('Safe English notice');
  await expect(welsh.locator('em').first()).toHaveText('Hysbysiad Cymraeg');
  await expect(message.getByRole('link', { name: 'Read service details' })).toHaveAttribute('href', '/coverage');
  await expect(message.locator('script, [onclick], [id="removed"], [style]')).toHaveCount(0);
  const allowedTags = ['a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ol', 'li', 'p', 'span', 'strong', 'u', 'ul', 'li'];
  for (const localizedMessage of [english, welsh]) {
    await expect.poll(() => localizedMessage.locator('.allowed-tags').evaluate(element =>
      Array.from(element.querySelectorAll('*'), child => child.tagName.toLowerCase())
    )).toEqual(allowedTags);
    await expect(localizedMessage.locator('.allowed-tags')).toHaveAttribute('aria-label', /Allowed (English|Welsh) markup/);
    await expect(localizedMessage.locator('.allowed-tags a[href="/details"]')).toHaveAttribute('rel', 'nofollow');
  }
  const safeLink = english.getByRole('link', { name: 'Read service details' });
  await expect(safeLink).toHaveAttribute('class', 'safe-link');
  await expect(safeLink).toHaveAttribute('aria-label', 'Read service details');
  await expect(safeLink).toHaveAttribute('title', 'Read service details');
  await expect(safeLink).toHaveAttribute('target', '_blank');
  await expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(english.locator('.allowed-tags p.notice')).toHaveAttribute('aria-label', 'Notice content');
  await expect(english.locator('.allowed-tags p.notice')).toHaveAttribute('title', 'Notice');
  const unsafeLink = message.locator('a').filter({ hasText: 'Unsafe link fixture' });
  await expect(unsafeLink).toBeVisible();
  expect(await unsafeLink.getAttribute('href')).toBeNull();
  await expect(page.getByTestId('hide-events')).toHaveText('0');
});

test('L1 standalone keyboard dismissal emits the complete supplied key exactly once', async ({ page }) => {
  await page.goto('/service-messages?fixture=standalone');
  const hide = page.locator('xuilib-service-message').getByRole('button', { name: 'Hide message' });
  await hide.focus();
  await expect(hide).toBeFocused();
  await hide.press('Enter');
  await expect(page.locator('xuilib-service-message')).toHaveCount(0);
  await expect(page.getByTestId('hide-events')).toHaveText('1');
  await expect(page.getByTestId('hidden-message-key')).toHaveText(JSON.stringify({
    index: 40,
    roles: '.+',
    message_en: '<strong>Safe English notice</strong> <a aria-label="Read service details" class="safe-link" href="/coverage" rel="help" target="_blank" title="Read service details" id="removed" style="color:red" onclick="void 0">Read service details</a>' +
      '<div class="allowed-tags" aria-label="Allowed English markup"><a href="/details" rel="nofollow">a</a><b>b</b><br><div>d</div><em>e</em>' +
      '<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6><li>i</li><ol><li>o</li></ol>' +
      '<p class="notice" title="Notice" aria-label="Notice content" id="removed" style="color:red">p</p>' +
      '<span>s</span><strong>strong</strong><u>u</u><ul><li>u</li></ul></div>' +
      '<script>void 0</script><a href="javascript:void(0)" onclick="void 0">Unsafe link fixture</a>',
    message_cy: '<em>Hysbysiad Cymraeg</em><div class="allowed-tags" aria-label="Allowed Welsh markup">' +
      '<a href="/details" rel="nofollow">a</a><b>b</b><br><div>d</div><em>e</em><h1>1</h1><h2>2</h2><h3>3</h3>' +
      '<h4>4</h4><h5>5</h5><h6>6</h6><li>i</li><ol><li>o</li></ol><p>p</p><span>s</span>' +
      '<strong>strong</strong><u>u</u><ul><li>u</li></ul></div><script>void 0</script>'
  }));
});

for (const scenario of [
  { set: 'invalid-start', message: 'Invalid start date. Message index: 30' },
  { set: 'invalid-end', message: 'Invalid end date. Message index: 31' },
  { set: 'inverted', message: 'The start date is greater than the end date. Message index: 32' }
]) {
  test(`L1 ${scenario.set} configuration excludes the banner and shows its exact warning`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-13T12:00:00Z'));
    await page.goto(`/service-messages?set=${scenario.set}`);
    await expect(page.locator('.hmcts-banner__message p')).toHaveText(scenario.message);
    await expect(page.locator('xuilib-service-message')).toHaveCount(0);
  });
}
