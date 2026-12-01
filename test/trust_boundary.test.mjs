import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { buildReceipt } from '../src/receipt.mjs';
import { gate, verifyTask } from '../src/engine.mjs';
import { handle } from '../src/mcp.mjs';
import { runInSandbox } from '../src/isolate.mjs';
import { verifyReceipt } from '../src/verify-receipt.mjs';
import { makeTask, skeleton } from '../src/contract.mjs';

const PAYLOAD_TYPE = 'application/vnd.in-toto+json';
const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const markerCommand = 'node -e "require(\'node:fs\').writeFileSync(\'executed\', \'yes\')"';

function repoWithCommand(command, { armed = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-trust-'));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 'trust@example.test']);
  git(root, ['config', 'user.name', 'trust fixture']);
  fs.writeFileSync(path.join(root, 'package.json'), '{ "type": "module" }\n');
  const contract = skeleton('trust-boundary');
  contract.tasks = [makeTask({
    id: 'T', title: 'Trust boundary', scope: ['**'],
    criteria: [{ id: 'T-AC01', statement: 'command', verifier: { type: 'command', cmd: command, expect_exit: 0 } }],
  })];
  fs.writeFileSync(path.join(root, 'proofline.json'), JSON.stringify(contract, null, 2) + '\n');
  if (armed) {
    const { publicKey } = crypto.generateKeyPairSync('ed25519');
    fs.mkdirSync(path.join(root, 'guard'));
    fs.writeFileSync(path.join(root, 'guard', 'owner.pub'), publicKey.export({ type: 'spki', format: 'pem' }));
  }
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  const base = git(root, ['rev-parse', 'HEAD']);
  git(root, ['commit', '-q', '--allow-empty', '-m', 'work']);
  return { root, base, head: git(root, ['rev-parse', 'HEAD']), marker: path.join(root, 'executed') };
}

function pae(payloadType, payload) {
  const type = Buffer.from(payloadType);
  const body = Buffer.from(payload);
  return Buffer.concat([Buffer.from(`DSSEv1 ${type.length} `), type, Buffer.from(` ${body.length} `), body]);
}

function contractStatement({ level = 'L1', kid = 'local', head = 'a'.repeat(40), base = 'b'.repeat(40) } = {}) {
  const tree = 'c'.repeat(40);
  return {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: head, digest: { gitCommit: head, gitTree: tree } }],
    predicateType: 'https://proofline.dev/receipt/v1',
    predicate: {
      level,
      producer: 'trust-boundary-test',
      decision: 'PASS', exitCode: 0,
      base: { gitCommit: base, gitTree: tree, ref: base },
      head: { gitCommit: head, gitTree: tree, ref: head },
      task: { id: 'T', title: 'Trust boundary', phase: 'implement', contract_hash: 'd'.repeat(64) },
      tests: {
        changed: [],
        red_on_base: { ran: false, failed: null, output_sha256: null },
        green_on_head: { ran: false, passed: null, output_sha256: null },
        attempts: [],
      },
      suite: { ran: false, command: null, exit: null, count: null, duration_ms: null, output_sha256: null, runs: [] },
      metrics: [],
      scope: { ran: false, allowed: [], changed: [], pass: null },
      forbidden: { ran: true, findings: [], pass: true },
      claims: { ran: false, reported: [], reconciled: null },
      agent: { role: 'test', kid, run_id: null, model: null, trace: null },
      repository: { url: null, visibility: 'private' },
      timestamps: { started: '2026-01-01T00:00:00.000Z', finished: '2026-01-01T00:00:01.000Z' },
      heuristic: true, heuristic_ran: true, coverage_limits: [],
      isolation: { ran: true, isolated: false, env_digest: null },
    },
  };
}

function signedEnvelope(statement, privateKey, keyid = 'local') {
  const payload = Buffer.from(JSON.stringify(statement));
  const sig = crypto.sign(null, pae(PAYLOAD_TYPE, payload), privateKey);
  return { payloadType: PAYLOAD_TYPE, payload: payload.toString('base64'), signatures: [{ keyid, sig: sig.toString('base64') }] };
}

