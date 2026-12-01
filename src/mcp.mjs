// Minimal MCP server (JSON-RPC 2.0 over newline-delimited stdio). Zero dependencies.
import readline from 'node:readline';
import * as P from './index.mjs';
import { verifyReceipt } from './verify-receipt.mjs';
import { buildReceipt } from './receipt.mjs';
import { verifyContractSignature } from './signature.mjs';
import * as G from './guided.mjs';

const BASE = { type: 'string', description: 'The revision the task started from. Needed in a fresh clone unless task_next pinned it or HEAD carries a Proofline-Base: trailer.' };
const FRESH = { type: 'boolean', description: 'Run every check again, ignoring results reused under defaults.reuse_results.' };
const OWNER = { type: 'string', description: "Only this owner's tasks and unowned ones; never another owner's." };
const TOOLS = [
  { name: 'plan_brief', description: "Planning brief for the owner's plain-language request: how to break it into tasks with checkable criteria, the scope-file schema, and the rule to propose and then STOP until the owner approves and signs. Writes nothing but .proofline/plan-brief.md.", inputSchema: { type: 'object', properties: { request: { type: 'string', description: "The owner's words." } }, required: ['request'] } },
  { name: 'contract_propose', description: 'Turn a scope file into a whole-contract proposal and return its hash. Never writes proofline.json or a signature: the owner reviews it (contract approve) and signs it (contract sign). Then stop and wait for the handoff.', inputSchema: { type: 'object', properties: { scope_file: { type: 'string', description: 'Path of the scope file, relative to the repository root.' } }, required: ['scope_file'] } },
  { name: 'contract_create', description: 'Add a task contract (id, title, phase, depends_on, scope, criteria with deterministic verifiers). Returns validity problems; a task without verifiers cannot pass.', inputSchema: { type: 'object', properties: { task: { type: 'object' } }, required: ['task'] } },
  { name: 'task_next', description: 'Return the single next task (phase- and dependency-gated) with its full brief. Call this before starting any work.', inputSchema: { type: 'object', properties: { owner: OWNER } } },
  { name: 'evidence_record', description: 'Record agent-side evidence (notes, commands you ran). Stored hash-chained, but never used to pass a gate: verify re-runs everything itself.', inputSchema: { type: 'object', properties: { type: { type: 'string' }, data: { type: 'object' } }, required: ['type'] } },
  { name: 'verify', description: 'Independently run every acceptance check for a task, plus forbidden-action, scope, wiring and claim checks. Returns decision and a corrective prompt.', inputSchema: { type: 'object', properties: { task: { type: 'string' }, claims: { type: 'string', description: 'Your status line(s): TASK-ID | status | commit | tests | measured vs target | missing' }, base: BASE, fresh: FRESH }, required: ['task'] } },
  { name: 'gate', description: 'Release decision PASS/FAIL/BLOCKED with Markdown+JSON evidence report.', inputSchema: { type: 'object', properties: { task: { type: 'string' }, claims: { type: 'string' }, base: BASE, fresh: FRESH }, required: ['task'] } },
  { name: 'report', description: 'Latest gate report for a task (Markdown).', inputSchema: { type: 'object', properties: { task: { type: 'string' } }, required: ['task'] } },
  { name: 'status', description: 'Task and phase status, evidence-chain integrity.', inputSchema: { type: 'object', properties: { owner: OWNER } } },
  { name: 'receipt', description: 'Build a signed contract receipt for task when task is supplied; without task, retain zero-config inference. Returns the same JSON the CLI prints with --json. Output always uses the default receipt path.', inputSchema: { type: 'object', properties: { task: { type: 'string' }, base: { type: 'string', description: 'The revision the task started from.' }, role: { type: 'string' }, vault: { type: 'boolean', description: 'Attach a hivevault digest and write the note when the daemon answers.' } } } },
  { name: 'verify_receipt', description: 'Check a DSSE receipt envelope offline. Returns the same JSON verify-receipt prints with --json.', inputSchema: { type: 'object', properties: { path: { type: 'string' }, recompute: { type: 'boolean' }, base: BASE }, required: ['path'] } },
];



export function handle(root, msg) {
  const { id, method, params = {} } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') return ok({ protocolVersion: params.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'proofline', version: '0.1.0' } });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    const a = params.arguments || {};
    try {
      let r;
      switch (params.name) {
        case 'contract_create': r = P.contractCreate(root, a.task); break;
        case 'plan_brief': return ok({ content: [{ type: 'text', text: G.planBrief(root, a.request).brief }], isError: false });
        case 'contract_propose': { const p = G.planHuman(root, a.scope_file); return ok({ content: [{ type: 'text', text: p.text }], isError: false }); }
        case 'task_next': {
          const signature = verifyContractSignature(root);
          if (signature.armed && !signature.ok) throw new Error(`contract not owner-signed\n${signature.detail}`);
          r = P.taskNext(root, { owner: a.owner });
          break;
        }
        case 'evidence_record': r = P.evidenceRecord(root, a.type, a.data || {}); break;
        case 'verify': { const g = P.E.verifyTask(root, a.task, { claims: a.claims, base: a.base, fresh: a.fresh === true }); r = { ...g, corrective_prompt: P.E.steer(g, P.C.load(root)) }; break; }
        case 'gate': r = P.E.gate(root, a.task, { claims: a.claims, base: a.base, fresh: a.fresh === true }); break;
        case 'report': r = P.report(root, a.task); break;
        case 'status': r = P.status(root, { owner: a.owner }); break;
        case 'receipt':
          if (Object.hasOwn(a, 'out')) throw new Error('receipt out is not available over MCP; the default receipt path is used');
          return buildReceipt(root, a).then((got) => ok({ content: [{ type: 'text', text: JSON.stringify(got, null, 2) }], isError: false })).catch((e) => ok({ content: [{ type: 'text', text: `error: ${e.message}` }], isError: true }));
        case 'verify_receipt':
          return verifyReceipt(a.path, { root, recompute: a.recompute === true, base: a.base }).then((got) => ok({ content: [{ type: 'text', text: JSON.stringify(got, null, 2) }], isError: false })).catch((e) => ok({ content: [{ type: 'text', text: `error: ${e.message}` }], isError: true }));
        default: return { jsonrpc: '2.0', id, error: { code: -32601, message: `unknown tool ${params.name}` } };
      }
      const text = r.brief ? r.brief + '\n\n' + JSON.stringify({ task: r.task, phase: r.phase }) : r.corrective_prompt ? `DECISION: ${r.decision}\n\n${r.corrective_prompt}\n\n${JSON.stringify({ decision: r.decision, failing: r.failing, blocked: r.blocked, measured: r.measured })}` : r.markdown || JSON.stringify(r, null, 2);
      return ok({ content: [{ type: 'text', text }], isError: false });
    } catch (e) { return ok({ content: [{ type: 'text', text: `error: ${e.message}` }], isError: true }); }
  }
  if (id === undefined) return null; // notification
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } };
}

export function serve(root) {
  const rl = readline.createInterface({ input: process.stdin });
  let chain = Promise.resolve();
  rl.on('line', (line) => {
    chain = chain.then(async () => {
      if (!line.trim()) return;
      let msg;
      try { msg = JSON.parse(line); }
      catch { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }) + '\n'); return; }
      const r = await Promise.resolve(handle(root, msg));
      if (r) process.stdout.write(JSON.stringify(r) + '\n');
    });
  });
  return new Promise((res) => rl.on('close', () => chain.then(res)));
}
