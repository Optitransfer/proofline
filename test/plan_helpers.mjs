// A user's repository after `proofline setup`, driven through the real CLI with the real agentkey.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BIN } from './helpers.mjs';

const BIN_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'node_modules', '.bin');

export const SCOPE = {
  schema: 'proofline-scope/1',
  prefix: 'GR',
  proposal: { about: 'Greeter', proposed_by: 'agent' },
  defaults: { phase: 'implement', scope: ['src/**', 'test/**'] },
  append: { criteria: ['scope'] },
  tasks: [
    { n: 1, title: 'greet(name)', description: 'greet returns Hello, <name>!', acceptance: [{ statement: 'greet fails on the base and passes now', verifier: { type: 'test_red_green', test_file: 'test/greet.test.mjs', cmd: 'node --test {test}' } }] },
    { n: 2, title: 'shout(name)', depends_on: [1], description: 'shout upper-cases the greeting', acceptance: [{ statement: 'shout fails on the base and passes now', verifier: { type: 'test_red_green', test_file: 'test/shout.test.mjs', cmd: 'node --test {test}' } }] },
  ],
};

export function setupUser({ agent } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-plan-'));
  const root = path.join(base, 'app');
  fs.mkdirSync(root);
  const home = path.join(base, 'home');
  fs.mkdirSync(home);
  const env = {
    ...process.env, HOME: home, AGENTKEY_HOME: path.join(base, 'keys'), PATH: `${BIN_DIR}${path.delimiter}${process.env.PATH}`,
    GIT_AUTHOR_NAME: 'u', GIT_AUTHOR_EMAIL: 'u@example.com', GIT_COMMITTER_NAME: 'u', GIT_COMMITTER_EMAIL: 'u@example.com',
  };
  for (const k of ['PROOFLINE_AGENT_ROLE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
  const sh = (cmd, args, input, extra = {}) => spawnSync(cmd, args, { cwd: root, env: { ...env, ...extra }, encoding: 'utf8', input });
  const pl = (args, input, extra) => sh(process.execPath, [BIN, ...args], input, extra);
  const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  sh('git', ['init', '-q', '-b', 'main']);
  write('package.json', JSON.stringify({ name: 'app', version: '1.0.0', type: 'module', scripts: { test: 'node --test' } }, null, 2) + '\n');
  const u = { base, root, env, sh, pl, write, read };
  u.setupOut = pl(['setup', ...(agent ? ['--agent', agent] : [])]);
  if (u.setupOut.status !== 0) throw new Error(`setup failed: ${u.setupOut.stderr}${u.setupOut.stdout}`);
  return u;
}

export const cleanup = (u) => fs.rmSync(u.base, { recursive: true, force: true });

/** Talk to `proofline mcp` over stdio: one JSON-RPC request per line, one response per line. */
export function mcp(u, calls) {
  const lines = [{ jsonrpc: '2.0', id: 0, method: 'initialize', params: {} }, ...calls.map((c, i) => ({ jsonrpc: '2.0', id: i + 1, ...c }))]
    .map((m) => JSON.stringify(m)).join('\n') + '\n';
  const r = u.pl(['mcp'], lines);
  return r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)).slice(1);
}
