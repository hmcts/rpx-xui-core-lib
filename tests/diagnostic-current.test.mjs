import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runDiagnostic } from '../scripts/diagnostic-current.mjs';
function withCI(t, value) {
  const previous = process.env.CI;
  t.after(() => {
    if (previous === undefined) delete process.env.CI;
    else process.env.CI = previous;
  });
  if (value === undefined) delete process.env.CI;
  else process.env.CI = value;
}
const test = (name, callback) => nodeTest(name, async t => {
  withCI(t, undefined);
  return callback(t);
});
nodeTest('rejects diagnostic runs in CI before running any lane', async t => {
  withCI(t, 'true');
  let calls = 0;
  await assert.rejects(() => runDiagnostic('/unused', () => { calls++; return { status: 0 }; }, identity, () => 'same'), /Diagnostic mode is local only/);
  assert.equal(calls, 0);
});
const identity = () => ({sourceSha:'fixture',runId:'fixture',attempt:'1',invocationId:process.env.CORE_EVIDENCE_RUN_ID,dirty:false});
function matrixFixture(root) {
  mkdirSync(join(root, 'tests'));
  for (const name of ['contracts.json', 'feature-evidence-map.json']) {
    copyFileSync(new URL(`./${name}`, import.meta.url), join(root, 'tests', name));
  }
  return name => {
    if (name === 'browser') {
      mkdirSync(join(root, 'test-results/odhin/browser'), { recursive: true });
      writeFileSync(join(root, 'test-results/odhin/browser/index.html'), '<html><body></body></html>');
    }
  };
}
test('preserves previous results and records failed lint while running later lanes', async t => {
  const root = mkdtempSync(join(tmpdir(),'diagnostic-test-')); t.after(() => rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'test-results')); writeFileSync(join(root,'test-results','original.txt'),'old evidence');
  mkdirSync(join(root,'playwright-report')); writeFileSync(join(root,'playwright-report','index.html'),'old report');
  const called = [];
  const report = await runDiagnostic(root, name => { called.push(name); return {status:name === 'lint' ? 2 : 0}; }, identity, () => 'same');
  assert.equal(report.passed,false); assert.equal(report.releaseReady,false);
  assert.equal(readFileSync(join(report.backup,'test-results','original.txt'),'utf8'),'old evidence');
  assert.equal(readFileSync(join(report.backup,'playwright-report','index.html'),'utf8'),'old report');
  assert.ok(called.includes('cacheBrowser'));
  const saved = JSON.parse(readFileSync(join(root,'test-results','diagnostic-status.json'),'utf8'));
  assert.equal(saved.results.find(x => x.name === 'lint').exitCode,2);
  assert.equal(saved.sourceSnapshot,'same');
});
test('source change prevents a passing report', async t => {
  const root = mkdtempSync(join(tmpdir(),'diagnostic-test-')); t.after(() => rmSync(root,{recursive:true,force:true}));
  let calls=0; const report = await runDiagnostic(root, () => ({status:0}), identity, () => ++calls < 3 ? 'before' : 'after');
  assert.equal(report.passed,false); assert.equal(report.sourceChanged,true);
});
test('source change before running aborts and preserves backup', async t => {
  const root = mkdtempSync(join(tmpdir(),'diagnostic-test-')); t.after(() => rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'test-results')); writeFileSync(join(root,'test-results','original.txt'),'old');
  let calls=0; await assert.rejects(() => runDiagnostic(root, () => { throw new Error('must not run'); }, identity, () => ++calls === 1 ? 'before' : 'after'), /Source changed/);
});

test('passes the requested checkout as the working directory to every child', async t => {
  const root = mkdtempSync(join(tmpdir(),'diagnostic-test-')); t.after(() => rmSync(root,{recursive:true,force:true}));
  const cwdValues = [];
  await runDiagnostic(root, (_name, _kind, _command, cwd) => { cwdValues.push(cwd); return {status:0}; }, identity, () => 'same');
  assert.ok(cwdValues.length > 1);
  assert.ok(cwdValues.every(cwd => cwd === root));
});

