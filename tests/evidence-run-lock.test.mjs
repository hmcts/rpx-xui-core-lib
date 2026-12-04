import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupTerminalFromSnapshot, withEvidenceRunLock } from '../scripts/evidence-run-lock.mjs';
import { runDiagnostic } from '../scripts/diagnostic-current.mjs';

const lockModule = new URL('../scripts/evidence-run-lock.mjs', import.meta.url).href;
const strictRunner = fileURLToPath(new URL('../scripts/run-evidence-suite.mjs', import.meta.url));

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'evidence-lock-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'test-results'));
  writeFileSync(join(root, 'test-results', 'original.txt'), 'retained');
  return root;
}

test('strict and diagnostic runs reject a concurrent owner before touching reports', async t => {
  const root = fixture(t);
  const script = `import {withEvidenceRunLock} from ${JSON.stringify(lockModule)}; withEvidenceRunLock(process.argv[1], () => { process.stdout.write('locked\\n'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5000); });`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script, root], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  assert.match(String((await once(child.stdout, 'data'))[0]), /locked/);
  const previousCI = process.env.CI;
  try {
    delete process.env.CI;
    await assert.rejects(() => runDiagnostic(root), /already active or stale lock/);
  } finally {
    if (previousCI === undefined) delete process.env.CI;
    else process.env.CI = previousCI;
  }
  const strict = spawnSync(process.execPath, [strictRunner], { cwd: root, encoding: 'utf8' });
  assert.notEqual(strict.status, 0);
  assert.match(strict.stderr, /already active or stale lock/);
  assert.equal(readFileSync(join(root, 'test-results', 'original.txt'), 'utf8'), 'retained');
  child.kill('SIGKILL');
  await once(child, 'exit');
  assert.ok(existsSync(join(root, '.angular', 'evidence-run.lock')), 'crash leaves fail-closed lock');
  assert.throws(() => withEvidenceRunLock(root, () => {}), /already active or stale lock/);
});

test('lock is removed on normal failure and can be reused', t => {
  const root = fixture(t);
  assert.throws(() => withEvidenceRunLock(root, () => { throw new Error('failure'); }), /failure/);
  assert.equal(existsSync(join(root, '.angular', 'evidence-run.lock')), false);
  assert.equal(withEvidenceRunLock(root, () => 42), 42);
});

test('stale lock requires explicit inspection rather than automatic takeover', t => {
  const root = fixture(t);
  mkdirSync(join(root, '.angular', 'evidence-run.lock'), { recursive: true });
  assert.throws(() => withEvidenceRunLock(root, () => {}), /check running processes/);
  assert.ok(existsSync(join(root, '.angular', 'evidence-run.lock')));
});


test('async ownership remains exclusive until the producer promise settles', async t => {
  const root = fixture(t);
  /** @type {() => void} */
  let release = () => { throw new Error('fixture promise not initialized'); };
  const pending = new Promise(resolve => { release = () => resolve(undefined); });
  const running = withEvidenceRunLock(root, async () => { await pending; return 42; });
  assert.ok(existsSync(join(root, '.angular/evidence-run.lock')));
  assert.throws(() => withEvidenceRunLock(root, () => {}), /still running/);
  release();
  assert.equal(await running, 42);
  assert.equal(existsSync(join(root, '.angular/evidence-run.lock')), false);
});

test('a dead owner is diagnosed without unsafe automatic takeover from orphan producers', t => {
  const root = fixture(t);
  mkdirSync(join(root, '.angular/evidence-run.lock'), { recursive: true });
  writeFileSync(join(root, '.angular/evidence-run.lock/owner.json'), JSON.stringify({ pid: 2147483647 }));
  let started = false;
  assert.throws(() => withEvidenceRunLock(root, () => { started = true; }), /owner PID 2147483647 is not running; orphan producers still require inspection/);
  assert.equal(started, false);
  assert.ok(existsSync(join(root, '.angular/evidence-run.lock')));
});

