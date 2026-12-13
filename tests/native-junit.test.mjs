import { evidenceContext } from '../scripts/check-contracts.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { junitCases, prepareNativeJUnit, recordNativeJUnit, verifyNativeJUnitReceipt, writeJestJUnit, xmlText, verifyVitestJUnitPair } from '../scripts/native-junit.mjs';
import { collectVitestResults } from './reporters/vitest-evidence-reporter.mjs';
import { runUnitLayers, unitLayers } from '../scripts/run-unit-suite.mjs';

const title = 'actual native identity <&> ŵ 😀';
const write = (root, path, value) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), value); };
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'core-native-junit-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, '.gitignore', 'test-results/\n');
  write(root, 'tests/contracts.json', JSON.stringify({ refDataUnit: { report: 'test-results/ref-data.tap', required: [title] } }));
  write(root, 'fixture.test.mjs', `import { test } from 'node:test'; import assert from 'node:assert/strict'; test(${JSON.stringify(title)}, () => assert.equal(1, 1));`);
  execFileSync('/usr/bin/git', ['init', '-q'], { cwd: root });
  execFileSync('/usr/bin/git', ['add', '.'], { cwd: root });
  execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '--no-verify', '-qm', 'fixture'], { cwd: root });
  return root;
}
function produce(root) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-reporter-destination=test-results/ref-data.tap',
    '--test-reporter=junit', '--test-reporter-destination=test-results/native-junit/refDataUnit.xml', 'fixture.test.mjs'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

const validXml = '<testsuites><testcase classname="native" name="one"/></testsuites>';
for (const [name, xml] of [
  ['empty document', ''], ['empty cases', '<testsuites/>'], ['malformed XML', '<testsuites><testcase></testsuites>'],
  ['multiple roots', validXml + validXml], ['document type', '<!DOCTYPE testsuites>' + validXml],
  ['invalid control', validXml.replace('one', 'o\u0000ne')], ['lone surrogate', validXml.replace('one', '\ud800')],
  ['bare ampersand', validXml.replace('one', 'bad & value')],
  ['raw attribute less-than', validXml.replace('one', 'bad < value')],
  ['missing identity', '<testsuites><testcase name="one"/></testsuites>'],
  ['duplicate identity', '<testsuites><testcase classname="native" name="one"/><testcase classname="native" name="one"/></testsuites>']
]) test(`native JUnit rejects ${name}`, () => assert.throws(() => junitCases(xml)));

for (const status of ['failure', 'error', 'skipped']) {
  test(`native JUnit preserves unsuccessful ${status} as non-passing evidence`, () => {
    assert.equal(junitCases(validXml.replace('/>', `><${status}>Actual diagnostic</${status}></testcase>`))[0].passed, false);
  });
}

test('actual Node native JUnit and TAP retain identical Unicode case identity and bound artifacts', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  const receipt = recordNativeJUnit(root, preparation);
  assert.equal(receipt.cases, 1);
  assert.equal(junitCases(readFileSync(join(root, preparation.xml), 'utf8'))[0].name, title);
  assert.deepEqual(verifyNativeJUnitReceipt(root, 'refDataUnit'), receipt);
  assert.ok(receipt.native.sha256 && receipt.junit.sha256 && receipt.sourceSnapshot);
});

test('native JUnit preparation removes stale artifacts and missing producer output cannot pass', t => {
  const root = fixture(t);
  write(root, 'test-results/ref-data.tap', 'old native');
  write(root, 'test-results/native-junit/refDataUnit.xml', validXml);
  write(root, 'test-results/native-junit/refDataUnit.receipt.json', '{}');
  const preparation = prepareNativeJUnit(root, 'refDataUnit');
  for (const path of [preparation.native, preparation.xml, preparation.receipt]) assert.equal(existsSync(join(root, path)), false);
  assert.throws(() => recordNativeJUnit(root, preparation), /Missing fresh native artifact/);
});

test('native JUnit rejects a source change during an otherwise passing native invocation', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  write(root, 'fixture.test.mjs', '// changed source\n');
  assert.throws(() => recordNativeJUnit(root, preparation), /identity changed|Source changed/);
});

test('native JUnit rejects an XML case that was not executed by the native runner', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  write(root, preparation.xml, validXml);
  assert.throws(() => recordNativeJUnit(root, preparation), /differ from executed native cases/);
});

test('native JUnit rejects failed or skipped XML even when the separate native report passes', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  const xml = readFileSync(join(root, preparation.xml), 'utf8').replace('/>', '><skipped/></testcase>');
  write(root, preparation.xml, xml);
  assert.throws(() => recordNativeJUnit(root, preparation), /failed or skipped/);
});