test('a failed lint run adds a clearly unavailable feature matrix', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-matrix-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const prepare = matrixFixture(root);
  const report = await runDiagnostic(root, name => {
    prepare(name);
    return { status: name === 'lint' ? 1 : 0 };
  }, identity, () => 'same');
  const html = readFileSync(join(root, 'test-results/odhin/browser/index.html'), 'utf8');
  assert.equal(report.passed, false);
  assert.equal(report.featureMatrix, 'unavailable');
  assert.match(html, /Unavailable: run or gate incomplete/);
  assert.doesNotMatch(html, /required cases passed/);
});
test('a successful browser step without its report fails the diagnostic', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-missing-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const report = await runDiagnostic(root, () => ({status:0}), identity, () => 'same');
  assert.equal(report.featureMatrix, 'not produced');
  assert.equal(report.passed, false);
});
test('a failed final matrix browser check fails and is recorded', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-check-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const prepare = matrixFixture(root);
  const report = await runDiagnostic(root, name => {
    prepare(name);
    return { status: name === 'diagnostic-report' ? 3 : 0 };
  }, identity, () => 'same');
  assert.equal(report.passed, false);
  assert.equal(report.results.find(result => result.name === 'diagnostic-report').exitCode, 3);
});

test('second backup move failure names retained paths and starts no lanes', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-backup-error-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results')); writeFileSync(join(root, 'test-results', 'original.txt'), 'old evidence');
  mkdirSync(join(root, 'playwright-report')); writeFileSync(join(root, 'playwright-report', 'index.html'), 'old report');
  let backupPath; let moves = 0; let lanes = 0;
  const move = (source, destination) => { backupPath = join(destination, '..'); if (++moves === 2) throw new Error('injected rename failure'); renameSync(source, destination); };
  await assert.rejects(() => runDiagnostic(root, () => { lanes++; return {status: 0}; }, identity, () => 'same', move), error => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /injected rename failure/);
    assert.ok(error.message.includes(backupPath));
    assert.match(error.message, /test-results/);
    assert.match(error.message, /playwright-report/);
    return true;
  });
  assert.equal(lanes, 0);
  assert.equal(readFileSync(join(backupPath, 'test-results/original.txt'), 'utf8'), 'old evidence');
  assert.equal(readFileSync(join(root, 'playwright-report/index.html'), 'utf8'), 'old report');
  assert.equal(existsSync(join(root, '.angular/evidence-run.lock')), false);
});

test('completed diagnostic backup rotation keeps only the most recent owned cache', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-retention-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results')); writeFileSync(join(root, 'test-results/original.txt'), 'previous');
  const first = await runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same');
  const second = await runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same');
  assert.notEqual(first.backup, second.backup);
  assert.equal(existsSync(first.backup), false);
  assert.ok(existsSync(join(second.backup, 'test-results/diagnostic-status.json')));
});

test('failed replacement backup preserves the previous completed cache', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-retention-failed-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results')); writeFileSync(join(root, 'test-results/original.txt'), 'previous');
  const first = await runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same');
  await assert.rejects(() => runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same', () => { throw new Error('injected backup failure'); }), /injected backup failure/);
  assert.equal(readFileSync(join(first.backup, 'test-results/original.txt'), 'utf8'), 'previous');
});


test('cache rotation preserves partial, legacy and symlinked backup evidence', async t => {
  const root = mkdtempSync(join(tmpdir(), 'diagnostic-retention-guards-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const external = mkdtempSync(join(tmpdir(), 'diagnostic-external-')); t.after(() => rmSync(external, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results')); writeFileSync(join(root, 'test-results/original.txt'), 'previous');
  await runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same');
  const partial = join(root, '.angular/diagnostic-backup-partial');
  const legacy = join(root, '.angular/diagnostic-backup-legacy');
  mkdirSync(partial); mkdirSync(legacy);
  writeFileSync(join(partial, 'backup-state.json'), JSON.stringify({ schemaVersion: 1, kind: 'core-diagnostic-cache', root: resolve(root), completed: false }));
  writeFileSync(join(partial, 'retained.txt'), 'partial evidence');
  writeFileSync(join(legacy, 'retained.txt'), 'legacy evidence');
  writeFileSync(join(external, 'backup-state.json'), JSON.stringify({ schemaVersion: 1, kind: 'core-diagnostic-cache', root: resolve(root), completed: true }));
  writeFileSync(join(external, 'retained.txt'), 'external evidence');
  symlinkSync(external, join(root, '.angular/diagnostic-backup-linked'), 'dir');
  await runDiagnostic(root, () => ({ status: 1 }), identity, () => 'same');
  assert.equal(readFileSync(join(partial, 'retained.txt'), 'utf8'), 'partial evidence');
  assert.equal(readFileSync(join(legacy, 'retained.txt'), 'utf8'), 'legacy evidence');
  assert.equal(readFileSync(join(external, 'retained.txt'), 'utf8'), 'external evidence');
});
