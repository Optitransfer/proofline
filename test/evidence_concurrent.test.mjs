import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { record, readLog, verifyChain, logPath } from '../src/evidence.mjs';
import * as P from '../src/index.mjs';
import { repo, addTask, commitBeforeBase } from './helpers.mjs';

const evidenceModule = JSON.stringify(new URL('../src/evidence.mjs', import.meta.url).href);
const engineModule = JSON.stringify(new URL('../src/engine.mjs', import.meta.url).href);

function runAll(children) {
  return Promise.all(children.map((child) => new Promise((resolve, reject) => {
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderr }));
  })));
}

test('concurrent recorders preserve every entry and the hash chain', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-ev-concurrent-'));
  const start = path.join(root, 'start');
  const workers = 12;
  const entriesPerWorker = 10;
  const children = [];
  for (let worker = 0; worker < workers; worker++) {
    const source = `
      import fs from 'node:fs';
      import { record } from ${evidenceModule};
      const deadline = Date.now() + 5000;
      while (!fs.existsSync(${JSON.stringify(start)})) {
        if (Date.now() >= deadline) throw new Error('recorder start barrier timed out');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
      }
      for (let i = 0; i < ${entriesPerWorker}; i++) {
        record(${JSON.stringify(root)}, 'concurrent', { worker: ${worker}, i });
      }
    `;
    children.push(spawn(process.execPath, ['--input-type=module', '--eval', source], { stdio: ['ignore', 'ignore', 'pipe'] }));
  }
  fs.writeFileSync(start, 'go');
  const results = await runAll(children);
  for (const result of results) assert.equal(result.code, 0, result.stderr);

  const log = readLog(root);
  const expected = new Set(Array.from({ length: workers * entriesPerWorker }, (_, n) => `${Math.floor(n / entriesPerWorker)}:${n % entriesPerWorker}`));
  assert.equal(log.length, expected.size);
  assert.deepEqual(new Set(log.map((e) => `${e.data.worker}:${e.data.i}`)), expected);
  assert.deepEqual(log.map((e) => e.seq), Array.from({ length: expected.size }, (_, i) => i));
  assert.deepEqual(verifyChain(root), { ok: true, entries: expected.size, head: log.at(-1).hash });
});

test('an abandoned stale evidence lock is recovered', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-ev-stale-'));
  const lock = `${logPath(root)}.lock`;
  fs.mkdirSync(lock, { recursive: true });
  fs.writeFileSync(path.join(lock, 'owner'), JSON.stringify({ pid: 2147483647, token: 'abandoned' }));
  fs.utimesSync(lock, new Date(0), new Date(0));
  record(root, 'after_stale_lock', { recovered: true });
  assert.equal(verifyChain(root).ok, true);
  assert.deepEqual(readLog(root).map((e) => e.type), ['after_stale_lock']);
});

test('concurrent stale reclaimers cannot revoke a new acquisition', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-ev-stale-race-'));
  const lock = `${logPath(root)}.lock`;
  const start = path.join(root, 'start');
  fs.mkdirSync(lock, { recursive: true });
  fs.writeFileSync(path.join(lock, 'owner'), JSON.stringify({ pid: 2147483647, token: 'abandoned' }));
  fs.utimesSync(lock, new Date(0), new Date(0));
  const children = Array.from({ length: 8 }, (_, worker) => {
    const source = `
      import fs from 'node:fs';
      import { record } from ${evidenceModule};
      const deadline = Date.now() + 5000;
      while (!fs.existsSync(${JSON.stringify(start)})) {
        if (Date.now() >= deadline) throw new Error('recorder start barrier timed out');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
      }
      record(${JSON.stringify(root)}, 'stale_race', { worker: ${worker} });
    `;
    return spawn(process.execPath, ['--input-type=module', '--eval', source], { stdio: ['ignore', 'ignore', 'pipe'] });
  });
  fs.writeFileSync(start, 'go');
  const results = await runAll(children);
  for (const result of results) assert.equal(result.code, 0, result.stderr);
  const log = readLog(root);
  assert.equal(log.length, children.length);
  assert.deepEqual(new Set(log.map((e) => e.data.worker)), new Set(children.map((_, i) => i)));
  assert.equal(verifyChain(root).ok, true);
});

test('concurrent gates never expose partial latest JSON or Markdown reports', async () => {
  const root = repo();
  addTask(root, { id: 'T', title: 'concurrent reports', criteria: [{ verifier: { type: 'command', cmd: 'true' } }] });
  commitBeforeBase(root);
  P.taskNext(root);
  const source = `import { gate } from ${engineModule}; gate(${JSON.stringify(root)}, 'T');`;
  const children = Array.from({ length: 6 }, () => spawn(process.execPath, ['--input-type=module', '--eval', source], { stdio: ['ignore', 'ignore', 'pipe'] }));
  const latestJson = path.join(root, '.proofline', 'reports', 'T-latest.json');
  const latestMd = path.join(root, '.proofline', 'reports', 'T-latest.md');
  let active = true;
  let observations = 0;
  let readError = null;
  const reader = (async () => {
    while (active && !readError) {
      try {
        const json = JSON.parse(fs.readFileSync(latestJson, 'utf8'));
        const markdown = fs.readFileSync(latestMd, 'utf8');
        assert.equal(json.task, 'T');
        assert.match(markdown, /^# Proofline gate: T is \*\*(PASS|FAIL|BLOCKED)\*\*/);
        assert.match(markdown, /## Known limits\n/);
        observations++;
      } catch (error) {
        if (error.code !== 'ENOENT') readError = error;
      }
      await yieldToEventLoop();
    }
  })();
  const results = await runAll(children);
  active = false;
  await reader;
  for (const result of results) assert.equal(result.code, 0, result.stderr);
  assert.ifError(readError);
  assert.ok(observations > 0, 'the latest reports were read while gates were still running');
  assert.equal(JSON.parse(fs.readFileSync(latestJson, 'utf8')).task, 'T');
  assert.match(fs.readFileSync(latestMd, 'utf8'), /## Known limits\n/);
  assert.equal(verifyChain(root).ok, true);
});
