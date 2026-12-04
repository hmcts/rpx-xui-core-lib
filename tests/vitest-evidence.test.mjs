import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectVitestResults } from './reporters/vitest-evidence-reporter.mjs';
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
