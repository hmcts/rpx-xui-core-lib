import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyPageDiagnostics, collectPageDiagnostics, finishPageDiagnostics } from './font-diagnostics.mjs';
const captured = JSON.parse(readFileSync(new URL('./fixtures/firefox-font-console.json', import.meta.url), 'utf8'));
const origin = 'http://127.0.0.1:4307';
const valid = () => ({ browserName: 'firefox', origin, consoleErrors: structuredClone(captured), pageErrors: [], responses: [
  { url: `${origin}/assets/fonts/light-94a07e06a1-v2.woff2`, status: 200, bytes: 33382, sha256: 'eedfb3c2f7945caebd0b15522b59d6c7f01be17fecd6102fd76452ad4042f7b0' },
  { url: `${origin}/assets/fonts/bold-b542beb274-v2.woff2`, status: 200, bytes: 31480, sha256: '06eba01b1af0f4014b484c711771fef1db30becbf0edf481498da1e4958d3d47' }
], failedFontRequests: [], fontLoadErrors: [], fontFaces: [{ family: 'GDS Transport', weight: '400', status: 'loaded' }, { family: '"GDS Transport"', weight: '700', status: 'loaded' }] });
test('classifies only the actual paired Firefox diagnostics after both fonts are proven loaded', () => {
  const input = valid(); const result = classifyPageDiagnostics(input);
  assert.deepEqual(result.unexpected, []); assert.equal(result.classified.length, 4); assert.deepEqual(result.raw, input);
});
for (const browserName of ['chromium', 'webkit']) test(`${browserName} retains identical messages as unexpected`, () => {
  const input = valid(); input.browserName = browserName; assert.equal(classifyPageDiagnostics(input).unexpected.length, 4);
});
/** @type {Array<[string, (input: ReturnType<typeof valid>) => unknown]>} */
const negativeCases = [
  ['unpaired table message', i => i.consoleErrors.pop()],
  ['duplicate unpaired occurrence', i => i.consoleErrors.push(structuredClone(i.consoleErrors[0]))],
  ['unknown text', i => { i.consoleErrors[0].text += ' extra'; }],
  ['unknown font URL', i => { i.consoleErrors[0].text = i.consoleErrors[0].text.replace('bold-b542beb274-v2', 'unknown'); }],
  ['foreign origin', i => { i.consoleErrors[0].text = i.consoleErrors[0].text.replace(origin, 'http://localhost:4307'); }],
  ['unknown weight', i => { i.consoleErrors[0].text = i.consoleErrors[0].text.replace('weight:700', 'weight:600'); }],
  ['application location', i => { i.consoleErrors[0].location.url = `${origin}/main.js`; }],
  ['unknown native column', i => { i.consoleErrors[0].location.columnNumber = 2; }],
  ['mismatched paired native line', i => { i.consoleErrors[0].location.lineNumber++; }],
  ['absent declared font', i => { i.fontFaces = []; }],
  ['one weight missing', i => i.fontFaces.pop()],
  ['errored face among otherwise loaded faces', i => i.fontFaces.push({ family: 'GDS Transport', weight: '400', status: 'error' })],
  ['unknown family', i => { i.fontFaces[0].family = 'Fallback'; }],
  ['missing asset response', i => i.responses.pop()],
  ['different bytes behind a200font URL', i => { i.responses[0].sha256 = 'wrong'; }],
  ['wrong response byte size', i => { i.responses[0].bytes++; }],
  ['missing response body hash', i => { delete i.responses[0].sha256; }],
  ['non200 asset response', i => { i.responses[0].status = 404; }],
  ['opaque origin', i => { i.origin = 'null'; }],
  ['font load promise rejection', i => i.fontLoadErrors.push('NetworkError')],
  ['font network failure', i => i.failedFontRequests.push({ url: i.responses[0].url, error: 'failed' })]
];
for (const [name, change] of negativeCases) test(`fails closed for ${name}`, () => { const input = valid(); change(input); assert.ok(classifyPageDiagnostics(input).unexpected.length > 0); });
test('never classifies pageerrors, even when their text matches native font diagnostics', () => {
  const input = valid(); input.pageErrors.push({ name: 'Error', message: captured[0].text }); const result = classifyPageDiagnostics(input); assert.equal(result.unexpected.length, 1); assert.equal(result.unexpected[0].kind, 'pageerror');
});
test('retains an unrelated application console error alongside classified font diagnostics', () => {
  const input = valid(); input.consoleErrors.push({ messageType: 'error', text: 'Unknown application failure', location: { url: '', lineNumber: 0, columnNumber: 0 } });const result=classifyPageDiagnostics(input);assert.equal(result.classified.length,4);assert.equal(result.unexpected.length,1);
});
test('classifies only one explicitly expected same-origin console event and leaves unrelated errors unexpected', () => {
  const input = valid();
  const expectedEvent = { messageType: 'error', text: 'Expected local 503', location: { url: `${origin}/external/addresses?postcode=AB12CD`, lineNumber: 0, columnNumber: 0 } };
  const unrelatedEvent = { messageType: 'error', text: 'Unexpected application failure', location: { url: `${origin}/main.js`, lineNumber: 1, columnNumber: 1 } };
  const wrongOrigin = { ...expectedEvent, location: { ...expectedEvent.location, url: 'https://other.example/external/addresses?postcode=AB12CD' } };
  input.consoleErrors.push(expectedEvent, wrongOrigin, unrelatedEvent);
  const result = classifyPageDiagnostics(input, { expectedConsoleErrors: [{
    label: 'local postcode 503',
    count: 1,
    matches: (event, url) => url.pathname === '/external/addresses'
      && url.search === '?postcode=AB12CD'
      && event.text === expectedEvent.text
  }] });
  assert.deepEqual(result.expected, [expectedEvent]);
  assert.equal(result.unexpected.length, 2);
  assert.deepEqual(result.unexpected.map(item => item.event), [wrongOrigin, unrelatedEvent]);
});

