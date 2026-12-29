import assert from 'node:assert/strict';
import { test } from 'node:test';
import VitestEvidenceReporter, { collectVitestResults } from './reporters/vitest-evidence-reporter.mjs';
import { vitestOutcomes } from '../scripts/check-contracts.mjs';

const passing = () => collectVitestResults([{ filepath: 'example.spec.ts', result: { state: 'pass' }, tasks: [{ type: 'suite', name: 'Translation', tasks: [
  { type: 'test', name: 'returns Welsh phrase', result: { state: 'pass' } }
] }] }], [], [], 'passed');

test('native Vitest receipt preserves full contract names', () => {
  assert.deepEqual(vitestOutcomes(JSON.stringify(passing())), [{ id: 'Translation returns Welsh phrase', passed: true }]);
});

/** @type {Array<[string, (report: ReturnType<typeof passing>) => void]>} */
const invalidReceipts = [
  ['missing completion', report => { report.complete = false; }],
  ['wrong runner', report => { report.runner = 'jasmine'; }],
  ['wrong installed version', report => { report.vitestVersion = '0.0.0'; }],
  ['global error', report => { report.errors.push('browser crashed'); }],
  ['unexpected console error', report => { report.consoleErrors.push({ taskId: 'test-1', content: 'Unexpected browser error' }); }],
  ['unattributed console error', report => { report.consoleErrors.push({ taskId: null, content: 'Translation cache read failed' }); }],
  ['failed test', report => { report.tests[0].status = 'fail'; }],
  ['skipped test', report => { report.tests[0].status = 'skip'; }],
  ['empty test set', report => { report.tests = []; }],
  ['duplicate name', report => { report.tests.push({ ...report.tests[0] }); }],
  ['empty name', report => { report.tests[0].fullName = ''; }]
];
for (const [name, mutate] of invalidReceipts) {
  test(`native Vitest receipt rejects ${name}`, () => {
    const report = passing();
    mutate(report);
    assert.throws(() => vitestOutcomes(JSON.stringify(report)));
  });
}

for (const reason of ['failed', 'interrupted', undefined]) {
  test(`Vitest run-end reason ${reason} cannot certify completion`, () => {
    const report = collectVitestResults([{ filepath: 'example.spec.ts', result: { state: 'pass' }, tasks: [
      { type: 'test', name: 'would otherwise pass', result: { state: 'pass' } }
    ] }], [], [], reason);
    assert.equal(report.complete, false);
    assert.throws(() => vitestOutcomes(JSON.stringify(report)));
  });
}

test('Vitest collection failures cannot hide behind passing collected tests', () => {
  const report = collectVitestResults([{ filepath: 'example.spec.ts', result: { state: 'fail', errors: [{ message: 'import failed' }] }, tasks: [
    { type: 'test', name: 'collected before import failure', result: { state: 'pass' } }
  ] }], [], [], 'passed');
  assert.equal(report.complete, false);
  assert.throws(() => vitestOutcomes(JSON.stringify(report)));
});

test('native Vitest retains serialized module and run errors in an incomplete receipt', () => {
  const moduleError = Object.assign(Object.create(null), { message: 'import failed' });
  const runError = Object.assign(Object.create(null), { message: 'browser disconnected' });
  const report = collectVitestResults([
    { filepath: 'example.spec.ts', result: { state: 'fail', errors: [moduleError] }, tasks: [] }
  ], [runError], [], 'failed');

  assert.deepEqual(report.modules, [{ file: 'example.spec.ts', state: 'fail', errors: ['import failed'] }]);
  assert.deepEqual(report.errors, ['browser disconnected']);
  assert.equal(report.complete, false);
  assert.throws(() => vitestOutcomes(JSON.stringify(report)));
});

