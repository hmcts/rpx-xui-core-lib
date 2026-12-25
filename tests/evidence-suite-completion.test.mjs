import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { groupTerminalFromSnapshot } from '../scripts/evidence-run-lock.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'core-suite-completion-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  write('.nvmrc', `${process.versions.node}\n`);
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'tests/scheduled-browser'), { recursive: true });
  copyFileSync(new URL('./scheduled-browser/run.mjs', import.meta.url), join(root, 'tests/scheduled-browser/run.mjs'));
  write('tests/scheduled-browser/contracts.mjs', `export * from ${JSON.stringify(new URL('./scheduled-browser/contracts.mjs', import.meta.url).href)};export const requiredTitles=()=>[],requiredJourneys=()=>[],verifyMatrixReport=()=>({});`);
  write('tests/contracts.json', '{}');
  for (const name of ['run-evidence-suite.mjs', 'evidence-run-lock.mjs', 'run-unit-suite.mjs', 'run-source-coverage.mjs', 'diagnostic-current.mjs', 'diagnostic-lanes.mjs']) copyFileSync(new URL(`../scripts/${name}`, import.meta.url), join(root, 'scripts', name));
  write('scripts/evidence-identity.mjs', `export const currentIdentity = () => ({sourceSha:'${'a'.repeat(40)}',runId:process.env.CORE_EVIDENCE_RUN_ID,attempt:'1',invocationId:process.env.CORE_EVIDENCE_RUN_ID,dirty:false});`);
  write('scripts/evidence-source-snapshot.mjs', `let reads=0; export const requireBuiltSourceSnapshot=()=> '${'a'.repeat(64)}'; export const sourceSnapshot = () => (++reads>1 && process.env.FAIL_STEP==='source' ? '${'b'.repeat(64)}' : '${'a'.repeat(64)}');`);
  write('scripts/feature-evidence-matrix.mjs', `export function writeFeatureMatrix(){if(process.env.FAIL_STEP==='matrix')throw new Error('injected matrix failure');}`);
  write('scripts/source-coverage-report.mjs', `export function attachSourceCoverageSection(){if(process.env.FAIL_STEP==='coverage')throw new Error('injected coverage failure');return {layers:{editor:{aggregate:{}}}}} export function writeSourceCoverageReport(){return {layers:{editor:{aggregate:{}}}}} export function assertEditorCoverageTarget(){if(process.env.FAIL_STEP==='target')throw new Error('injected target failure');}`);
  write('scripts/native-junit.mjs', `export const prepareNativeJUnit=()=>({}),recordNativeJUnit=()=>({}),verifyNativeJUnitReceipt=()=>({}),nativeJUnitSupport=()=>({}); export function verifyNativeJUnitReceipts(){if(process.env.FAIL_STEP==='native')throw new Error('injected native failure');return 12}`);
  write('scripts/check-contracts.mjs', `import assert from 'node:assert/strict'; import{readFileSync}from'node:fs';import{join}from'node:path'; export function checkContracts(root,identity){const receipt=JSON.parse(readFileSync(join(root,'test-results/lane-provenance/completion.json'),'utf8'));assert.equal(receipt.completed,true);assert.equal(receipt.invocationId,identity.invocationId);assert.equal(receipt.sourceSnapshot,identity.sourceSnapshot);if(process.env.FAIL_STEP==='acceptance')throw new Error('injected final acceptance failure');return 7}`);
  write('.yarn/releases/yarn-4.19.0.cjs', `process.exitCode=process.env.FAIL_STEP==='sequence'?3:0;`);
  write('tests/reporters/browser-check.cjs', `process.exitCode=process.env.FAIL_STEP==='report'?4:0;`);
  mkdirSync(join(root, 'test-results/lane-provenance'), { recursive: true });
  write('test-results/lane-provenance/completion.json', JSON.stringify({ completed: true, stale: true }));
  return root;
}

