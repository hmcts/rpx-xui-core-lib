import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export class EvidenceRunCancelled extends Error {
  /** @param {NodeJS.Signals} signal */
  constructor(signal) { super(`Evidence run cancelled by ${signal}`); this.signal = signal; }
}

function ownerStatus(lock) {
  let owner;
  try { owner = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8')); } catch { return 'owner metadata is missing or invalid'; }
  if (!Number.isSafeInteger(owner.pid) || owner.pid < 1) return 'owner PID is invalid';
  try { process.kill(owner.pid, 0); return `owner PID ${owner.pid} is still running`; }
  catch (error) { return error.code === 'ESRCH' ? `owner PID ${owner.pid} is not running; orphan producers still require inspection` : `owner PID ${owner.pid} cannot be verified`; }
}

// Zombies have terminated and cannot write evidence, even when a container init has not reaped their PIDs.
export function groupTerminalFromSnapshot(snapshot, group) {
  if (typeof snapshot !== 'string' || !snapshot.trim() || !Number.isSafeInteger(group) || group < 1) throw new Error('Process-group state is unavailable');
  const rows = snapshot.trim().split('\n').map(line => line.trim().split(/\s+/));
  if (rows.some(row => row.length !== 3 || !/^\d+$/.test(row[0]) || !/^\d+$/.test(row[1]) || !row[2])) throw new Error('Invalid process-group state');
  const members = rows.filter(row => Number(row[1]) === group);
  return members.every(row => row[2].startsWith('Z') || row[2].startsWith('X'));
}

function ownedGroupTerminal(group) {
  if (process.platform === 'win32') throw new Error('Process-group termination cannot be verified on this platform');
  try { process.kill(-group, 0); }
  catch (error) { if (error.code === 'ESRCH') return true; throw error; }
  const snapshot = execFileSync('/bin/ps', ['-axo', 'pid=,pgid=,stat='], { encoding: 'utf8', timeout: 1000, maxBuffer: 4 * 1024 * 1024 });
  return groupTerminalFromSnapshot(snapshot, group);
}

async function waitForOwnedGroup(group, timeout = 7000) {
  const deadline = Date.now() + timeout;
  while (!ownedGroupTerminal(group)) {
    if (Date.now() >= deadline) throw new Error('Owned evidence process group did not terminate');
    await delay(100);
  }
}

/** @typedef {{status: number | null, signal: NodeJS.Signals | null, error?: Error, stdout: string, stderr: string}} EvidenceCommandResult */

// The callback must await each execute call. Commands have their own process group so cancellation reaches their descendants.
export function withEvidenceRunLock(root, run) {
  const directory = join(root, '.angular');
  const lock = join(directory, 'evidence-run.lock');
  mkdirSync(directory, { recursive: true });
  try { mkdirSync(lock); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Evidence run already active or stale lock at ${lock}; ${ownerStatus(lock)}; check running processes before removing it`);
    throw error;
  }
  const owner = { pid: process.pid, token: randomUUID() };
  try { writeFileSync(join(lock, 'owner.json'), JSON.stringify(owner) + '\n'); }
  catch (error) { rmSync(lock, { recursive: true, force: true }); throw error; }
  /** @type {import('node:child_process').ChildProcess | null} */
  let active = null;
  /** @type {NodeJS.Signals | null} */
  let cancelled = null;
  /** @type {NodeJS.Timeout | undefined} */
  let escalation;
  const terminate = signal => {
    if (!active?.pid) return;
    try {
      if (process.platform === 'win32') active.kill(signal);
      else process.kill(-active.pid, signal);
    } catch (error) { if (error.code !== 'ESRCH') console.error(`Unable to signal owned evidence producer: ${error.message}`); }
  };
  const cancel = signal => {
    if (cancelled) { terminate('SIGKILL'); return; }
    cancelled = signal;
    terminate(signal);
    if (active) {
      escalation = setTimeout(() => terminate('SIGKILL'), 5000);
      escalation.unref();
    }
  };
  const interrupt = () => cancel('SIGINT');
  const shutdown = () => cancel('SIGTERM');
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', shutdown);

  /** @param {string} command
   * @param {string[]} args
   * @param {import('node:child_process').SpawnOptions & { encoding?: BufferEncoding, maxBuffer?: number }} [options]
   * @returns {Promise<EvidenceCommandResult>} */
  const execute = (command, args, options = {}) => new Promise((resolve, reject) => {
    if (cancelled) { reject(new EvidenceRunCancelled(cancelled)); return; }
    if (active) { reject(new Error('Evidence producers must execute sequentially')); return; }
    const child = spawn(command, args, { ...options, detached: process.platform !== 'win32' });
    active = child;
    const stdout = [], stderr = [];
    let bytes = 0;
    /** @type {Error | undefined} */
    let failure;
    if (child.pid) {
      try { writeFileSync(join(lock, 'owner.json'), JSON.stringify({ ...owner, producerPid: child.pid, ...(process.platform === 'win32' ? {} : { producerGroupId: child.pid }) }) + '\n'); }
      catch (error) { failure = error; terminate('SIGKILL'); }
    }
    const collect = (target, chunk) => {
      bytes += chunk.length;
      if (bytes <= (options.maxBuffer ?? 1024 * 1024)) target.push(chunk);
      else if (!failure) { failure = new Error('Evidence producer output exceeded maxBuffer'); terminate('SIGKILL'); }
    };
    child.stdout?.on('data', chunk => collect(stdout, chunk));
    child.stderr?.on('data', chunk => collect(stderr, chunk));
    child.once('error', error => { failure = error; });
    child.once('close', async (status, signal) => {
      if (!failure && !cancelled && (signal === 'SIGINT' || signal === 'SIGTERM')) cancel(signal);
      try {
        // The leader can close before a descendant. Retain its group ID and escalation until the whole owned group is terminal.
        if (child.pid && process.platform !== 'win32') await waitForOwnedGroup(child.pid);
        else if (child.pid && cancelled) throw new Error('Descendant termination requires manual inspection on this platform');
        active = null;
        clearTimeout(escalation);
        if (cancelled) { reject(new EvidenceRunCancelled(cancelled)); return; }
        resolve({ status, signal, ...(failure ? { error: failure } : {}), stdout: Buffer.concat(stdout).toString(options.encoding ?? 'utf8'), stderr: Buffer.concat(stderr).toString(options.encoding ?? 'utf8') });
      } catch (error) {
        terminate('SIGKILL');
        try {
          if (child.pid) await waitForOwnedGroup(child.pid, 2000);
          active = null;
          clearTimeout(escalation);
        } catch { /* Keep ownership and the lock when group termination is unverified. */ }
        reject(error);
      }
    });
  });
  const release = () => {
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', shutdown);
    clearTimeout(escalation);
    if (active) {
      console.error('Evidence lock retained: owned process-group termination is unverified; inspect owner.json and orphan producers before removing it');
      if (cancelled) { process.kill(process.pid, cancelled); return; }
      throw new Error('Cannot release evidence lock while its process group is unverified');
    }
    const recorded = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8'));
    if (recorded.token !== owner.token) throw new Error('Evidence lock ownership changed');
    rmSync(lock, { recursive: true, force: true });
    if (cancelled) process.kill(process.pid, cancelled);
  };
  let result;
  try { result = run(execute); }
  catch (error) { release(); throw error; }
  if (result && typeof result.then === 'function') return Promise.resolve(result).finally(release);
  release();
  return result;
}
