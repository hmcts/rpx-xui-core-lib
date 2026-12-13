import { expect, test } from '@playwright/test';
test('session storage isolates tabs, persists across reload, supports remove-after-read, and clears synthetic state', async ({ context }) => {
  const first = await context.newPage(); const second = await context.newPage();
  await Promise.all([first.goto('/session-storage'), second.goto('/session-storage')]);
  await Promise.all([first.waitForFunction(() => Boolean(window.sessionStorageProbe)), second.waitForFunction(() => Boolean(window.sessionStorageProbe))]);
  await first.evaluate(() => window.sessionStorageProbe.setItem('synthetic-key', 'synthetic-value'));
  expect(await second.evaluate(() => window.sessionStorageProbe.getItem('synthetic-key'))).toBeNull();

  await first.reload();
  await first.waitForFunction(() => Boolean(window.sessionStorageProbe));
  expect(await first.evaluate(() => window.sessionStorageProbe.getItem('synthetic-key'))).toBe('synthetic-value');
  expect(await first.evaluate(() => window.sessionStorageProbe.getItem('synthetic-key', true))).toBe('synthetic-value');

  await first.reload();
  await first.waitForFunction(() => Boolean(window.sessionStorageProbe));
  expect(await first.evaluate(() => window.sessionStorageProbe.getItem('synthetic-key'))).toBeNull();

  await first.evaluate(() => {
    window.sessionStorageProbe.setItem('synthetic-key', 'synthetic-value');
    window.sessionStorageProbe.setItem('synthetic-other-key', 'synthetic-other-value');
    window.sessionStorageProbe.clear();
  });
  expect(await first.evaluate(() => window.sessionStorageProbe.getItem('synthetic-key'))).toBeNull();
  expect(await first.evaluate(() => window.sessionStorageProbe.getItem('synthetic-other-key'))).toBeNull();
});
