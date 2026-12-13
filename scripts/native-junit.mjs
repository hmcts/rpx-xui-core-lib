import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SaxesParser } from 'saxes';
import { currentIdentity } from './evidence-identity.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { jestOutcomes } from './jest-outcomes.mjs';
import { evidenceContext, unitOutcomes, vitestOutcomes } from './check-contracts.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const compare = (a, b) => {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
};
const sorted = values => {
  const copy = [...values];
  copy.sort(compare);
  return copy;
};
const tapLanes = new Set(['unit', 'refDataUnit', 'locationUnit', 'windowUnit', 'cookieUnit', 'cookieBannerUnit', 'featureToggleUnit', 'roleUnit', 'nodeUnit']);
function nativeKind(lane) {
  if (lane === 'editorUnit' || lane === 'i18nUnit') return 'vitest';
  if (lane === 'nodeServerUnit') return 'jest';
  assert.ok(tapLanes.has(lane), 'Unknown native JUnit lane');
  return 'tap';
}
function nativeOutcomes(kind, text) {
  if (kind === 'vitest') return vitestOutcomes(text);
  if (kind === 'jest') return jestOutcomes(text);
  return unitOutcomes(text);
}
const identityKeys = ['sourceSha', 'runId', 'attempt', 'invocationId', 'dirty'];

export function nativeJUnitPath(lane, native) {
  return lane === 'editorUnit' || lane === 'i18nUnit' ? `${native}.xml` : `test-results/native-junit/${lane}.xml`;
}

export function prepareNativeJUnit(root, lane) {
  const inventory = JSON.parse(readFileSync(resolve(root, 'tests/contracts.json'), 'utf8'))[lane];
  assert.ok(inventory, 'Unknown native JUnit lane');
  nativeKind(lane);
  const xml = nativeJUnitPath(lane, inventory.report);
  const receipt = `test-results/native-junit/${lane}.receipt.json`;
  mkdirSync(dirname(resolve(root, xml)), { recursive: true });
  for (const path of [inventory.report, xml, receipt]) rmSync(resolve(root, path), { force: true });
  return { lane, native: inventory.report, xml, receipt, identity: currentIdentity(root), sourceSnapshot: sourceSnapshot(root) };
}

export function junitCases(text) {
  assert.ok(typeof text === 'string' && text.trim(), 'Empty native JUnit');
  const cases = [], seen = new Set();
  const parser = new SaxesParser({ xmlns: false });
  let depth = 0, activeCase = null;
  parser.on('doctype', () => { throw new Error('Native JUnit must not contain a document type declaration'); });
  parser.on('opentag', node => {
    if (depth === 0) assert.ok(['testsuites', 'testsuite'].includes(node.name), 'Expected native JUnit suite root');
    depth++;
    if (node.name === 'testcase') {
      assert.equal(activeCase, null, 'Nested native JUnit case');
      const { name, classname } = node.attributes;
      assert.ok(typeof name === 'string' && name.trim() && typeof classname === 'string' && classname.trim(), 'Missing native JUnit case identity');
      const id = JSON.stringify([classname, name]);
      assert.ok(!seen.has(id), 'Duplicate native JUnit case identity');
      seen.add(id);
      activeCase = { name, classname, passed: true };
      cases.push(activeCase);
    } else if (['failure', 'error', 'skipped'].includes(node.name)) {
      assert.ok(activeCase, 'Native JUnit contains an unsuccessful suite');
      activeCase.passed = false;
    }
  });
  parser.on('closetag', node => {
    if (node.name === 'testcase') activeCase = null;
    depth--;
  });
  parser.write(text).close();
  assert.ok(cases.length, 'Empty native JUnit case set');
  return cases;
}

function regular(root, path) {
  const file = resolve(root, path);
  assert.ok(existsSync(file) && lstatSync(file).isFile() && !lstatSync(file).isSymbolicLink(), `Missing fresh native artifact: ${path}`);
  return readFileSync(file);
}

/** @param {string} lane @param {Buffer} reportBytes @param {Buffer} xmlBytes @param {string[]} required */
function verifyNativeCases(lane, reportBytes, xmlBytes, required) {
  const kind = nativeKind(lane);
  const outcomes = nativeOutcomes(kind, reportBytes.toString());
  assert.ok(outcomes.every(item => item.passed), 'Native test outcomes did not pass');
  assert.deepEqual(sorted(outcomes.map(item => item.id)), sorted(required), 'Native executed cases differ from contract');
  const cases = junitCases(xmlBytes.toString());
  assert.ok(cases.every(item => item.passed), 'Native JUnit contains failed or skipped cases');
  const expected = kind === 'vitest' ? vitestJUnitNames(JSON.parse(reportBytes.toString())) : outcomes.map(item => item.id);
  const actual = cases.map(item => kind === 'jest' ? `${item.classname} ${item.name}` : item.name);
  assert.deepEqual(sorted(actual), sorted(expected), 'Native JUnit cases differ from executed native cases');
  return cases.length;
}