test('native JUnit readback detects changed artifact bytes and stale run identity', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  recordNativeJUnit(root, preparation);
  const xml = readFileSync(join(root, preparation.xml), 'utf8');
  write(root, preparation.xml, xml + '\n');
  assert.throws(() => verifyNativeJUnitReceipt(root, 'refDataUnit'), /artifact changed/);
  write(root, preparation.xml, xml);
  const receipt = JSON.parse(readFileSync(join(root, preparation.receipt), 'utf8'));
  receipt.runId += '-stale';
  write(root, preparation.receipt, JSON.stringify(receipt));
  assert.throws(() => verifyNativeJUnitReceipt(root, 'refDataUnit'), /Stale native JUnit receipt/);
});

test('policy-bound native replay rejects substituted paths and rehashed skipped results', t => {
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  const original = recordNativeJUnit(root, preparation);
  const inventory = { report: preparation.native, required: [title] };
  assert.deepEqual(verifyNativeJUnitReceipt(root, 'refDataUnit', undefined, inventory), original);

  write(root, preparation.receipt, JSON.stringify({ ...original, junit: { ...original.junit, path: '/unrelated.xml' } }));
  assert.throws(() => verifyNativeJUnitReceipt(root, 'refDataUnit', undefined, inventory), /Unexpected native JUnit path/);

  const skipped = readFileSync(join(root, preparation.xml), 'utf8').replace('/>', '><skipped/></testcase>');
  write(root, preparation.xml, skipped);
  write(root, preparation.receipt, JSON.stringify({
    ...original, junit: { ...original.junit, sha256: createHash('sha256').update(skipped).digest('hex') },
  }));
  assert.throws(() => verifyNativeJUnitReceipt(root, 'refDataUnit', undefined, inventory), /failed or skipped/);
});

test('Jest native JUnit retains actual failure diagnostics and XML-safe astral text', t => {
  const root = fixture(t);
  const failure = 'Expected <value> & actual "ŵ 😀"\nAssertion stack\u0000tail';
  write(root, 'test-results/jest.json', JSON.stringify({ testResults: [{ name: '/repo/projects/core-lib/node/server/example.spec.ts', message: failure,
    assertionResults: [{ ancestorTitles: ['Node > policy'], title: 'retains <identity> 😀', fullName: 'Node > policy retains <identity> 😀', status: 'failed', duration: 17, failureMessages: [failure] }] }] }));
  writeJestJUnit(root, 'test-results/jest.json', 'test-results/jest.xml');
  const xml = readFileSync(join(root, 'test-results/jest.xml'), 'utf8');
  const [actual] = junitCases(xml);
  assert.equal(actual.name, 'Node > policy retains <identity> 😀');
  assert.equal(actual.passed, false);
  assert.ok(xml.includes('Assertion stack�tail') && xml.includes('&lt;value&gt; &amp; actual &quot;ŵ 😀&quot;'));
  assert.equal(xmlText('\ud800\u0000\t😀'), '��\t😀');
});

test('native unit composition stops on the first failed or interrupted lane', async t => {
  const root = fixture(t);
  for (const result of [{ status: 1 }, { status: null, signal: 'SIGTERM' }, { error: new Error('Cannot spawn native runner') }]) {
    let calls = 0;
    await assert.rejects(() => runUnitLayers(root, () => { calls++; return result; }));
    assert.equal(calls, 1);
    assert.equal(existsSync(join(root, 'test-results/native-junit/manifest.json')), false);
  }
});

test('native unit composition includes every registered product unit lane and no browser-driver or package lane', () => {
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const expected = Object.keys(inventory).filter(lane => !['package', 'browser', 'cacheBrowser', 'editorDrivers'].includes(lane));
  assert.deepEqual(unitLayers.map(([lane]) => lane).sort(), expected.sort());
  assert.equal(new Set(unitLayers.map(([lane]) => lane)).size, unitLayers.length);
  assert.ok(unitLayers.every(([, command]) => !/playwright|browser|package|packed|loading/.test(command)));
});


test('native Vitest JUnit compares actual hierarchy without losing literal title delimiters', t => {
  const root = fixture(t);
  const native = collectVitestResults([{ filepath: 'example.spec.ts', result: { state: 'pass' }, tasks: [{ type: 'suite', name: 'Suite > literal', tasks: [
    { type: 'test', name: 'retains <identity> ŵ 😀', result: { state: 'pass' } }
  ] }] }], [], [], 'passed');
  const required = native.tests.map(item => item.fullName);
  write(root, 'tests/contracts.json', JSON.stringify({ i18nUnit: { report: 'test-results/i18n/vitest.json', required } }));
  const preparation = prepareNativeJUnit(root, 'i18nUnit');
  write(root, preparation.native, JSON.stringify(native));
  write(root, preparation.xml, `<testsuites><testcase classname="native" name="${xmlText('Suite > literal > retains <identity> ŵ 😀')}"/></testsuites>`);
  assert.equal(recordNativeJUnit(root, preparation).cases, 1);
  const fresh = prepareNativeJUnit(root, 'i18nUnit');
  write(root, fresh.native, JSON.stringify(native));
  write(root, fresh.xml, `<testsuites><testcase classname="native" name="${xmlText(required[0])}"/></testsuites>`);
  assert.throws(() => recordNativeJUnit(root, fresh), /differ from executed native cases/);
});

