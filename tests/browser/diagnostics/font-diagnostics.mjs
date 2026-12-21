import { expect } from '@playwright/test';
import { createHash } from 'node:crypto';

const fonts = [
  { weight: '400', bytes: 33382, path: '/assets/fonts/light-94a07e06a1-v2.woff2', sha256: 'eedfb3c2f7945caebd0b15522b59d6c7f01be17fecd6102fd76452ad4042f7b0' },
  { weight: '700', bytes: 31480, path: '/assets/fonts/bold-b542beb274-v2.woff2', sha256: '06eba01b1af0f4014b484c711771fef1db30becbf0edf481498da1e4958d3d47' }
];
const cssWeights = new Map([['normal', '400'], ['bold', '700']]);
const notices = [
  'hdmx: the table should not be present when bit 2 and 4 of the head->flags are not set',
  'Table discarded'
];

function fontEvidenceProblems(raw) {
  const fontProblems = [];
  for (const font of fonts) {
    const faces = raw.fontFaces.filter(face => ['GDS Transport', '"GDS Transport"', "'GDS Transport'"].includes(face.family) && (cssWeights.get(face.weight) ?? face.weight) === font.weight);
    const responses = raw.responses.filter(response => response.url === new URL(font.path, raw.origin).href);
    if (!faces.length || faces.some(face => face.status !== 'loaded') || !responses.length || responses.some(response => response.status !== 200 || response.sha256 !== font.sha256 || response.bytes !== font.bytes)) fontProblems.push(font);
  }
  if (raw.failedFontRequests.length) fontProblems.push(...raw.failedFontRequests);
  if (raw.fontLoadErrors.length) fontProblems.push(...raw.fontLoadErrors);
  return fontProblems;
}

function matchNativeFontNotice(event, browserName, origin) {
  if (browserName !== 'firefox' || event.messageType !== 'error' || event.location.url !== '' || event.location.columnNumber !== 1 || !Number.isInteger(event.location.lineNumber) || event.location.lineNumber <= 0) return;
  for (const font of fonts) for (const [index, notice] of notices.entries()) {
    const text = `[JavaScript Error: "downloadable font: ${notice} (font-family: "GDS Transport" style:normal weight:${font.weight} width:100 src index:0) source: ${new URL(font.path, origin).href}"]`;
    if (event.text === text) return { font, index };
  }
}

// Mozilla OTS drops this optional table, not the font. Accept only paired native
// diagnostics after independently proving both locked faces and responses loaded.
export function classifyPageDiagnostics(raw, { expectedConsoleErrors = [] } = {}) {
  const unexpected = raw.pageErrors.map(error => ({ kind: 'pageerror', error }));
  const classified = [];
  const expected = [];
  const expectedCounts = new Map(expectedConsoleErrors.map(rule => [rule, 0]));
  let origin;
  try {
    origin = new URL(raw.origin);
    if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== raw.origin) throw new Error('Unproven font origin');
  } catch {
    unexpected.push({ kind: 'font-origin', error: raw.origin }, ...raw.consoleErrors.map(event => ({ kind: 'console', event })));
    return { raw, classified, expected, unexpected };
  }
  const fontProblems = fontEvidenceProblems(raw);
  if (fontProblems.length) unexpected.push({ kind: 'font-evidence', error: fontProblems });
  const pairs = new Map();
  for (const event of raw.consoleErrors) {
    const eventUrl = (() => {
      try { return new URL(event.location.url); } catch { return null; }
    })();
    const expectedRule = eventUrl?.origin === origin.origin
      ? expectedConsoleErrors.find(rule => rule.matches(event, eventUrl))
      : undefined;
    if (expectedRule) {
      expected.push(event);
      expectedCounts.set(expectedRule, expectedCounts.get(expectedRule) + 1);
      continue;
    }
    const match = matchNativeFontNotice(event, raw.browserName, raw.origin);
    if (!match || fontProblems.length) { unexpected.push({ kind: 'console', event }); continue; }
    const key = `${match.font.weight}:${event.location.lineNumber}`;
    const pair = pairs.get(key) ?? [[], []];
    pair[match.index].push(event);
    pairs.set(key, pair);
  }
  for (const pair of pairs.values()) {
    if (pair[0].length === pair[1].length) classified.push(...pair[0], ...pair[1]);
    else for (const event of pair.flat()) unexpected.push({ kind: 'unpaired-font-diagnostic', event });
  }
  for (const [rule, actual] of expectedCounts) {
    const count = rule.count ?? 1;
    if (actual !== count) unexpected.push({ kind: 'expected-console-count', label: rule.label ?? 'unnamed expected console error', expected: count, actual });
  }
  return { raw, classified, expected, unexpected };
}

const collectors = new WeakMap();

export function collectPageDiagnostics(page, options) {
  const consoleErrors = [];
  const pageErrors = [];
  const responses = [];
  const pendingBodies = [];
  const failedFontRequests = [];
  page.on('pageerror', error => pageErrors.push({ name: error.name, message: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push({ messageType: message.type(), text: message.text(), location: message.location() });
  });
  page.on('response', response => {
    if (response.request().resourceType() !== 'font') return;
    const record = { url: response.url(), status: response.status(), bytes: null, sha256: null, bodyError: null };
    responses.push(record);
    if (fonts.some(font => new URL(record.url).pathname === font.path)) {
      pendingBodies.push(Promise.resolve().then(() => response.body()).then(body => { record.bytes = body.byteLength; record.sha256 = createHash('sha256').update(body).digest('hex'); }).catch(error => { record.bodyError = String(error); }));
    }
  });
  page.on('requestfailed', request => {
    if (request.resourceType() === 'font') failedFontRequests.push({ url: request.url(), error: request.failure()?.errorText ?? 'Unknown font request failure' });
  });
  const verify = async (testInfo, browserName) => {
    let fontFaces = [];
    let fontLoadErrors = [];
    try {
      ({ fontFaces, fontLoadErrors } = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = await Promise.allSettled(['400', '700'].map(weight => document.fonts.load(`${weight} 19px "GDS Transport"`)));
      return { fontFaces: Array.from(document.fonts).map(face => ({ family: face.family, weight: face.weight, status: face.status })), fontLoadErrors: loaded.filter(item => item.status === 'rejected').map(item => String(item.reason)) };
      }));
    } catch (error) {
      fontLoadErrors.push(`Font evidence sampling failed: ${String(error)}`);
    }
    await Promise.all(pendingBodies);
    const result = classifyPageDiagnostics({ browserName, pageUrl: page.url(), origin: new URL(page.url()).origin, consoleErrors, pageErrors, responses, failedFontRequests, fontFaces, fontLoadErrors }, options);
    await testInfo.attach('page-diagnostics-and-font-evidence', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
    if (testInfo.status === testInfo.expectedStatus) expect(result.unexpected, 'Unclassified page/console errors or unproven font loading; see attached raw diagnostics').toEqual([]);
  };
  collectors.set(page, verify);
}

export async function finishPageDiagnostics({ page, browserName }, testInfo) {
  const verify = collectors.get(page);
  if (!verify) return;
  try { await verify(testInfo, browserName); } finally { collectors.delete(page); }
}