test('native Vitest bounds error messages without inspecting other error contents', () => {
  const oversizedMessage = 'x'.repeat(5_000);
  let getterCalls = 0;
  const throwOnRead = () => {
    getterCalls++;
    throw new Error('The reporter must not execute this getter');
  };
  const unreadableError = Object.defineProperties({}, {
    name: { get: throwOnRead },
    message: { get: throwOnRead }
  });
  const unreadableNativeName = Object.defineProperty(new TypeError('keeps its message'), 'name', { get: throwOnRead });
  const report = collectVitestResults([
    { filepath: 'example.spec.ts', result: { state: 'pass' }, tasks: [
      { type: 'test', name: 'would otherwise pass', result: { state: 'pass' } }
    ] }
  ], [
    new TypeError('ordinary failure'),
    new Error(),
    unreadableNativeName,
    { message: oversizedMessage, context: 'not part of the diagnostic' },
    unreadableError
  ], [], 'passed');

  assert.equal(getterCalls, 0);
  assert.deepEqual(report.errors, [
    'TypeError: ordinary failure', 'Error', 'TypeError: keeps its message', 'x'.repeat(2_048), 'Vitest error without a message'
  ]);
  assert.doesNotMatch(JSON.stringify(report), /not part of the diagnostic/);
  assert.equal(report.complete, false);
  assert.throws(() => vitestOutcomes(JSON.stringify(report)));
});

const parseDiagnostic = '{\n  "context": {\n    "errorName": "SyntaxError",\n  },\n  "level": "error",\n  "message": "safeJsonParse failed to parse JSON.",\n  "timestamp": "2026-12-04T00:00:00.000Z",\n}';
for (const [name, content] of [
  ['database closure with an appended unrelated failure', '[DatabaseClosedError: Database has been closed]\nTypeError: another failure'],
  ['known diagnostic from an unrelated test', parseDiagnostic],
  ['known diagnostic with an appended unrelated error', parseDiagnostic + '\nTypeError: another failure']
]) {
  test(`native Vitest rejects ${name}`, () => {
    const report = passing();
    report.tests[0].taskId = 'test-1';
    report.consoleErrors.push({ taskId: 'test-1', content });
    assert.throws(() => vitestOutcomes(JSON.stringify(report)));
  });
}

test('native Vitest permits only the exact parse diagnostic bound to its reviewed test', () => {
  const report = passing();
  report.tests[0].taskId = 'test-1';
  report.tests[0].fullName = 'Case filter intake keeps Start disabled when user details are malformed';
  report.consoleErrors.push({ taskId: 'test-1', content: parseDiagnostic });
  assert.equal(vitestOutcomes(JSON.stringify(report)).length, 1);
  report.consoleErrors[0].taskId = 'other-test';
  assert.throws(() => vitestOutcomes(JSON.stringify(report)));
});

test('native Vitest permits the malformed-session diagnostic for the case-file permission contract', () => {
  const report = passing();
  report.tests[0].taskId = 'case-file-permission';
  report.tests[0].fullName = 'Migrated case-file reader lifecycle defaults to no move permission when user details are malformed';
  report.consoleErrors.push({ taskId: 'case-file-permission', content: parseDiagnostic });
  assert.equal(vitestOutcomes(JSON.stringify(report)).length, 1);
});

test('native Vitest permits exact invalid-JSON diagnostics for EventStart identity contracts', () => {
  const report = passing();
  const names = [
    "EventStartGuard branch contracts does not claim another user task when userDetails is 'invalid JSON'",
    "Event-start task routing parity routes an assigned task safely when userDetails is 'invalid JSON'",
    "Event-start task routing parity does not store task completion if userDetails becomes 'invalid JSON' before task start"
  ];
  report.tests = names.map((fullName, index) => ({ taskId: `event-start-${index}`, fullName, status: 'pass' }));
  report.consoleErrors = names.map((_, index) => ({ taskId: `event-start-${index}`, content: parseDiagnostic }));
  assert.equal(vitestOutcomes(JSON.stringify(report)).length, 3);
  report.tests = [{ taskId: 'event-start-unrelated', fullName: 'EventStartGuard accepts malformed but non-JSON identity data', status: 'pass' }];
  report.consoleErrors = [{ taskId: 'event-start-unrelated', content: parseDiagnostic }];
  assert.throws(() => vitestOutcomes(JSON.stringify(report)));
});

// Failure screenshots must remain useful after the packed workspace is removed.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, truncateSync, chmodSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { prepareNativeFailureScreenshots, retainNativeFailureScreenshots } from './reporters/native-failure-screenshots.mjs';

const failurePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH5kAAAAASUVORK5CYII=', 'base64');
function screenshotFixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'native-failure-shots-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const outputRoot = join(root, 'dist/test-out/current');
  mkdirSync(outputRoot, { recursive: true });
  const module = (name, state = 'fail', run = outputRoot) => {
    const filepath = join(run, name); mkdirSync(dirname(filepath), { recursive: true }); writeFileSync(filepath, '// synthetic compiled test');
    return { filepath, state, outputRoot: run };
  };
  const shot = (file, name = 'failure.png', data = failurePng) => {
    const path = join(file.outputRoot, '__screenshots__', file.filepath.split('/').at(-1), name);
    mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, data); return path;
  };
  const receipt = join(root, 'test-results/editor/vitest.json');
  return { root, outputRoot, module, shot, receipt };
}

async function initializeEvidenceReporter(t, f) {
  const previousReceipt = process.env.XUI_VITEST_RECEIPT;
  process.env.XUI_VITEST_RECEIPT = f.receipt;
  t.after(() => {
    if (previousReceipt === undefined) delete process.env.XUI_VITEST_RECEIPT;
    else process.env.XUI_VITEST_RECEIPT = previousReceipt;
  });
  const reporter = new VitestEvidenceReporter();
  reporter.screenshots = prepareNativeFailureScreenshots(f.root, f.receipt);
  // Vitest's JUnit hooks use only these context fields in the exercised paths.
  const context = { config: { root: f.root }, logger: { log() {} } };
  await reporter.onInit(/** @type {Parameters<VitestEvidenceReporter['onInit']>[0]} */ (/** @type {unknown} */ (context)));

  // The pinned JUnit reporter leaves its file open when finalization throws.
  const output = /** @type {{ fileFd?: import('node:fs/promises').FileHandle }} */ (/** @type {unknown} */ (reporter));
  const closeJUnitOutput = async () => {
    await output.fileFd?.close();
    output.fileFd = undefined;
  };
  t.after(closeJUnitOutput);
  return { reporter, closeJUnitOutput };
}

for (const screenshotFails of [false, true]) {
  test(`native Vitest preserves collection failure evidence when JUnit fails${screenshotFails ? ' alongside screenshot retention' : ''}`, async t => {
    const f = screenshotFixture(t);
    const { reporter } = await initializeEvidenceReporter(t, f);
    const failed = f.module('failed-import.spec.js');
    f.shot(failed);
    const moduleError = Object.assign(Object.create(null), { message: 'import failed', details: 'private fixture detail' });
    const module = {
      task: { filepath: failed.filepath, name: 'failed-import.spec.js', result: { state: 'fail', errors: [moduleError] }, tasks: [] },
      project: { config: { root: screenshotFails ? f.root : f.outputRoot } }
    };

    // Vitest JUnit creates a synthetic task with no file when collection fails before registering any tests.
    await assert.rejects(reporter.onTestRunEnd([module], [new Error('runner failed')], 'failed'), {
      name: 'TypeError',
      message: /reading 'name'/
    });

    const receipt = readFileSync(f.receipt, 'utf8');
    const report = JSON.parse(receipt);
    assert.equal(report.complete, false);
    assert.match(report.junitError, /^TypeError: .*reading 'name'/);
    assert.deepEqual(report.modules, [{ file: failed.filepath, state: 'fail', errors: ['import failed'] }]);
    assert.deepEqual(report.errors, ['Error: runner failed']);
    assert.doesNotMatch(receipt, /private fixture detail/);
    assert.throws(() => vitestOutcomes(receipt), /unsuccessful native Vitest report/);
    if (screenshotFails) {
      assert.match(report.failureScreenshotError, /outside its owned root|outside approved spec directories/);
    } else {
      assert.equal(report.failureScreenshotError, undefined);
      assert.equal(report.failureScreenshots.files.length, 1);
      assert.deepEqual(readFileSync(join(dirname(f.receipt), report.failureScreenshots.files[0].path)), failurePng);
    }
  });
}

