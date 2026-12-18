import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light',
  timezoneId: 'Europe/London', reducedMotion: 'reduce', video: 'off', trace: 'retain-on-failure' });

// Keep this file sequential when imported by the parallel main browser suite.
test.describe.configure({ mode: 'default' });

test.beforeAll(async ({ browser }, testInfo) => {
  const profile = `${process.platform}-${process.arch}`;
  expect(['darwin-arm64', 'linux-x64'], 'Use an approved OS/architecture baseline; never reuse another platform PNG').toContain(profile);
  const nodeOverride = process.env.CORE_VISUAL_EXPECTED_NODE_VERSION;
  if (nodeOverride) {
    expect(profile, 'the explicit Node override is only for the pinned Linux visual container').toBe('linux-x64');
    expect(nodeOverride, 'the Linux visual container has one reviewed Node pin').toBe('24.22.2');
  }
  const expectedNode = (nodeOverride
    || readFileSync(new URL('../../.nvmrc', import.meta.url), 'utf8').trim()).replace(/^v/, '');
  expect(process.version).toBe(`v${expectedNode}`);
  if (process.env.CI) expect(testInfo.config.updateSnapshots, 'CI must compare reviewed PNGs without authoring').toBe('none');
  await testInfo.attach('visual-platform', { body: JSON.stringify({ profile, node: process.version, browser: browser.version(),
    viewport: '1280x800', scale: 1, font: 'GDS Transport', scope: 'Private gallery foundation; not every consumer theme' }, null, 2), contentType: 'application/json' });
});

for (const language of [
  { id: 'en', locale: 'en-GB', label: 'Synthetic name', hint: 'Synthetic hint', error: 'Synthetic error' },
  { id: 'cy', locale: 'cy-GB', label: 'Enw synthetig', hint: 'Awgrym synthetig', error: 'Gwall synthetig' },
]) {
  test.describe(`Visual input ${language.id}`, () => {
    test.use({ locale: language.locale });
    for (const state of ['normal', 'focus', 'error']) {
      test(`preserves ${language.id} ${state} label, hint and control layout`, async ({ page }) => {
        const fontResponses = [];
        page.on('response', response => {
          if (response.request().resourceType() === 'font') fontResponses.push({ url: response.url(), status: response.status() });
        });
        await page.goto('/gov-input');
        if (language.id === 'cy') await page.getByRole('button', { name: 'Cymraeg', exact: true }).click();
        const input = page.getByRole('textbox', { name: language.label, exact: true });
        await expect(input).toBeVisible();
        await input.fill('Synthetic value');
        await expect(page.locator('#synthetic-name-hint')).toHaveText(language.hint);
        const group = page.getByTestId('input-visual-region');
        if (state === 'error') {
          await page.getByRole('button', { name: 'Show error', exact: true }).click();
          await expect(input).toHaveAttribute('aria-invalid', 'true');
          await expect(page.locator('#synthetic-name-error')).toContainText(language.error);
        } else {
          await expect(input).toHaveAttribute('aria-invalid', 'false');
          await expect(page.locator('#synthetic-name-error')).toHaveCount(0);
        }
        if (state === 'focus') {
          await input.focus();
          await expect(input).toBeFocused();
        } else {
          await input.blur();
          await expect(input).not.toBeFocused();
        }
        await expect(page.getByTestId('form-value')).toHaveText('Synthetic value');
        const fonts = await page.evaluate(async () => {
          await document.fonts.ready;
          return (await document.fonts.load('19px "GDS Transport"')).map(font => ({ family: font.family, status: font.status }));
        });
        expect(fonts).toContainEqual({ family: 'GDS Transport', status: 'loaded' });
        await expect(input).toHaveCSS('font-family', /GDS Transport/);
        expect(fontResponses.length).toBeGreaterThan(0);
        for (const font of fontResponses) {
          expect(new URL(font.url).origin).toBe(new URL(page.url()).origin);
          expect(new URL(font.url).pathname).toMatch(/^\/assets\/fonts\/[^/]+\.woff2?$/);
          expect(font.status).toBe(200);
        }
        await expect(group).toHaveScreenshot([process.arch, `gov-input-${language.id}-${state}.png`], {
          animations: 'disabled', caret: 'hide', scale: 'css', threshold: 0, maxDiffPixels: 0,
        });
      });
    }
  });
}
