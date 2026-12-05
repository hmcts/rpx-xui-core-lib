import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const mermaid = createRequire(require.resolve('mermaid'));

test('Mermaid sanitizer does not reconstruct a template expression when sanitized HTML is reparsed', async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  await context.tracing.start({ snapshots: true, sources: true });
  try {
    const page = await context.newPage();
    await page.addScriptTag({ path: join(dirname(mermaid.resolve('dompurify')), 'purify.js') });
    const result = await page.evaluate(() => {
      const purifier = Reflect.get(window, 'DOMPurify');
      const clean = purifier.sanitize('<form><div>{</form><form>{syntheticMarker}</form>}', { SAFE_FOR_TEMPLATES: true });
      const container = document.createElement('div');
      container.innerHTML = clean;
      return { version: purifier.version, text: container.textContent };
    });
    assert.doesNotMatch(result.text, /\{\{syntheticMarker\}\}/, `DOMPurify ${result.version} rebuilt a template expression`);
    assert.equal(result.version, '3.5.0');
  } catch (error) {
    const trace = resolve('test-results/tooling-dompurify/trace.zip');
    await mkdir(dirname(trace), { recursive: true });
    await context.tracing.stop({ path: trace });
    console.error(`DOMPurify regression trace: ${trace}`);
    throw error;
  } finally {
    await browser.close();
  }
});