test('reports duplicate occurrences of an explicitly expected console error', () => {
  const input = valid();
  const expectedEvent = { messageType: 'error', text: 'Expected local 503', location: { url: `${origin}/external/addresses?postcode=AB12CD`, lineNumber: 0, columnNumber: 0 } };
  input.consoleErrors.push(expectedEvent, { ...expectedEvent });
  const result = classifyPageDiagnostics(input, { expectedConsoleErrors: [{
    label: 'local postcode 503',
    count: 1,
    matches: (event, url) => url.pathname === '/external/addresses'
      && url.search === '?postcode=AB12CD'
      && event.text === expectedEvent.text
  }] });
  assert.equal(result.expected.length, 2);
  assert.deepEqual(result.unexpected, [{ kind: 'expected-console-count', label: 'local postcode 503', expected: 1, actual: 2 }]);
});

test('afterEach retains raw errors when an earlier assertion and font sampling already failed', async () => {
  const listeners = new Map();
  const page = { on: (event, listener) => listeners.set(event, listener), evaluate: async () => { throw new Error('Page closed'); }, url: () => 'about:blank' };
  const attachments = [];
  collectPageDiagnostics(page);
  listeners.get('pageerror')(new Error('Original application failure'));
  await finishPageDiagnostics({ page, browserName: 'firefox' }, { status: 'failed', expectedStatus: 'passed', attach: async (_name, attachment) => attachments.push(JSON.parse(attachment.body)) });
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].raw.pageErrors[0].message, 'Original application failure');
  assert.match(attachments[0].raw.fontLoadErrors[0], /Page closed/);
  assert.equal(attachments[0].raw.pageUrl, 'about:blank');
  assert.equal(attachments[0].unexpected.some(item => item.kind === 'font-origin'), true);
  assert.ok(attachments[0].unexpected.length);
});
test('font sampling failure fails the real finalizer when the functional assertions passed', async () => {
  const page = { on: () => {}, evaluate: async () => { throw new Error('Font sampler failed'); }, url: () => `${origin}/generic-filter` };
  collectPageDiagnostics(page);
  await assert.rejects(finishPageDiagnostics({ page, browserName: 'firefox' }, { status: 'passed', expectedStatus: 'passed', attach: async () => {} }), /Unclassified/);
});

test('accepts actual declared CSS normal and bold as weight400 and700 without fallback evidence', () => { const input=valid();input.fontFaces[0].weight='normal';input.fontFaces[1].weight='bold';assert.deepEqual(classifyPageDiagnostics(input).unexpected,[]); });
test('response body rejection is retained and fails the normal finalizer without an unhandled rejection', async () => {
  const listeners = new Map(); const attachments = [];
  const page = { on: (event, listener) => listeners.set(event, listener), evaluate: async () => ({ fontFaces: valid().fontFaces, fontLoadErrors: [] }), url: () => `${origin}/generic-filter` };
  collectPageDiagnostics(page);
  listeners.get('response')({ request: () => ({ resourceType: () => 'font' }), url: () => valid().responses[0].url, status: () => 200, body: async () => { throw new Error('Body read rejected'); } });
  await assert.rejects(finishPageDiagnostics({ page, browserName: 'firefox' }, { status: 'passed', expectedStatus: 'passed', attach: async (_name, attachment) => attachments.push(JSON.parse(attachment.body)) }), /Unclassified/);
  assert.match(attachments[0].raw.responses[0].bodyError, /Body read rejected/);
  assert.equal(attachments[0].raw.responses[0].sha256, null);
});
