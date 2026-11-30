import test from 'node:test';
import assert from 'node:assert/strict';
import { tabKey } from './browser/keyboard.mjs';

test('Mac WebKit keyboard navigation includes buttons and checkboxes in both directions', () => {
  assert.equal(tabKey('webkit', false, 'darwin'), 'Alt+Tab');
  assert.equal(tabKey('webkit', true, 'darwin'), 'Alt+Shift+Tab');
});
test('Chromium and Firefox preserve ordinary keyboard navigation on Mac and Linux', () => {
  for (const engine of ['chromium', 'firefox']) {
    assert.equal(tabKey(engine, false, 'darwin'), 'Tab');
    assert.equal(tabKey(engine, true, 'darwin'), 'Shift+Tab');
    assert.equal(tabKey(engine, false, 'linux'), 'Tab');
    assert.equal(tabKey(engine, true, 'linux'), 'Shift+Tab');
  }
});
test('WebKit on Linux keeps ordinary Tab rather than adopting the Mac preference', () => {
  assert.equal(tabKey('webkit', false, 'linux'), 'Tab');
  assert.equal(tabKey('webkit', true, 'linux'), 'Shift+Tab');
});