test('native Jest initialization failure stays an XML error without inventing an executed case', t => {
  const root = fixture(t);
  write(root, 'test-results/jest.json', JSON.stringify({ wasInterrupted: true, testResults: [{
    name: '/repo/projects/core-lib/node/server/example.spec.ts', status: 'failed', message: 'Cannot initialize native suite', assertionResults: []
  }] }));
  writeJestJUnit(root, 'test-results/jest.json', 'test-results/jest.xml');
  const xml = readFileSync(join(root, 'test-results/jest.xml'), 'utf8');
  assert.ok(xml.includes('<error>Cannot initialize native suite</error>') && xml.includes('Jest run was interrupted'));
  assert.equal(xml.includes('<testcase'), false);
  assert.throws(() => junitCases(xml), /unsuccessful suite/);
});


test('strict native JUnit parser accepts valid numeric entities and CDATA failure diagnostics', () => {
  const cases = junitCases('<testsuites><testcase classname="native" name="Welsh &#373; and &#x1F600;"><failure><![CDATA[Expected <value> & actual "]]> differs</failure></testcase></testsuites>');
  assert.equal(cases[0].name, 'Welsh ŵ and 😀');
  assert.equal(cases[0].passed, false);
});


test('packed native JUnit binding rejects missing or mismatched XML and hashes actual native bytes', () => {
  const native = JSON.stringify(collectVitestResults([{ filepath: 'example.spec.ts', result: { state: 'pass' }, tasks: [{ type: 'suite', name: 'Actual packed', tasks: [
    { type: 'test', name: 'public token', result: { state: 'pass' } }
  ] }] }], [], [], 'passed'));
  const xml = '<testsuites><testcase classname="native" name="Actual packed &gt; public token"/></testsuites>';
  const binding = verifyVitestJUnitPair(native, xml);
  assert.equal(binding.cases, 1);
  assert.ok(binding.nativeSha256 && binding.junitSha256);
  assert.throws(() => verifyVitestJUnitPair(native, ''), /Empty native JUnit/);
  assert.throws(() => verifyVitestJUnitPair(native, xml.replace('public token', 'unexecuted token')), /differ from executed native cases/);
  assert.notEqual(verifyVitestJUnitPair(native + '\n', xml).nativeSha256, binding.nativeSha256);
});

test('native JUnit replay verifies an extracted artifact using the bound run identity without a Git checkout', t => {
  const previous = process.env.CORE_EVIDENCE_RUN_ID;
  process.env.CORE_EVIDENCE_RUN_ID = '12345678-1234-4123-8123-123456789abc';
  t.after(() => { if (previous === undefined) delete process.env.CORE_EVIDENCE_RUN_ID; else process.env.CORE_EVIDENCE_RUN_ID = previous; });
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  const receipt = recordNativeJUnit(root, preparation);
  const extracted = mkdtempSync(join(tmpdir(), 'core-native-replay-'));
  t.after(() => rmSync(extracted, { recursive: true, force: true }));
  for (const path of [preparation.native, preparation.xml, preparation.receipt]) write(extracted, path, readFileSync(join(root, path)));
  const expected = Object.fromEntries(['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty', 'sourceSnapshot'].map(key => [key, receipt[key]]));
  assert.deepEqual(verifyNativeJUnitReceipt(extracted, 'refDataUnit', expected), receipt);
  assert.throws(() => verifyNativeJUnitReceipt(extracted, 'refDataUnit', { ...expected, runId: 'different-run' }), /Stale native JUnit/);
  write(extracted, preparation.xml, readFileSync(join(root, preparation.xml), 'utf8') + '\n');
  assert.throws(() => verifyNativeJUnitReceipt(extracted, 'refDataUnit', expected), /artifact changed/);
});


test('standalone readback reuses the recorded local invocation for native receipts', t => {
  const previous = process.env.CORE_EVIDENCE_RUN_ID;
  process.env.CORE_EVIDENCE_RUN_ID = '12345678-1234-4123-8123-123456789abc';
  t.after(() => { if (previous === undefined) delete process.env.CORE_EVIDENCE_RUN_ID; else process.env.CORE_EVIDENCE_RUN_ID = previous; });
  const root = fixture(t), preparation = prepareNativeJUnit(root, 'refDataUnit');
  produce(root);
  const receipt = recordNativeJUnit(root, preparation);
  const bound = Object.fromEntries(['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty', 'sourceSnapshot'].map(key => [key, receipt[key]]));
  write(root, 'test-results/lane-provenance/run.json', JSON.stringify(bound));
  delete process.env.CORE_EVIDENCE_RUN_ID;
  const context = evidenceContext([], root);
  assert.equal(context.boundIdentity.invocationId, '12345678-1234-4123-8123-123456789abc');
  assert.deepEqual(verifyNativeJUnitReceipt(root, 'refDataUnit', context.boundIdentity), receipt);
});
