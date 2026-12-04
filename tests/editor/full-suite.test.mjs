import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('full local suite requires source, selective-loading and packed editor checks', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const commands = manifest.scripts['test:all:sequence'].split(' && ');
  const expected = ['node scripts/run-evidence-lane.mjs editorUnit test:editor', 'yarn test:editor:loading', 'yarn test:editor:packed'];
  const editor = commands.indexOf(expected[0]);
  const i18n = commands.indexOf('node scripts/run-evidence-lane.mjs i18nUnit test:i18n');
  const host = commands.indexOf('yarn build:host');
  const packaged = commands.indexOf('node scripts/run-evidence-lane.mjs package test:package');
  assert.ok(i18n >= 0 && i18n < editor, 'Translation must precede the native Editor lane');
  assert.ok(host >= 0 && editor < host, 'native Editor failures must precede host/browser/package work');
  for (const command of expected.slice(1)) {
    assert.ok(packaged >= 0 && packaged < commands.indexOf(command), `${command} needs the verified package first`);
  }
  const gate = commands.indexOf('node scripts/check-lane-contracts.mjs');
  assert.ok(gate >= 0);
  for (const command of expected) {
    assert.equal(commands.filter(entry => entry === command).length, 1, `${command} must run exactly once`);
    assert.ok(commands.indexOf(command) < gate, `${command} must run before the contract gate`);
  }
});