test('native Vitest marks otherwise passing results incomplete when the JUnit destination fails', async t => {
  const f = screenshotFixture(t);
  const { reporter, closeJUnitOutput } = await initializeEvidenceReporter(t, f);
  await closeJUnitOutput();
  rmSync(`${f.receipt}.xml`);
  mkdirSync(`${f.receipt}.xml`);
  const passed = f.module('passed.spec.js', 'pass');
  const task = { filepath: passed.filepath, name: 'passed.spec.js', result: { state: 'pass' }, tasks: [] };
  task.tasks.push({
    type: 'test', id: 'passing-test', name: 'passes a collected test', result: { state: 'pass' }, mode: 'run', file: task, annotations: []
  });
  const module = { task, project: { config: { root: f.outputRoot } } };

  await assert.rejects(reporter.onTestRunEnd([module], [], 'passed'), { code: 'EISDIR' });

  const receipt = readFileSync(f.receipt, 'utf8');
  const report = JSON.parse(receipt);
  assert.equal(report.reason, 'passed');
  assert.equal(report.complete, false);
  assert.match(report.junitError, /EISDIR/);
  assert.deepEqual(report.tests.map(test => test.status), ['pass']);
  assert.throws(() => vitestOutcomes(receipt), /unsuccessful native Vitest report/);
});

test('native failure PNGs retain paths and hashes after compiled output is deleted', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); const passed = f.module('passed.spec.js', 'pass');
  f.shot(failed, 'nested/failure.png'); f.shot(passed); const stale = f.module('stale.spec.js', 'fail', join(f.root, 'dist/test-out/stale')); f.shot(stale);
  const preparation = prepareNativeFailureScreenshots(f.root, f.receipt);
  const result = retainNativeFailureScreenshots(preparation, [failed, passed]);
  assert.equal(result.files.length, 1); assert.deepEqual(result.unavailableModules, []);
  const retained = result.files[0];
  assert.equal(retained.source, 'dist/test-out/current/__screenshots__/failed.spec.js/nested/failure.png');
  assert.equal(retained.path, 'vitest.json.failure-screenshots/' + retained.source);
  assert.equal(retained.sha256, createHash('sha256').update(failurePng).digest('hex'));
  rmSync(join(f.root, 'dist'), { recursive: true });
  assert.deepEqual(readFileSync(join(dirname(f.receipt), retained.path)), failurePng);
  assert.equal(existsSync(join(dirname(f.receipt), 'vitest.json.failure-screenshots/dist/test-out/stale')), false);
});

for (const directory of ['tests/editor', 'projects/core-lib/case/editor-source/lib/shared']) {
  test(`native failure PNGs retain an approved source spec in ${directory}`, t => {
    const f = screenshotFixture(t);
    const filepath = join(f.root, directory, 'failed.spec.ts');
    mkdirSync(dirname(filepath), { recursive: true }); writeFileSync(filepath, '// source spec');
    const screenshot = join(dirname(filepath), '__screenshots__', 'failed.spec.ts', 'failure.png');
    mkdirSync(dirname(screenshot), { recursive: true }); writeFileSync(screenshot, failurePng);
    const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt),
      [{ state: 'fail', filepath, outputRoot: f.root }]);
    assert.deepEqual(result.unavailableModules, []);
    assert.equal(result.files.length, 1);
    assert.equal(result.files[0].source, `${directory}/__screenshots__/failed.spec.ts/failure.png`);
    assert.deepEqual(readFileSync(join(dirname(f.receipt), result.files[0].path)), failurePng);
  });
}

test('native Vitest keeps the original source-spec failure when retaining its screenshot', async t => {
  const f = screenshotFixture(t);
  const { reporter } = await initializeEvidenceReporter(t, f);
  const filepath = join(f.root, 'tests/editor/failed.spec.ts');
  mkdirSync(dirname(filepath), { recursive: true }); writeFileSync(filepath, '// source spec');
  const screenshot = join(dirname(filepath), '__screenshots__/failed.spec.ts/failure.png');
  mkdirSync(dirname(screenshot), { recursive: true }); writeFileSync(screenshot, failurePng);
  const module = { task: { filepath, name: 'failed.spec.ts', result: { state: 'fail', errors: [new Error('original spec failure')] }, tasks: [] }, project: { config: { root: f.root } } };
  await assert.rejects(reporter.onTestRunEnd([module], [new Error('runner failed')], 'failed'), /reading 'name'/);
  const report = JSON.parse(readFileSync(f.receipt, 'utf8'));
  assert.equal(report.complete, false);
  assert.equal(report.reason, 'failed');
  assert.deepEqual(report.errors, ['Error: runner failed']);
  assert.deepEqual(report.modules, [{ file: filepath, state: 'fail', errors: ['Error: original spec failure'] }]);
  assert.equal(report.failureScreenshotError, undefined);
  assert.equal(report.failureScreenshots.files.length, 1);
});