test('cancellation keeps group ownership after its leader exits while a descendant ignores termination', { timeout: 25000 }, async t => {
  const root = fixture(t);
  const write = (name, text) => writeFileSync(join(root, name), text);
  write('descendant.mjs', `import{writeFileSync}from'node:fs';process.on('SIGTERM',()=>{});writeFileSync('descendant.pid',String(process.pid));setInterval(()=>{},1000);`);
  write('leader.mjs', `import{spawn}from'node:child_process';spawn(process.execPath,['descendant.mjs'],{stdio:'inherit'});setInterval(()=>{},1000);`);
  write('supervisor.mjs', `import{withEvidenceRunLock}from${JSON.stringify(lockModule)};await withEvidenceRunLock(process.cwd(),async execute=>{await execute(process.execPath,['leader.mjs'],{stdio:'inherit'})});`);
  const supervisor = spawn(process.execPath, ['supervisor.mjs'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let supervisorStdout = '';
  let supervisorStderr = '';
  supervisor.stdout.setEncoding('utf8').on('data', chunk => { supervisorStdout += chunk; });
  supervisor.stderr.setEncoding('utf8').on('data', chunk => { supervisorStderr += chunk; });
  const exited = once(supervisor, 'close', { signal: t.signal });
  const readProducerGroup = () => {
    try {
      const owner = JSON.parse(readFileSync(join(root, '.angular/evidence-run.lock/owner.json'), 'utf8'));
      return owner.producerGroupId ?? owner.producerPid;
    } catch { return undefined; }
  };
  let group, descendant;
  const wait = async (predicate, message) => {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      assert.ok(Date.now() < deadline, message);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };
  try {
    await wait(() => {
      group = readProducerGroup();
      return Number.isSafeInteger(group) && group > 0;
    }, 'producer process group was not recorded');
    await wait(() => existsSync(join(root, 'descendant.pid')), 'descendant did not start');
    descendant = Number(readFileSync(join(root, 'descendant.pid'), 'utf8'));
    supervisor.kill('SIGTERM');
    await wait(() => { try { process.kill(group, 0); return false; } catch (error) { return error.code === 'ESRCH'; } }, 'leader did not terminate');
    assert.ok(existsSync(join(root, '.angular/evidence-run.lock')), 'a surviving descendant still owns the evidence directory');
    assert.equal(supervisor.exitCode, null);
    let descendantProbe;
    try { process.kill(descendant, 0); descendantProbe = 'alive'; }
    catch (error) { descendantProbe = `${error.code}: ${error.message}`; }
    const beforeExitProcesses = spawnSync('/bin/ps', ['-axo', 'pid=,pgid=,stat='], { encoding: 'utf8', timeout: 1000 });
    const beforeExitRows = beforeExitProcesses.stdout?.split('\n').filter(row => row.trim().split(/\s+/)[1] === String(group));
    assert.equal(descendantProbe, 'alive', JSON.stringify({ group, descendant, supervisorExitCode: supervisor.exitCode, supervisorSignalCode: supervisor.signalCode, supervisorStdout, supervisorStderr, psStatus: beforeExitProcesses.status, psError: beforeExitProcesses.error?.message, groupRows: beforeExitRows }, null, 2));
    const [code, signal] = await exited;
    assert.equal(code, null);
    assert.equal(signal, 'SIGTERM');
    const lockPath = join(root, '.angular/evidence-run.lock');
    const lockExists = existsSync(lockPath);
    let owner;
    if (lockExists) {
      try { owner = JSON.parse(readFileSync(join(lockPath, 'owner.json'), 'utf8')); }
      catch (error) { owner = `unreadable: ${error.message}`; }
    }
    const processes = spawnSync('/bin/ps', ['-axo', 'pid=,pgid=,stat='], { encoding: 'utf8', timeout: 1000 });
    const groupRows = processes.stdout?.split('\n').filter(row => row.trim().split(/\s+/)[1] === String(group));
    assert.equal(lockExists, false, JSON.stringify({ code, signal, group, descendant, owner, supervisorStdout, supervisorStderr, psStatus: processes.status, psSignal: processes.signal, psError: processes.error?.message, groupRows }, null, 2));
    const status = spawnSync('/bin/ps', ['-p', String(descendant), '-o', 'stat='], { encoding: 'utf8' });
    assert.ok(status.status === 1 || status.status === 0 && /^Z/.test(status.stdout.trim()), `descendant remains executable: ${status.stdout}`);
  } finally {
    group ??= readProducerGroup();
    if (Number.isSafeInteger(group) && group > 0) { try { process.kill(-group, 'SIGKILL'); } catch {} }
    if (supervisor.exitCode === null && supervisor.signalCode === null) supervisor.kill('SIGKILL');
    await exited.catch(() => {});
  }
});


test('group terminal proof distinguishes zombies from executable or unknown descendants', () => {
  assert.equal(groupTerminalFromSnapshot('10 50 Z\n11 50 Zs\n12 60 S', 50), true);
  assert.equal(groupTerminalFromSnapshot('10 50 Z\n11 50 S', 50), false);
  assert.equal(groupTerminalFromSnapshot('10 50 ?\n12 60 S', 50), false);
  assert.equal(groupTerminalFromSnapshot('12 60 S', 50), true);
  for (const snapshot of ['', 'PID PGID STAT', '10 50 Z extra', '10 invalid Z']) assert.throws(() => groupTerminalFromSnapshot(snapshot, 50), /state/);
});