export function recordNativeJUnit(root, preparation) {
  const { lane, native, xml, receipt } = preparation;
  assert.ok(!existsSync(resolve(root, receipt)), 'Native JUnit already recorded');
  const identity = currentIdentity(root);
  for (const key of identityKeys) assert.equal(identity[key], preparation.identity[key], `Native JUnit identity changed: ${key}`);
  assert.equal(sourceSnapshot(root), preparation.sourceSnapshot, 'Source changed during native JUnit run');
  const reportBytes = regular(root, native), xmlBytes = regular(root, xml);
  const inventory = JSON.parse(readFileSync(resolve(root, 'tests/contracts.json'), 'utf8'))[lane];
  const cases = verifyNativeCases(lane, reportBytes, xmlBytes, inventory.required);
  const result = { schemaVersion: 1, completed: true, lane, ...identity, sourceSnapshot: preparation.sourceSnapshot,
    cases, native: { path: native, sha256: hash(reportBytes) }, junit: { path: xml, sha256: hash(xmlBytes) } };
  mkdirSync(dirname(resolve(root, receipt)), { recursive: true });
  writeFileSync(resolve(root, receipt), JSON.stringify(result, null, 2) + '\n');
  return result;
}

/** XML 1.0 cannot represent control characters or lone surrogates. Keep a visible replacement. */
function isXmlCodePoint(code) {
  return code === 9 || code === 10 || code === 13 || code >= 0x20 && code <= 0xd7ff || code >= 0xe000 && code <= 0xfffd || code >= 0x10000;
}