test('native source screenshot ownership rejects other paths, traversal and symlinks', t => {
  const f = screenshotFixture(t);
  const approved = join(f.root, 'tests/editor/approved.spec.ts');
  mkdirSync(dirname(approved), { recursive: true }); writeFileSync(approved, '// approved');
  const rejected = [
    join(f.root, 'tests/browser/other.spec.ts'),
    join(f.root, 'tests/editor/not-a-spec.ts'),
    join(f.root, 'projects/core-lib/case/editor-source-other/other.spec.ts'),
  ];
  for (const filepath of rejected) {
    mkdirSync(dirname(filepath), { recursive: true }); writeFileSync(filepath, '// rejected');
    assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt),
      [{ state: 'fail', filepath, outputRoot: f.root }]), /approved spec directories/);
  }
  assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt),
    [{ state: 'fail', filepath: `${f.root}/tests/editor/../editor/approved.spec.ts`, outputRoot: f.root }]), /canonical/);
  const alias = join(f.root, 'tests/editor/alias.spec.ts'); symlinkSync(approved, alias);
  assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt),
    [{ state: 'fail', filepath: alias, outputRoot: f.root }]), /symlink/);
});

test('native screenshot preparation clears only its own previous evidence', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); f.shot(failed);
  const first = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  writeFileSync(join(dirname(f.receipt), 'keep.txt'), 'keep');
  prepareNativeFailureScreenshots(f.root, f.receipt);
  assert.equal(existsSync(join(dirname(f.receipt), first.files[0].path)), false);
  assert.equal(readFileSync(join(dirname(f.receipt), 'keep.txt'), 'utf8'), 'keep');
});

test('native failure evidence reports missing PNGs without inventing an attachment', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.deepEqual(result.files, []);
  assert.deepEqual(result.unavailableModules, ['dist/test-out/current/failed.spec.js']);
});

test('native screenshot retention rejects modules from different generated runs', t => {
  const f = screenshotFixture(t); const current = f.module('current.spec.js'); const stale = f.module('stale.spec.js', 'fail', join(f.root, 'dist/test-out/stale'));
  assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [current, stale]), /run|root/i);
});

for (const boundary of ['source-file', 'source-directory', 'module-file', 'destination']) {
  test(`native screenshot retention rejects a ${boundary} symlink`, t => {
    const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); const shot = f.shot(failed);
    const outside = join(f.root, 'outside.png'); writeFileSync(outside, failurePng);
    if (boundary === 'source-file') { rmSync(shot); symlinkSync(outside, shot); }
    if (boundary === 'source-directory') { const dir = dirname(shot); rmSync(dir, { recursive: true }); symlinkSync(f.root, dir); }
    if (boundary === 'module-file') { rmSync(failed.filepath); symlinkSync(outside, failed.filepath); }
    if (boundary === 'destination') {
      mkdirSync(dirname(f.receipt), { recursive: true });
      symlinkSync(f.root, join(dirname(f.receipt), 'vitest.json.failure-screenshots'));
      assert.throws(() => prepareNativeFailureScreenshots(f.root, f.receipt), /symbolic|symlink/i); return;
    }
    assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]), /symbolic|symlink|owned|module/i);
  });
}

test('native screenshot retention rejects a module outside its owned workspace', t => {
  const f = screenshotFixture(t); const other = mkdtempSync(join(tmpdir(), 'native-shot-other-')); t.after(() => rmSync(other, { recursive: true, force: true }));
  const file = f.module('outside.spec.js', 'fail', join(other, 'dist/test-out/current'));
  assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [file]), /owned|root/i);
});

test('native screenshot retention rejects non-PNG contents and ignores non-PNG files', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); f.shot(failed, 'private.txt', Buffer.from('not an attachment'));
  const preparation = prepareNativeFailureScreenshots(f.root, f.receipt);
  assert.deepEqual(retainNativeFailureScreenshots(preparation, [failed]).files, []);
  f.shot(failed, 'failure.png', Buffer.from('not a PNG'));
  assert.throws(() => retainNativeFailureScreenshots(preparation, [failed]), /PNG/i);
});