function call(root, name, args = {}) {
  return handle(root, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
}

test('armed invalid owner contracts cannot execute through engine, MCP, or receipt paths', async (t) => {
  const direct = repoWithCommand(markerCommand, { armed: true });
  t.after(() => fs.rmSync(direct.root, { recursive: true, force: true }));
  const verified = verifyTask(direct.root, 'T', { base: direct.base });
  assert.equal(verified.decision, 'BLOCKED');
  assert.match(verified.blocked.join('\n'), /owner-signed/);
  assert.equal(fs.existsSync(direct.marker), false);
  assert.equal(gate(direct.root, 'T', { base: direct.base }).decision, 'BLOCKED');
  assert.equal(fs.existsSync(direct.marker), false);
  await assert.rejects(buildReceipt(direct.root, { task: 'T', base: direct.base }), /owner-signed/);
  assert.equal(fs.existsSync(direct.marker), false);

  const mcp = repoWithCommand(markerCommand, { armed: true });
  t.after(() => fs.rmSync(mcp.root, { recursive: true, force: true }));
  const next = await call(mcp.root, 'task_next');
  assert.equal(next.result.isError, true);
  assert.match(next.result.content[0].text, /owner-signed/);
  assert.equal(fs.existsSync(path.join(mcp.root, '.proofline', 'active')), false);
  for (const name of ['verify', 'gate']) {
    const reply = await call(mcp.root, name, { task: 'T', base: mcp.base });
    assert.match(reply.result.content[0].text, /BLOCKED/);
    assert.equal(fs.existsSync(mcp.marker), false, `${name} executed the armed invalid contract`);
  }
  const receipt = await call(mcp.root, 'receipt', { task: 'T', base: mcp.base });
  assert.equal(receipt.result.isError, true);
  assert.match(receipt.result.content[0].text, /owner-signed/);
  assert.equal(fs.existsSync(mcp.marker), false);
});

test('receipt recomputation enforces an armed owner signature before running commands', async (t) => {
  const fixture = repoWithCommand(markerCommand, { armed: true });
  const keys = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-trust-keys-'));
  t.after(() => {
    fs.rmSync(fixture.root, { recursive: true, force: true });
    fs.rmSync(keys, { recursive: true, force: true });
  });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(keys, 'local.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
  const statement = contractStatement({ head: fixture.head, base: fixture.base });
  const envelope = path.join(keys, 'receipt.json');
  fs.writeFileSync(envelope, JSON.stringify(signedEnvelope(statement, privateKey)));
  const got = await verifyReceipt(envelope, { root: fixture.root, keys, recompute: true, base: fixture.base });
  assert.notEqual(got.exitCode, 0);
  assert.equal(fs.existsSync(fixture.marker), false);
});

test('ordinary DSSE verification rejects self-declared L2 and requires the predicate key id to be verified', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-dsse-trust-'));
  const keys = path.join(root, 'keys');
  fs.mkdirSync(keys);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(keys, 'local.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
  const check = async (statement, name) => {
    const file = path.join(root, `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(signedEnvelope(statement, privateKey)));
    return verifyReceipt(file, { keys });
  };
  assert.equal((await check(contractStatement(), 'valid')).exitCode, 0);
  const wrongKid = await check(contractStatement({ kid: 'self-declared-other-key' }), 'wrong-kid');
  assert.equal(wrongKid.exitCode, 1);
  assert.match(wrongKid.message, /keyid|key id/i);
  const l2 = await check(contractStatement({ level: 'L2' }), 'self-declared-l2');
  assert.equal(l2.exitCode, 1);
  assert.match(l2.message, /L2/);
});

test('MCP receipt rejects caller-selected output paths', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-mcp-out-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const listed = handle(root, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const schema = listed.result.tools.find((tool) => tool.name === 'receipt').inputSchema;
  assert.equal(Object.hasOwn(schema.properties, 'out'), false);
  const reply = await call(root, 'receipt', { out: path.join(root, 'escape.json') });
  assert.equal(reply.result.isError, true);
  assert.match(reply.result.content[0].text, /out.*not.*MCP|MCP.*out/i);
  assert.equal(fs.existsSync(path.join(root, 'escape.json')), false);
});

test('buildReceipt refuses worktree drift caused by verification', async (t) => {
  const fixture = repoWithCommand('node -e "require(\'node:fs\').writeFileSync(\'drift.txt\', \'changed\')"');
  t.after(() => fs.rmSync(fixture.root, { recursive: true, force: true }));
  await assert.rejects(buildReceipt(fixture.root, { task: 'T', base: fixture.base }), /drift|changed during|repository changed/i);
});

test('buildReceipt refuses HEAD and tree drift caused by verification', async (t) => {
  const command = 'node -e "require(\'node:fs\').writeFileSync(\'drift.txt\', \'changed\')" && git add drift.txt && git commit -q -m drift';
  const fixture = repoWithCommand(command);
  t.after(() => fs.rmSync(fixture.root, { recursive: true, force: true }));
  await assert.rejects(buildReceipt(fixture.root, { task: 'T', base: fixture.base }), /drift|changed during|repository changed/i);
  assert.notEqual(git(fixture.root, ['rev-parse', 'HEAD']), fixture.head);
});

test('bwrap does not mount host root and rejects writable paths outside the repository', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-bwrap-root-'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-bwrap-bin-'));
  const capture = path.join(root, 'args.txt');
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(bin, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(bin, 'bwrap'), '#!/bin/sh\nprintf \'%s\\n\' "$@" > "$CAPTURE"\n', { mode: 0o755 });
  const oldPath = process.env.PATH;
  const oldCapture = process.env.CAPTURE;
  process.env.PATH = `${bin}${path.delimiter}${oldPath}`;
  process.env.CAPTURE = capture;
  try {
    assert.throws(() => runInSandbox('true', { cwd: root, runtime: 'bwrap', writable: ['../outside'] }), /writable.*repo|outside.*repo/i);
    const ran = runInSandbox('true', { cwd: root, runtime: 'bwrap' });
    assert.equal(ran.exit, 0, ran.stderr);
    const args = fs.readFileSync(capture, 'utf8').trim().split('\n');
    assert.equal(args.some((arg, i) => arg === '--ro-bind' && args[i + 1] === '/' && args[i + 2] === '/'), false);
  } finally {
    process.env.PATH = oldPath;
    if (oldCapture === undefined) delete process.env.CAPTURE;
    else process.env.CAPTURE = oldCapture;
  }
});
