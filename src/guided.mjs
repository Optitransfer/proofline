// Guided flow: setup, task, contract approve, watch. Each refusal names the next command.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as C from './contract.mjs';
import * as E from './engine.mjs';
import { connectClaudeCode } from './hook-stop.mjs';
import { init, installHooks, approvalsDir, activeTask } from './index.mjs';
import { git, sha256 } from './util.mjs';
import * as D from './decompose.mjs';
import { verifyContractSignature } from './signature.mjs';

const TASK_SCOPE = 'src/**,bin/**,test/**,docs/**,README.md,CHANGELOG.md,package.json,package-lock.json';
// A few seconds: one failing sample is visible, then the loop ends if the gate is still not PASS.
const WATCH_BOUND_MS = 6000;
const WATCH_INTERVAL_MS = 1000;

const refuse = (why, next) => new Error(`${why}\nNext step: ${next}`);

// setup needs two things from the shell. Each refusal says what it is for and the exact commands that provide it.
const noKeyHome = () => refuse(
  'AGENTKEY_HOME is not set, so no key directory was opened. It names the directory that holds your owner key; proofline never picks one for you',
  'export AGENTKEY_HOME="$HOME/.proofline-owner" (add it to your shell profile, contract sign reads it too), then run proofline setup again',
);
const noAgentkey = () => refuse(
  'agentkey is not on PATH. proofline setup creates the owner key with agentkey (@optitransfer/agentkey)',
  'npm install --save-dev @optitransfer/agentkey and run npx proofline setup, or npm install -g @optitransfer/agentkey, then run proofline setup again',
);

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** agentkey on PATH. AGENTKEY_HOME is required so the default key directory is never opened. */
function agentkeyBin(env) {
  for (const dir of String(env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const f = path.join(dir, 'agentkey');
    try {
      const st = fs.statSync(f);
      if (st.isFile() && (st.mode & 0o111)) return f;
    } catch { /* keep looking */ }
  }
  return null;
}

function hooksReady(root) {
  const hd = git(['rev-parse', '--git-path', 'hooks'], root);
  if (!hd.ok) return false;
  const dir = path.resolve(root, hd.out);
  for (const name of ['pre-commit', 'pre-push']) {
    try {
      const f = path.join(dir, name);
      const st = fs.statSync(f);
      if (!st.isFile() || (st.mode & 0o111) === 0) return false;
      if (!fs.readFileSync(f, 'utf8').includes('# installed by proofline')) return false;
    } catch { return false; }
  }
  return true;
}

function createOwnerKey(env) {
  const home = env.AGENTKEY_HOME;
  if (typeof home !== 'string' || !home.trim()) throw noKeyHome();
  const bin = agentkeyBin(env);
  if (!bin) throw noAgentkey();
  const r = spawnSync(bin, ['init', 'owner'], { encoding: 'utf8', env: { ...env, AGENTKEY_HOME: home } });
  if (r.error || r.status !== 0) throw refuse('agentkey init owner failed', 'proofline setup');
  const key = path.join(home, 'keys', 'owner.key');
  let st = null;
  try { st = fs.lstatSync(key); } catch { st = null; }
  if (!st || !st.isFile() || st.isSymbolicLink()) throw refuse('the owner key was not created', 'proofline setup');
}

function ownerPaths(root, env) {
  return { pub: path.join(env.AGENTKEY_HOME, 'keys', 'owner.pub'), pin: path.resolve(root, 'guard', 'owner.pub') };
}

/** The pinned bytes, or null when there is no pin. A pin that is not a regular file is refused. */
function readPin(pin) {
  let st;
  try { st = fs.lstatSync(pin); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw refuse(`${pin} cannot be read`, `ls -l ${pin}`);
  }
  if (!st.isFile()) throw refuse(`${pin} is not a regular file`, `ls -l ${pin}`);
  return fs.readFileSync(pin);
}

const pinMismatch = (pin, pub) => refuse(`${pin} does not hold the owner key at ${pub}, and a pinned owner key is never replaced`, 'AGENTKEY_HOME=<the directory that holds the pinned key> proofline setup');

/** Before anything is written: a pin that is there must hold the key AGENTKEY_HOME already has. */
function checkOwnerPin(root, env) {
  const { pub, pin } = ownerPaths(root, env);
  const have = readPin(pin);
  if (!have) return;
  let want = null;
  try { want = fs.readFileSync(pub); } catch { want = null; }
  if (!want || !have.equals(want)) throw pinMismatch(pin, pub);
}

/** guard/owner.pub is the only key verifyContractSignature reads. Written once from the key setup created. */
function pinOwnerKey(root, env) {
  const { pub, pin } = ownerPaths(root, env);
  let want;
  try { want = fs.readFileSync(pub); } catch { throw refuse(`the owner public key ${pub} was not created`, 'proofline setup'); }
  const have = readPin(pin);
  if (have) {
    if (!have.equals(want)) throw pinMismatch(pin, pub);
    return;
  }
  fs.mkdirSync(path.dirname(pin), { recursive: true });
  fs.writeFileSync(pin, want, { flag: 'wx', mode: 0o644 });
}

/**
 * init, hooks, the owner key, guard/owner.pub from that key, approvals at .proofline/approvals.
 * Prints three lines. Refuses, without those lines, when a hook is missing.
 * Refuses before init when guard/owner.pub holds a key other than the one in AGENTKEY_HOME.
 */
export function setup(root, { agent = 'none', env = process.env } = {}) {
  if (agent !== 'none' && agent !== 'claude-code') throw refuse(`unknown agent ${agent}`, 'proofline setup --agent none');
  if (!git(['rev-parse', '--show-toplevel'], root).ok) throw refuse('not a git repository', 'git init');
  const approvals = path.resolve(root, '.proofline', 'approvals');
  if (typeof env.AGENTKEY_HOME !== 'string' || !env.AGENTKEY_HOME.trim()) throw noKeyHome();
  if (!agentkeyBin(env)) throw noAgentkey();
  checkOwnerPin(root, env);
  try {
    init(root, { hooks: true, approvals });
    installHooks(root);
  } catch {
    throw refuse('a hook is missing', 'proofline setup');
  }
  if (!hooksReady(root)) throw refuse('a hook is missing', 'proofline setup');
  createOwnerKey(env);
  pinOwnerKey(root, env);
  fs.mkdirSync(approvals, { recursive: true });
  if (agent === 'claude-code') {
    const connected = connectClaudeCode();
    if (!connected.ok) throw refuse(connected.reason, 'proofline setup --agent claude-code');
    connectAgentFiles(root);
  }
  // With an agent connected, the next step is planning; without one, a single task in plain words.
  return `${approvals}\nhooks installed\n${agent === 'claude-code' ? 'proofline plan --by agent "<what to build>"' : 'proofline task'}\n`;
}

const PACKAGE_AGENTS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'AGENTS.md');