test('native screenshot retention rejects a generated-run directory symlink', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); f.shot(failed);
  const alias = join(f.root, 'dist/test-out/alias'); symlinkSync(f.outputRoot, alias);
  const throughAlias = { ...failed, filepath: join(alias, 'failed.spec.js'), outputRoot: alias };
  assert.throws(() => retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [throughAlias]), /symbolic|symlink/i);
});

test('native screenshot retention rejects a nested destination symlink', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); f.shot(failed);
  const preparation = prepareNativeFailureScreenshots(f.root, f.receipt);
  symlinkSync(f.root, join(preparation.artifactRoot, 'dist'));
  assert.throws(() => retainNativeFailureScreenshots(preparation, [failed]), /symbolic|symlink/i);
});


test('native failure screenshot count is bounded and omissions are explicit', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  for (let i = 0; i < 65; i++) f.shot(failed, `${String(i).padStart(2, '0')}.png`);
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.equal(result.files.length, 64);
  assert.equal(result.truncated, true);
  assert.equal(result.omittedFiles.length, 1); assert.match(result.omittedFiles[0].source, /failed\.spec\.js\/\d+\.png$/);
  assert.equal(result.omittedFiles[0].reason, 'file-count-limit'); assert.equal(result.omittedFiles[0].bytes, failurePng.length);
  assert.deepEqual(result.unavailableModules, []);
});

test('native failure screenshot byte budget rejects an unreadable oversized sparse file before reading', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  const large = f.shot(failed); truncateSync(large, 32 * 1024 * 1024 + 1); chmodSync(large, 0);
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.deepEqual(result.files, []); assert.equal(result.truncated, true);
  assert.deepEqual(result.omittedFiles, [{ source: 'dist/test-out/current/__screenshots__/failed.spec.js/failure.png', reason: 'byte-limit', bytes: 32 * 1024 * 1024 + 1 }]);
  assert.deepEqual(result.unavailableModules, []);
});

test('native passed modules need no screenshot path validation', t => {
  const f = screenshotFixture(t);
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [{ state: 'pass', filepath: '/irrelevant/no-file', outputRoot: '/irrelevant/no-root' }]);
  assert.deepEqual(result, { files: [], unavailableModules: [], omittedFiles: [], truncated: false, scanTruncated: false, scanTruncation: null });
});


test('native failure screenshot byte budget is cumulative across files', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  const size = 17 * 1024 * 1024;
  for (const name of ['a.png', 'b.png']) truncateSync(f.shot(failed, name), size);
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.equal(result.files.length, 1); assert.equal(result.truncated, true);
  assert.equal(result.omittedFiles.length, 1); assert.match(result.omittedFiles[0].source, /failed\.spec\.js\/[ab]\.png$/);
  assert.equal(result.omittedFiles[0].reason, 'byte-limit'); assert.equal(result.omittedFiles[0].bytes, size);
});


test('native screenshot enumeration and omission metadata are bounded', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  for (let i = 0; i < 200; i++) f.shot(failed, `${i}.png`);
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.equal(result.files.length, 64); assert.equal(result.omittedFiles.length, 64);
  assert.equal(result.scanTruncated, true); assert.equal(result.scanTruncation.reason, 'omission-record-limit');
  assert.match(result.scanTruncation.source, /\.png$/);
});

test('native screenshot enumeration bounds unrelated directory entries', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js');
  for (let i = 0; i < 600; i++) f.shot(failed, `${i}.txt`, Buffer.from('not evidence'));
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.equal(result.scanTruncated, true); assert.equal(result.scanTruncation.reason, 'scanned-entry-limit');
  assert.deepEqual(result.unavailableModules, []); assert.deepEqual(result.files, []);
});

test('native screenshot enumeration bounds directory depth', t => {
  const f = screenshotFixture(t); const failed = f.module('failed.spec.js'); f.shot(failed, 'nested/'.repeat(20) + 'failure.png');
  const result = retainNativeFailureScreenshots(prepareNativeFailureScreenshots(f.root, f.receipt), [failed]);
  assert.equal(result.scanTruncated, true); assert.equal(result.scanTruncation.reason, 'directory-depth-limit');
  assert.deepEqual(result.unavailableModules, []);
});
