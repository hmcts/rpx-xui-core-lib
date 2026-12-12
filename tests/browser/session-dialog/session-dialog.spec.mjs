import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('session dialog displays projected content and preserves close output', async ({ page }) => {
  await page.goto('/session-dialog');
  const opener = page.getByRole('button', { name: 'Open session dialog' });
  await opener.focus();
  await expect(opener).toBeFocused();
  await opener.press('Enter');
  const dialog = page.locator('xuilib-session-dialog dialog');
  await expect(dialog).toBeVisible();
  await expect.soft(dialog).not.toHaveAttribute('role');
  await expect.soft(dialog).not.toHaveAttribute('tabindex');
  await expect(page.getByRole('dialog', { name: 'We are about to sign you out' })).toBeVisible();
  await expect(dialog).toHaveCSS('margin-top', '30px');
  await expect(dialog.getByText('For your security, sign out in 30 seconds.')).toBeVisible();
  await page.getByRole('button', { name: 'Invoke close' }).click();
  await expect(page.getByText('Close events: 1')).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay signed in' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open session dialog' })).toBeFocused();
});

test('CommonLib coverage session dialog presents the source timeout content and offset', async ({ page }) => {
  await page.goto('/session-dialog?commonlibCoverage=true');
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });

  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toHaveCSS('margin-top', '40px');
  await expect(dialog).toContainText('Your session will end soon.');
});

test('session dialog translates the sign-out message', async ({ page }) => {
  await page.goto('/session-dialog');
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const response = page.waitForResponse('**/translations/cy');
  await page.getByRole('button', { name: 'Cymraeg' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.locator('xuilib-session-dialog')).toContainText('Rydym ar fin eich allgofnodi');
  await expect(page.getByRole('dialog', { name: 'Rydym ar fin eich allgofnodi' })).toBeVisible();
});

test('session dialog passes serious accessibility checks', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await page.goto('/session-dialog');
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const result = await new AxeBuilder({ page }).include('xuilib-session-dialog').analyze();
  expect(result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
});


test('session dialog is modal and keeps keyboard focus away from background', async ({ page }) => {
  await page.goto('/session-dialog');
  const opener = page.getByRole('button', { name: 'Open session dialog' });
  await opener.focus();
  await expect(opener).toBeFocused();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element => element.matches(':modal'))).toBe(true);
  expect(await dialog.evaluate(element => element.contains(document.activeElement) || element === document.activeElement)).toBe(true);
  const background = page.getByRole('button', { name: 'Background action' });
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    await expect(opener).not.toBeFocused();
    await expect(background).not.toBeFocused();
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Shift+Tab');
    await expect(opener).not.toBeFocused();
    await expect(background).not.toBeFocused();
  }
  await opener.evaluate(element => element.focus());
  await expect(opener).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(page.getByText('Close events: 0')).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'We are about to sign you out' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});


test('destroying the dialog after its opener is removed does not restore focus to a detached node', async ({ page }) => {
  await page.goto('/session-dialog');
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  await page.getByRole('button', { name: 'Remove opener and close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open session dialog' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Background action' }).click();
  await expect(page.getByText('Background clicks: 1')).toBeVisible();
});

test('nested modal restoration returns focus to its own opener', async ({ page }) => {
  await page.goto('/session-dialog');
  const opener = page.getByRole('button', { name: 'Open session dialog' });
  await opener.focus();
  await expect(opener).toBeFocused();
  await opener.press('Enter');
  const first = page.getByRole('dialog').first();
  const openSecond = first.getByRole('button', { name: 'Open second dialog' });
  await openSecond.focus();
  await expect(openSecond).toBeFocused();
  await openSecond.press('Enter');
  const second = page.getByRole('dialog').last();
  expect(await second.evaluate(element => element.matches(':modal'))).toBe(true);
  await second.getByRole('button', { name: 'Close second dialog' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(openSecond).toBeFocused();
});

test('session dialog preserves the legacy viewport layout while using native modality', async ({ page }) => {
  for (const { width, height, expectedX, expectedWidth, expectedHeight } of [
    { width: 1280, height: 900, expectedX: 318, expectedWidth: 644, expectedHeight: null },
    { width: 390, height: 844, expectedX: 0, expectedWidth: 390, expectedHeight: 844 },
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/session-dialog');
    await page.getByRole('button', { name: 'Open session dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });
    await expect(dialog).toBeVisible();
    const geometry = await dialog.evaluate(element => {
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height, modal: element.matches(':modal'), focusInside: element.contains(document.activeElement), backdrop: getComputedStyle(element, '::backdrop').backgroundColor };
    });
    expect.soft(geometry.x).toBeCloseTo(expectedX, 0);
    expect.soft(geometry.y).toBeCloseTo(30, 0);
    expect.soft(geometry.width).toBeCloseTo(expectedWidth, 0);
    if (expectedHeight !== null) expect.soft(geometry.height).toBeCloseTo(expectedHeight, 0);
    expect.soft(geometry.modal).toBe(true);
    expect.soft(geometry.focusInside).toBe(true);
    expect.soft(geometry.backdrop).toBe('rgba(0, 0, 0, 0)');
  }
});


test('session dialog remains visible when a long page is scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/session-dialog');
  await page.addStyleTag({ content: 'body { min-height: 3000px; }' });
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });
  await expect(dialog).toBeVisible();
  const before = await dialog.boundingBox();
  await page.mouse.move(1100, 700);
  await page.mouse.wheel(0, 1000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  const after = await dialog.boundingBox();
  expect(after.y).toBeCloseTo(before.y, 0);
  await expect(dialog.getByRole('button', { name: 'Stay signed in' })).toBeInViewport();
});

test('session dialog keeps tall content reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/session-dialog');
  await page.addStyleTag({ content: '.gem-c-modal-dialogue__content { padding-top: 1000px !important; }' });
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toHaveCount(0);
});


test('session dialog with a large top offset remains usable in a short viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 300 });
  await page.goto('/session-dialog');
  await page.getByRole('button', { name: 'Use large top offset' }).click();
  await page.getByRole('button', { name: 'Open session dialog' }).click();
  const dialog = page.getByRole('dialog', { name: 'We are about to sign you out' });
  await expect(dialog).toHaveCSS('margin-top', '150px');
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toHaveCount(0);
});