/** The project's .mcp.json registers the Proofline MCP server, and AGENTS.md holds the agent's loop. Existing files are left as they are. */
function connectAgentFiles(root) {
  const mcp = path.join(root, '.mcp.json');
  if (!fs.existsSync(mcp)) fs.writeFileSync(mcp, JSON.stringify({ mcpServers: { proofline: { command: 'npx', args: ['proofline', 'mcp'] } } }, null, 2) + '\n');
  const agents = path.join(root, 'AGENTS.md');
  if (!fs.existsSync(agents) && fs.existsSync(PACKAGE_AGENTS)) fs.copyFileSync(PACKAGE_AGENTS, agents);
}

function freshId(text) {
  const have = new Set((JSON.parse(text).tasks || []).map((t) => t.id));
  let id = 'TASK';
  let n = 2;
  while (have.has(id)) id = `TASK-${n++}`;
  return id;
}

/** npm's placeholder test script from `npm init`: it always exits 1. */
const NPM_PLACEHOLDER_TEST = /no test specified/;

/**
 * Fit a scaffolded task to this repository. Suite: `npm test` when package.json has a real test script, else
 * `node --test`. Pushed: the remote's default branch (origin/HEAD, else main, else master); with no remote at
 * all there is nowhere to push, so the task is done when it verifies.
 */