export function xmlText(value) {
  let cleaned = '';
  for (const character of String(value ?? '')) {
    const code = character.codePointAt(0);
    cleaned += isXmlCodePoint(code) ? character : '\ufffd';
  }
  return cleaned.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

/** Jest has no installed JUnit reporter; serialize its actual native JSON, including failing diagnostics. */
export function writeJestJUnit(root, native, xml) {
  const report = JSON.parse(regular(root, native).toString());
  assert.ok(Array.isArray(report.testResults), 'Missing native Jest results');
  const suites = report.testResults.map(suite => {
    assert.ok(Array.isArray(suite.assertionResults), 'Missing native Jest assertions');
    const marker = 'projects/core-lib/node/server/';
    const file = suite.name.replaceAll('\\', '/');
    const offset = file.lastIndexOf(marker);
    assert.ok(offset >= 0, 'Native Jest file outside server source');
    const name = file.slice(offset);
    const cases = suite.assertionResults.map(test => {
      assert.equal(test.fullName, [...test.ancestorTitles, test.title].join(' '), 'Native Jest hierarchy differs');
      let diagnostic = '';
      if (test.status === 'failed') diagnostic = `<failure>${xmlText((test.failureMessages ?? []).join('\n') || JSON.stringify(test.failureDetails ?? []))}</failure>`;
      else if (test.status !== 'passed') diagnostic = '<skipped/>';
      return `<testcase classname="${xmlText(name)}" name="${xmlText(test.fullName)}" time="${(test.duration ?? 0) / 1000}">${diagnostic}</testcase>`;
    }).join('\n');
    const failed = suite.assertionResults.filter(test => test.status === 'failed').length;
    const skipped = suite.assertionResults.filter(test => !['passed', 'failed'].includes(test.status)).length;
    const error = suite.testExecError || suite.status === 'failed' && failed === 0;
    const diagnostic = error ? `<error>${xmlText(suite.message || JSON.stringify(suite.testExecError) || 'Jest suite failed before assertions')}</error>` : '';
    const systemError = suite.message ? `<system-err>${xmlText(suite.message)}</system-err>` : '';
    return `<testsuite name="${xmlText(name)}" tests="${suite.assertionResults.length}" failures="${failed}" skipped="${skipped}" errors="${Number(Boolean(error))}">${cases}${diagnostic}${systemError}</testsuite>`;
  }).join('\n');
  mkdirSync(dirname(resolve(root, xml)), { recursive: true });
  const interrupted = report.wasInterrupted ? '<testsuite name="Jest native run"><error>Jest run was interrupted</error></testsuite>' : '';
  writeFileSync(resolve(root, xml), `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>${suites}${interrupted}</testsuites>\n`);
}

/** @param {string} root @param {string} lane @param {any} [expectedIdentity]
 * @param {{report: string, required: string[]}} [inventory]
 */
export function verifyNativeJUnitReceipt(root, lane, expectedIdentity, inventory) {
  const path = `test-results/native-junit/${lane}.receipt.json`;
  const receipt = JSON.parse(regular(root, path).toString());
  const identity = expectedIdentity ?? currentIdentity(root);
  if (expectedIdentity) {
    assert.ok(/^[a-f0-9-]{36}$/.test(identity.invocationId ?? '') && /^[a-f0-9]{64}$/.test(identity.sourceSnapshot ?? '') && typeof identity.dirty === 'boolean', 'Missing replay native JUnit identity');
  }
  assert.equal(receipt.schemaVersion, 1, 'Unsupported native JUnit receipt');
  assert.equal(receipt.completed, true, 'Incomplete native JUnit receipt');
  assert.equal(receipt.lane, lane, 'Native JUnit lane differs');
  for (const key of identityKeys) assert.equal(receipt[key], identity[key], `Stale native JUnit receipt: ${key}`);
  assert.equal(receipt.sourceSnapshot, expectedIdentity?.sourceSnapshot ?? sourceSnapshot(root), 'Stale native JUnit source snapshot');
  if (inventory) {
    assert.equal(receipt.native.path, inventory.report, 'Unexpected native report path');
    assert.equal(receipt.junit.path, nativeJUnitPath(lane, inventory.report), 'Unexpected native JUnit path');
    for (const file of [path, receipt.native.path, receipt.junit.path]) {
      const canonical = resolve(realpathSync(root), file);
      assert.equal(realpathSync(canonical), canonical, 'Unexpected symlink in native evidence path');
    }
  }
  const native = regular(root, receipt.native.path), xml = regular(root, receipt.junit.path);
  assert.equal(hash(native), receipt.native.sha256, 'Native JUnit artifact changed');
  assert.equal(hash(xml), receipt.junit.sha256, 'Native JUnit artifact changed');
  const cases = inventory ? verifyNativeCases(lane, native, xml, inventory.required) : junitCases(xml.toString()).length;
  assert.equal(cases, receipt.cases, 'Native JUnit case count changed');
  return receipt;
}

export function nativeJUnitSupport(root, path) {
  const xml = regular(root, path);
  const cases = junitCases(xml.toString());
  assert.ok(cases.every(item => item.passed), 'Native support JUnit contains failed or skipped cases');
  return { scope: 'Build/watch tooling support; separate from registered native product cases', path, sha256: hash(xml), cases: cases.length };
}

/** @param {string} root @param {any} expectedIdentity
 * @param {Record<string, {report: string, required: string[]}>} [inventory]
 */
export function verifyNativeJUnitReceipts(root, expectedIdentity, inventory) {
  const lanes = [...tapLanes, 'nodeServerUnit', 'i18nUnit', 'editorUnit'];
  for (const lane of lanes) {
    if (inventory) assert.ok(inventory[lane], `Missing native lane policy: ${lane}`);
    verifyNativeJUnitReceipt(root, lane, expectedIdentity, inventory?.[lane]);
  }
  nativeJUnitSupport(root, 'test-results/native-junit/build-watch-support.xml');
  return lanes.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv[2], '--check', 'Expected --check');
  const context = evidenceContext(process.argv.slice(3));
  const lanes = verifyNativeJUnitReceipts(context.reportRoot, context.boundIdentity);
  console.log(`Native JUnit verified: ${lanes} product lanes plus separate build/watch support`);
}

function vitestJUnitNames(report) {
  return report.tests.map(test => {
    assert.ok(Array.isArray(test.ancestorTitles) && test.ancestorTitles.every(title => typeof title === 'string') && typeof test.title === 'string', 'Missing native Vitest hierarchy');
    assert.equal([...test.ancestorTitles, test.title].join(' '), test.fullName, 'Native Vitest hierarchy differs');
    return [...test.ancestorTitles, test.title].join(' > ');
  });
}

export function verifyVitestJUnitPair(nativeText, xml) {
  vitestOutcomes(nativeText);
  const cases = junitCases(xml);
  assert.ok(cases.every(item => item.passed), 'Native JUnit contains failed or skipped cases');
  assert.deepEqual(sorted(cases.map(item => item.name)), sorted(vitestJUnitNames(JSON.parse(nativeText))), 'Native JUnit cases differ from executed native cases');
  return { cases: cases.length, nativeSha256: hash(nativeText), junitSha256: hash(xml) };
}
