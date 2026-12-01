// Append-only, hash-chained evidence log: .proofline/evidence.jsonl
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { sha256, canon } from './util.mjs';

export const GENESIS = '0'.repeat(64);
export const logPath = (root) => path.join(root, '.proofline', 'evidence.jsonl');

export function readLog(root) {
  const f = logPath(root);
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

export function entryHash(e) {
  const { hash, ...body } = e;
  return sha256(canon(body));
}

const LOCK_WAIT_MS = 5000;
const LOCK_STALE_MS = 30000;

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'ESRCH' ? false : true; }
}

/** Read complete, published contenders and reclaim only their unique, never-reused state paths. */
function readContenders(lock) {
  const contenders = [];
  for (const name of fs.readdirSync(lock)) {
    if (name.startsWith('.')) continue; // unpublished state updates
    const f = path.join(lock, name);
    let stat, state;
    try {
      stat = fs.statSync(f);
      state = JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      if (error instanceof SyntaxError) state = null;
      else throw error;
    }
    const alive = processAlive(state?.pid);
    if (alive === false || (alive === null && Date.now() - stat.mtimeMs >= LOCK_STALE_MS)) {
      try { fs.unlinkSync(f); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      continue;
    }
    contenders.push({
      name,
      number: Number.isSafeInteger(state?.number) && state.number > 0 ? state.number : 0,
      choosing: state?.choosing !== false,
    });
  }
  return contenders;
}

function writeContender(lock, name, choosing, number) {
  const f = path.join(lock, name);
  const temp = path.join(lock, `.${name}.${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temp, JSON.stringify({ pid: process.pid, choosing, number }), { flag: 'wx' });
    fs.renameSync(temp, f);
  } finally {
    try { fs.unlinkSync(temp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

/**
 * Filesystem bakery lock. The lock directory persists; each acquisition publishes an immutable-name ticket.
 * Unlike reclaiming a singleton lock directory, deleting a stale contender can never delete a successor's lock.
 */
function acquireEvidenceLock(f) {
  const lock = `${f}.lock`;
  fs.mkdirSync(lock, { recursive: true });
  const name = randomUUID();
  const own = path.join(lock, name);
  const deadline = Date.now() + LOCK_WAIT_MS;
  let delay = 2;
  writeContender(lock, name, true, 0);
  try {
    const number = readContenders(lock).reduce((max, c) => Math.max(max, c.number), 0) + 1;
    if (!Number.isSafeInteger(number)) throw new Error('evidence lock ticket overflow');
    writeContender(lock, name, true, number);
    writeContender(lock, name, false, number);
    for (;;) {
      const contenders = readContenders(lock);
      const current = contenders.find((c) => c.name === name);
      if (!current || current.choosing || current.number !== number) throw new Error('evidence lock ownership lost');
      const blocked = contenders.some((c) => c.name !== name && (c.choosing ||
        (c.number > 0 && (c.number < number || (c.number === number && c.name < name)))));
      if (!blocked) return () => fs.unlinkSync(own);
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error(`timed out after ${LOCK_WAIT_MS}ms waiting for evidence lock ${lock}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(delay, remaining));
      delay = Math.min(delay * 2, 25);
    }
  } catch (error) {
    try { fs.unlinkSync(own); } catch (cleanup) { if (cleanup.code !== 'ENOENT') throw cleanup; }
    throw error;
  }
}

/** Append an event. Returns the stored entry. The read-tail/append transaction is serialized across processes. */
export function record(root, type, data, { actor = 'proofline' } = {}) {
  const f = logPath(root);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const release = acquireEvidenceLock(f);
  try {
    const log = readLog(root);
    const prev = log.length ? log.at(-1).hash : GENESIS;
    const e = { seq: log.length, ts: new Date().toISOString(), type, actor, data, prev };
    e.hash = entryHash(e);
    const fd = fs.openSync(f, 'a');
    try { fs.writeSync(fd, JSON.stringify(e) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    return e;
  } finally { release(); }
}

/** Verify the chain. Any edit, deletion or reorder breaks it. */
export function verifyChain(root) {
  const log = readLog(root);
  let prev = GENESIS;
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.seq !== i) return { ok: false, at: i, reason: 'sequence gap or reorder' };
    if (e.prev !== prev) return { ok: false, at: i, reason: 'prev hash mismatch (entry removed or edited)' };
    if (entryHash(e) !== e.hash) return { ok: false, at: i, reason: 'entry hash mismatch (entry edited)' };
    prev = e.hash;
  }
  return { ok: true, entries: log.length, head: prev };
}