function fitToRepo(root, spec) {
  let script = null;
  try { script = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts?.test ?? null; } catch { script = null; }
  const realTests = typeof script === 'string' && script.trim() && !NPM_PLACEHOLDER_TEST.test(script);
  for (const a of spec.criteria) {
    if (a.verifier?.type === 'command' && a.verifier.cmd === 'npm test' && !realTests) a.verifier.cmd = 'node --test';
  }
  const remotes = git(['remote'], root).out.split('\n').map((r) => r.trim()).filter(Boolean);
  if (!remotes.length) {
    spec.criteria = spec.criteria.filter((a) => a.verifier?.type !== 'pushed');
    return spec;
  }
  const remote = remotes.includes('origin') ? 'origin' : remotes[0];
  const head = git(['symbolic-ref', '--quiet', '--short', `refs/remotes/${remote}/HEAD`], root);
  const has = (b) => git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${b}`], root).ok;
  const branch = head.ok && head.out.startsWith(`${remote}/`) ? head.out.slice(remote.length + 1) : has('main') ? 'main' : has('master') ? 'master' : null;
  for (const a of spec.criteria) {
    if (a.verifier?.type !== 'pushed') continue;
    if (remote !== 'origin') a.verifier.remote = remote;
    if (branch && branch !== 'main') a.verifier.branch = branch;
    if (branch) a.statement = `Committed and pushed to ${branch}`;
  }
  return spec;
}

/** Scaffold a task from plain words and write the proposal bytes. The contract file stays as it is. */
export function task(root, words) {
  const title = String(words || '').trim();
  if (!title) throw refuse('name the task in plain words', 'proofline task "<plain words>"');
  const file = C.contractPath(root);
  if (!fs.existsSync(file)) throw refuse('no contract yet', 'proofline setup');
  const before = fs.readFileSync(file, 'utf8');
  let proposal;
  try {
    const spec = fitToRepo(root, C.scaffoldTask({ title, scope: TASK_SCOPE, kind: 'feature', id: freshId(before) }));
    proposal = C.appendTaskText(before, [spec]);
  } catch (e) {
    throw refuse(e.message, 'proofline task "<plain words>"');
  }
  const problems = C.validate(JSON.parse(proposal));
  if (problems.length) throw refuse(`proposal is not valid: ${problems.join('; ')}`, 'proofline task "<plain words>"');
  return `${writeProposal(root, proposal)}\nproofline contract approve ${sha256(proposal)}\n`;
}

/** Store whole-contract proposal bytes under .proofline/proposals/<sha256> and return the hash. Never touches proofline.json. */
function writeProposal(root, proposal) {
  const hex = sha256(proposal);
  const dir = path.join(root, '.proofline', 'proposals');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, hex), proposal);
  return hex;
}

const OWNER_STEPS = (hex) => [
  'The owner reviews the proposal diff and approves it (an agent never runs these):',
  `  proofline contract approve ${hex}`,
  '  proofline contract sign',
  'Then hand the work to the agent:',
  '  proofline handoff',
];

/**
 * Plan, human in the loop: a scope file (written by a person, or by the agent from a planning brief) becomes a
 * whole-contract proposal. proofline.json and the signature are never written; the owner approves and signs.
 */
export function planHuman(root, scopeFile) {
  if (!scopeFile) throw refuse('name the scope file', 'proofline plan --by human <scope.json>');
  const file = C.contractPath(root);
  if (!fs.existsSync(file)) throw refuse('no contract yet', 'proofline setup');
  const before = fs.readFileSync(file, 'utf8');
  let tasks, rules;
  try { ({ tasks, owner_rules: rules = [] } = D.decomposeFile(root, path.resolve(root, scopeFile), { against: [file] }).proposal); }
  catch (e) { throw refuse(e.message, `fix ${scopeFile}, then proofline plan --by human ${scopeFile}`); }
  let proposal = C.appendTaskText(before, tasks);
  const have = new Set(JSON.parse(before).owner_rules || []);
  const fresh = rules.filter((r) => !have.has(r));
  if (fresh.length && C.arrayEnd(proposal, 'owner_rules') != null) proposal = C.insertValues(proposal, 'owner_rules', fresh);
  const problems = C.validate(JSON.parse(proposal));
  if (problems.length) throw refuse(`proposal is not valid: ${problems.join('; ')}`, `fix ${scopeFile}`);
  const hex = writeProposal(root, proposal);
  return { hash: hex, tasks: tasks.map((t) => t.id), text: [hex, `tasks: ${tasks.map((t) => t.id).join(', ')}`, ...OWNER_STEPS(hex)].join('\n') + '\n' };
}

/**
 * Plan by inference: a brief that tells the agent how to turn the owner's plain words into a scope file and a
 * proposal, and to stop there. The agent proposes; only the owner approves and signs.
 */
export function planBrief(root, words) {
  const ask = String(words || '').trim();
  if (!ask) throw refuse('say what to build in plain words', 'proofline plan --by agent "<plain words>"');
  const file = C.contractPath(root);
  if (!fs.existsSync(file)) throw refuse('no contract yet', 'proofline setup');
  const have = (JSON.parse(fs.readFileSync(file, 'utf8')).tasks || []).map((t) => t.id);
  const remote = git(['remote'], root).out.trim() !== '';
  const brief = [
    '# Planning brief (Proofline)',
    '',
    '## The owner asks for',
    ask,
    '',
    '## Your job: plan, propose, stop',
    '1. Break the request into tasks a reviewer can check one by one (a work breakdown). Each task gets acceptance criteria Proofline can run itself: a test that fails before the change and passes after (`test_red_green`), the suite command, `scope`' + (remote ? ', `pushed`' : '') + ', and a grep or command where behaviour is not a test.',
    `2. Write them as a scope file, \`docs/scopes/<name>.scope.json\`, schema \`${D.SCOPE_SCHEMA}\` (format: docs/DECOMPOSITION.md in the proofline package). Task ids must not clash with: ${have.length ? have.join(', ') : 'none yet'}.`,
    '3. Propose it: `proofline plan --by human docs/scopes/<name>.scope.json` (MCP: `contract_propose`). It prints the proposal hash and never changes proofline.json.',
    '4. STOP. Give the owner the hash and these commands, then wait. Never run them yourself:',
    '   `proofline contract approve <hash>` (the owner reviews the diff), `proofline contract sign` (the owner key).',
    '5. Start work only after `proofline handoff` reports the contract owner-signed. Then follow AGENTS.md: `proofline next`.',
    '',
    '## Scope file skeleton',
    '```json',
    JSON.stringify({ schema: D.SCOPE_SCHEMA, prefix: 'T', proposal: { about: ask.slice(0, 80), proposed_by: 'agent' }, defaults: { phase: 'implement', scope: ['src/**', 'test/**', 'README.md', 'package.json', 'package-lock.json'] }, append: { criteria: remote ? ['scope', 'pushed'] : ['scope'] }, tasks: [{ n: 1, title: '<first task>', description: '<what changes and why>', acceptance: [{ statement: '<behaviour> fails on the base and passes now', verifier: { type: 'test_red_green', test_file: 'test/<name>.test.mjs', cmd: 'node --test {test}' } }, { statement: 'suite green', cmd: 'node --test', expect_exit: 0 }] }] }, null, 2),
    '```',
  ].join('\n') + '\n';
  const out = path.join(root, '.proofline', 'plan-brief.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, brief);
  return { brief, file: out };
}