function run(t, failure = '') {
  const root = fixture(t);
  const result = spawnSync(process.execPath, ['scripts/run-evidence-suite.mjs'], { cwd: root, env: { ...process.env, FAIL_STEP: failure }, encoding: 'utf8' });
  return { root, result, completion: join(root, 'test-results/lane-provenance/completion.json') };
}

test('scheduled browser runner enforces the Node version in the repository .nvmrc', t => {
  const root = fixture(t);
  writeFileSync(join(root, '.nvmrc'), '0.0.0\n');
  const result = spawnSync(process.execPath, ['tests/scheduled-browser/run.mjs', 'firefox'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Scheduled assurance requires Node 0\.0\.0 from \.nvmrc/);
});

test('suite supervisor records bound completion only after every mandatory post-step succeeds', t => {
  const { root, result, completion } = run(t);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(completion));
  const receipt = JSON.parse(readFileSync(completion, 'utf8'));
  const invocation = JSON.parse(readFileSync(join(root, 'test-results/lane-provenance/run.json'), 'utf8'));
  assert.deepEqual(receipt, { schemaVersion: 1, scope: 'test:all', completed: true, ...invocation });
});

for (const failure of ['sequence', 'matrix', 'coverage', 'report', 'target', 'source', 'native', 'acceptance']) {
  test(`suite ${failure} failure cannot leave a replayable completion receipt`, t => {
    const { result, completion } = run(t, failure);
    assert.notEqual(result.status, 0, result.stderr);
    assert.equal(existsSync(completion), false);
  });
}


async function until(predicate, message) {
  const deadline = Date.now() + 3000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, message);
    await delay(10);
  }
}

for (const entry of ['run-evidence-suite.mjs', 'run-unit-suite.mjs', 'run-source-coverage.mjs', 'diagnostic-current.mjs', 'scheduled-browser/run.mjs']) {
for (const signal of /** @type {NodeJS.Signals[]} */ (['SIGINT', 'SIGTERM'])) {
  test(`${entry} ${signal} waits for its owned child before unlocking and dispatches no later step`, async t => {
    const root = fixture(t);
    writeFileSync(join(root, 'controlled-producer.cjs'), `
      const fs = require('node:fs'); const path = require('node:path');
      const {spawn} = require('node:child_process');
      const descendant = spawn(process.execPath, ['-e', \"const fs=require('node:fs');const stop=()=>{fs.writeFileSync('descendant-stopped','yes');process.exit(130)};process.on('SIGINT',stop);process.on('SIGTERM',stop);setInterval(()=>{},1000);process.send('ready');\"], {stdio:['ignore','inherit','inherit','ipc']});
      descendant.on('message',()=>{fs.writeFileSync(path.join(process.cwd(),'producer-ready'),String(process.pid));console.log('owned-ready '+process.pid)});
      const hold = setInterval(() => {}, 1000);
      function stop(){
        fs.writeFileSync(path.join(process.cwd(),'received-signal'), 'yes');
        const polling = setInterval(()=>{if(fs.existsSync(path.join(process.cwd(),'allow-exit'))&&fs.existsSync(path.join(process.cwd(),'descendant-stopped'))){
          fs.writeFileSync(path.join(process.cwd(),'producer-stopped'), 'yes'); clearInterval(hold);clearInterval(polling);process.exit(130);
        }},10);
      }
      process.on('SIGINT',stop);process.on('SIGTERM',stop);
    `);
    writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), "require('../../controlled-producer.cjs');");
    writeFileSync(join(root, 'scripts/core-yarn.mjs'), "import '../controlled-producer.cjs';");
    mkdirSync(join(root, 'node_modules/@playwright/test'), { recursive: true });
    writeFileSync(join(root, 'node_modules/@playwright/test/cli.js'), "require('../../../controlled-producer.cjs');");
    writeFileSync(join(root, 'scripts/feature-evidence-matrix.mjs'), `import{writeFileSync}from'node:fs';export function writeFeatureMatrix(){writeFileSync('post-step-dispatched','yes')}`);
    const child = spawn(process.execPath, entry === 'scheduled-browser/run.mjs' ? ['tests/scheduled-browser/run.mjs', 'firefox'] : [`scripts/${entry}`], { cwd: root, env: { ...process.env, CI: '' }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const exited = once(child, 'exit');
    let producerPid;
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-8192); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-8192); });
    try {
      await until(() => existsSync(join(root, 'producer-ready')), 'owned producer did not start');
      producerPid = Number(readFileSync(join(root, 'producer-ready'), 'utf8'));
      child.kill(signal);
      await until(() => existsSync(join(root, 'received-signal')), `owned producer did not receive ${signal}`);
      assert.equal(existsSync(join(root, '.angular/evidence-run.lock')), true, 'lock must remain while the producer can still write');
      assert.equal(existsSync(join(root, 'producer-stopped')), false);
      writeFileSync(join(root, 'allow-exit'), 'yes');
      const [code, actualSignal] = await exited;
      assert.equal(actualSignal, signal);
      assert.equal(code, null);
      assert.equal(existsSync(join(root, '.angular/evidence-run.lock')), false);
      assert.equal(existsSync(join(root, 'post-step-dispatched')), false);
      assert.equal(existsSync(join(root, 'descendant-stopped')), true);
    } catch (error) {
      t.diagnostic(JSON.stringify({ exitCode: child.exitCode, signalCode: child.signalCode, stdout, stderr }));
      throw error;
    } finally {
      if (!existsSync(join(root, 'producer-stopped'))) {
        try { producerPid ??= JSON.parse(readFileSync(join(root, '.angular/evidence-run.lock/owner.json'), 'utf8')).producerPid; } catch {}
        for (const group of [producerPid, child.pid].filter(Boolean)) { try { process.kill(-group, 'SIGKILL'); } catch {} }
      }
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await exited;
    }
  });
}
}

test('an unresponsive producer is terminated before cancellation releases its lock', { timeout: 10000 }, async t => {
  const root = fixture(t);
  writeFileSync(join(root, '.yarn/releases/yarn-4.19.0.cjs'), `const fs=require('node:fs');process.on('SIGINT',()=>fs.writeFileSync('received-signal','yes'));setInterval(()=>{},1000);fs.writeFileSync('producer-ready',String(process.pid));`);
  const child = spawn(process.execPath, ['scripts/run-evidence-suite.mjs'], { cwd: root, detached: true, stdio: 'ignore' });
  const exited = once(child, 'exit');
  let producerPid;
  try {
    await until(() => {
      const ready = join(root, 'producer-ready');
      if (!existsSync(ready)) return false;
      const pid = Number(readFileSync(ready, 'utf8'));
      return Number.isSafeInteger(pid) && pid > 0;
    }, 'owned producer did not start');
    producerPid = Number(readFileSync(join(root, 'producer-ready'), 'utf8'));
    child.kill('SIGINT');
    await until(() => existsSync(join(root, 'received-signal')), 'owned producer did not receive SIGINT');
    assert.ok(existsSync(join(root, '.angular/evidence-run.lock')));
    const [code, signal] = await exited;
    assert.equal(code, null);
    assert.equal(signal, 'SIGINT');
    assert.equal(existsSync(join(root, '.angular/evidence-run.lock')), false);
    const { status, stdout } = spawnSync('/bin/ps', ['-axo', 'pid=,pgid=,stat='], { encoding: 'utf8' });
    assert.equal(status, 0);
    assert.equal(groupTerminalFromSnapshot(stdout, producerPid), true, 'the terminated producer group cannot write evidence');
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      if (producerPid) { try { process.kill(-producerPid, 'SIGKILL'); } catch {} }
      child.kill('SIGKILL');
    }
    await exited;
  }
});