/**
 * Hand the signed contract to the agent. BLOCKED unless the contract signature verifies against guard/owner.pub,
 * which is the owner's review and signature, whoever planned it. Then: the kickoff the agent follows.
 */
export function handoff(root) {
  const file = C.contractPath(root);
  if (!fs.existsSync(file)) return { ok: false, text: 'BLOCKED: no contract yet\nNext step: proofline setup\n' };
  const sig = verifyContractSignature(root);
  if (!sig.armed) return { ok: false, text: `BLOCKED: no owner key is pinned (${sig.detail})\nNext step: proofline setup\n` };
  if (!sig.ok) return { ok: false, text: `BLOCKED: the contract is not owner-signed: ${sig.detail}\nThe owner reviews and approves the proposal (proofline contract approve <hash>), then signs it (proofline contract sign). An agent cannot do either.\n` };
  const c = C.load(root);
  const st = E.taskStatus(root, c);
  const open = c.tasks.filter((t) => st[t.id]?.status !== 'verified').map((t) => t.id);
  if (!open.length) return { ok: true, done: true, text: [
    'DONE: the contract is owner-signed and every task is verified (PASS on the pushed HEAD, claims matching the evidence).',
    `Tasks: ${c.tasks.map((t) => t.id).join(', ')}`,
    'Gate reports for the owner: .proofline/reports/<TASK>-latest.md (and .json); proofline status shows the evidence chain.',
  ].join('\n') + '\n' };
  return { ok: true, text: [
    'HANDOFF: the contract is owner-signed (verified against guard/owner.pub). The agent may start.',
    `Open tasks: ${open.join(', ')}`,
    'Agent: follow AGENTS.md, one task at a time:',
    '  1. proofline next (MCP task_next): read the whole brief',
    '  2. write the failing test first, then the fix on the default path',
    '  3. proofline verify <TASK> until DECISION: PASS',
    '  4. commit (one task per commit) and push with hooks on',
    '  5. proofline gate <TASK> --claims "<report line>", then back to 1',
    'Done means PASS on the pushed HEAD with claims that match the evidence. Report back to the owner with the gate reports.',
  ].join('\n') + '\n' };
}

function unified(current, next) {
  const a = path.join(os.tmpdir(), `pl-now-${process.pid}`);
  const b = path.join(os.tmpdir(), `pl-new-${process.pid}`);
  fs.writeFileSync(a, current);
  fs.writeFileSync(b, next);
  const r = spawnSync('diff', ['-u', a, b], { encoding: 'utf8' });
  fs.rmSync(a, { force: true });
  fs.rmSync(b, { force: true });
  return r.stdout || '';
}

function readAnswer() {
  process.stderr.write('Apply? [y/N] ');
  if (process.stdin.isTTY) {
    const buf = Buffer.alloc(256);
    let n = 0;
    try { n = fs.readSync(0, buf, 0, buf.length, null); } catch { n = 0; }
    return buf.toString('utf8', 0, n).split(/\r?\n/, 1)[0].trim();
  }
  let raw = '';
  try { raw = fs.readFileSync(0, 'utf8'); } catch { raw = ''; }
  return (raw.split(/\r?\n/, 1)[0] ?? '').trim();
}

function proposalBytes(root, hash) {
  const dir = path.join(root, '.proofline', 'proposals');
  if (!hash) {
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => /^[0-9a-f]{64}$/.test(n)); } catch { names = []; }
    if (names.length !== 1) throw refuse('name the proposal hash', 'proofline task "<plain words>"');
    hash = names[0];
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) throw refuse('name the proposal hash', 'proofline contract approve');
  const file = path.join(dir, hash);
  let bytes;
  try { bytes = fs.readFileSync(file); } catch { throw refuse(`no proposal ${hash}`, 'proofline task "<plain words>"'); }
  if (sha256(bytes) !== hash) throw refuse(`proposal bytes do not match ${hash}`, 'proofline task "<plain words>"');
  return { hash, bytes };
}

/** Show the diff, then apply only on y. The marker is a regular file named by the proposal sha256. */
export function approve(root, hash) {
  if (!fs.existsSync(C.contractPath(root))) throw refuse('no contract yet', 'proofline setup');
  const { hash: hex, bytes } = proposalBytes(root, hash);
  const current = fs.readFileSync(C.contractPath(root));
  const diff = unified(current, bytes);
  const answer = readAnswer();
  if (answer !== 'y' && answer !== 'Y') return `${diff}${diff.endsWith('\n') || diff === '' ? '' : '\n'}nothing applied\n`;
  const dir = approvalsDir(root);
  if (!dir) throw refuse('no approvals directory configured', 'proofline setup');
  fs.mkdirSync(dir, { recursive: true });
  const marker = path.join(dir, hex);
  let st = null;
  try { st = fs.lstatSync(marker); } catch { st = null; }
  if (st && (!st.isFile() || st.isSymbolicLink())) throw refuse(`marker ${marker} is not a regular file`, `proofline contract approve ${hex}`);
  if (!st) fs.writeFileSync(marker, '', { flag: 'wx', mode: 0o644 });
  fs.writeFileSync(C.contractPath(root), bytes);
  return `${diff}${diff.endsWith('\n') || diff === '' ? '' : '\n'}applied ${hex}\n`;
}

/** Print the task's criteria until the gate is PASS, or return non-zero when the bound ends. */
export function watch(root, taskArg) {
  const id = taskArg || activeTask(root);
  if (!id) throw refuse('no active task', 'proofline next');
  const start = Date.now();
  for (;;) {
    let g;
    try { g = E.gate(root, id); }
    catch (e) { throw refuse(e.message, 'proofline next'); }
    const lines = (g.results || []).map((r) => `  ${String(r.status).toUpperCase()} ${r.id} ${r.statement || ''}`.trimEnd());
    process.stdout.write(`${g.task} ${g.decision}\n${lines.join('\n')}\n`);
    if (g.decision === 'PASS') return 0;
    if (Date.now() - start >= WATCH_BOUND_MS) return 1;
    pause(Math.min(WATCH_INTERVAL_MS, WATCH_BOUND_MS - (Date.now() - start)));
  }
}
