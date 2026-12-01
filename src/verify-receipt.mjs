// Verify a receipt envelope. Offline unless --sigstore is asked for, and that import is lazy.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { receiptZeroConfig, changedTests } from './infer.mjs';
import { verifyTask } from './engine.mjs';
import { git } from './util.mjs';
import { verifyContractSignature } from './signature.mjs';

const STATEMENT = 'https://in-toto.io/Statement/v1';
const PAYLOAD_TYPE = 'application/vnd.in-toto+json';
const PREDICATE_TYPE = 'https://proofline.dev/receipt/v1';

export function pae(payloadType, payload) {
  const t = Buffer.from(payloadType);
  const b = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  return Buffer.concat([Buffer.from(`DSSEv1 ${t.length} `), t, Buffer.from(` ${b.length} `), b]);
}

function fromB64(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/_=-]+$/.test(s)) return null;
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function loadKeys(dir) {
  const out = new Map();
  if (!dir || !fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.pem')) continue;
    const pem = fs.readFileSync(path.join(dir, name), 'utf8');
    out.set(name.slice(0, -4), crypto.createPublicKey(pem));
  }
  return out;
}

const object = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const stringOrNull = (x) => x === null || typeof x === 'string';
const sha40 = (x) => typeof x === 'string' && /^[0-9a-f]{40}$/.test(x);
const sha64OrNull = (x) => x === null || (typeof x === 'string' && /^[0-9a-f]{64}$/.test(x));

/** Keep the dependency-free runtime validator aligned with schema/receipt-v1.json. */
export function receiptPredicateProblem(p) {
  if (!object(p)) return 'predicate';
  if (!['L0', 'L1', 'L2'].includes(p.level)) return 'predicate.level';
  // Receipts inferred without a task contract remain readable as the legacy v1 shape.
  if (p.task === undefined) {
    if (p.agent != null && !object(p.agent)) return 'predicate.agent';
    return null;
  }
  if (typeof p.producer !== 'string' || !p.producer) return 'predicate.producer';
  if (!['PASS', 'FAIL', 'BLOCKED'].includes(p.decision)) return 'predicate.decision';
  if (!Number.isInteger(p.exitCode) || ![0, 1, 2, 3].includes(p.exitCode)) return 'predicate.exitCode';
  for (const name of ['base', 'head']) {
    const rev = p[name];
    if (!object(rev) || !stringOrNull(rev.gitCommit) || !stringOrNull(rev.gitTree) || !stringOrNull(rev.ref)) return `predicate.${name}`;
    if (rev.gitCommit !== null && !sha40(rev.gitCommit)) return `predicate.${name}.gitCommit`;
    if (rev.gitTree !== null && !sha40(rev.gitTree)) return `predicate.${name}.gitTree`;
  }
  if (!object(p.task) || typeof p.task.id !== 'string' || typeof p.task.title !== 'string' || typeof p.task.phase !== 'string' || !/^[0-9a-f]{64}$/.test(p.task.contract_hash || '')) return 'predicate.task';
  if (!object(p.tests) || !Array.isArray(p.tests.changed) || !p.tests.changed.every((x) => typeof x === 'string')) return 'predicate.tests';
  for (const [name, boolName] of [['red_on_base', 'failed'], ['green_on_head', 'passed']]) {
    const a = p.tests[name];
    if (!object(a) || typeof a.ran !== 'boolean' || !(typeof a[boolName] === 'boolean' || a[boolName] === null) || !sha64OrNull(a.output_sha256)) return `predicate.tests.${name}`;
  }
  const suite = p.suite;
  if (!object(suite) || typeof suite.ran !== 'boolean' || !stringOrNull(suite.command) || !(Number.isInteger(suite.exit) || suite.exit === null) || !(Number.isInteger(suite.count) || suite.count === null) || !(typeof suite.duration_ms === 'number' || suite.duration_ms === null) || !sha64OrNull(suite.output_sha256)) return 'predicate.suite';
  if (!Array.isArray(p.metrics) || !p.metrics.every((m) => object(m) && typeof m.name === 'string' && typeof m.ran === 'boolean' && (typeof m.value === 'number' || m.value === null) && stringOrNull(m.op) && (typeof m.target === 'number' || m.target === null) && stringOrNull(m.status))) return 'predicate.metrics';
  if (!object(p.scope) || typeof p.scope.ran !== 'boolean' || !Array.isArray(p.scope.allowed) || !p.scope.allowed.every((x) => typeof x === 'string') || !Array.isArray(p.scope.changed) || !p.scope.changed.every((x) => typeof x === 'string') || !(typeof p.scope.pass === 'boolean' || p.scope.pass === null)) return 'predicate.scope';
  if (!object(p.forbidden) || typeof p.forbidden.ran !== 'boolean' || !Array.isArray(p.forbidden.findings) || !(typeof p.forbidden.pass === 'boolean' || p.forbidden.pass === null)) return 'predicate.forbidden';
  if (!object(p.claims) || typeof p.claims.ran !== 'boolean' || !Array.isArray(p.claims.reported) || !p.claims.reported.every((x) => typeof x === 'string') || !(typeof p.claims.reconciled === 'boolean' || p.claims.reconciled === null)) return 'predicate.claims';
  if (!object(p.agent) || !stringOrNull(p.agent.role) || !stringOrNull(p.agent.kid) || !stringOrNull(p.agent.run_id) || !stringOrNull(p.agent.model) || !stringOrNull(p.agent.trace)) return 'predicate.agent';
  if (!object(p.repository) || !stringOrNull(p.repository.url) || !['public', 'private'].includes(p.repository.visibility)) return 'predicate.repository';
  if (!object(p.timestamps) || typeof p.timestamps.started !== 'string' || Number.isNaN(Date.parse(p.timestamps.started)) || typeof p.timestamps.finished !== 'string' || Number.isNaN(Date.parse(p.timestamps.finished))) return 'predicate.timestamps';
  if (typeof p.heuristic !== 'boolean' || typeof p.heuristic_ran !== 'boolean' || !Array.isArray(p.coverage_limits) || !p.coverage_limits.every((x) => typeof x === 'string')) return 'predicate.heuristics';
  if (!object(p.isolation) || typeof p.isolation.ran !== 'boolean' || !(typeof p.isolation.isolated === 'boolean' || p.isolation.isolated === null) || !stringOrNull(p.isolation.env_digest)) return 'predicate.isolation';
  if (p.memory_commitment !== undefined && !/^[0-9a-f]{64}$/.test(p.memory_commitment)) return 'predicate.memory_commitment';
  if (p.reason !== undefined && !stringOrNull(p.reason)) return 'predicate.reason';
  return null;
}

function schemaProblem(statement) {
  if (!statement || statement._type !== STATEMENT) return 'statement _type';
  if (statement.predicateType !== PREDICATE_TYPE) return 'predicateType';
  const p = statement.predicate;
  const problem = receiptPredicateProblem(p);
  if (problem) return problem;
  if (p.task !== undefined) {
    if (!Array.isArray(statement.subject) || statement.subject.length !== 1) return 'statement.subject';
    const subject = statement.subject[0];
    const digest = subject?.digest;
    if (!subject || typeof subject.name !== 'string' || !object(digest)) return 'statement.subject';
    if (digest.gitCommit !== p.head.gitCommit || digest.gitTree !== p.head.gitTree) return 'statement.subject.binding';
    const expected = p.repository.visibility === 'public' && p.repository.url
      ? `git+${p.repository.url}@${p.head.gitCommit}`
      : p.head.gitCommit;
    if (subject.name !== expected) return 'statement.subject.name';
  }
  return null;
}

function result(exitCode, message, extra = {}) {
  return { exitCode, message, differences: extra.differences || [], level: extra.level || null, ...extra };
}

function verifySignatures(envelope, keys) {
  if (!envelope || typeof envelope.payloadType !== 'string' || typeof envelope.payload !== 'string' || !Array.isArray(envelope.signatures) || !envelope.signatures.length) {
    return { problem: 'schema', detail: 'a DSSE envelope needs payloadType, payload and one signature' };
  }
  const body = fromB64(envelope.payload);
  if (!body) return { problem: 'schema', detail: 'payload is not base64' };
  const data = pae(envelope.payloadType, body);
  let verified = 0;
  let unknown = 0;
  let failed = 0;
  const verifiedKeyids = [];
  for (const s of envelope.signatures) {
    const id = typeof s?.keyid === 'string' ? s.keyid : '';
    const sig = fromB64(s?.sig || '');
    const key = keys.get(id);
    if (!key || !sig) { unknown++; continue; }
    const ok = crypto.verify(null, data, key, sig);
    if (ok) { verified++; verifiedKeyids.push(id); }
    else failed++;
  }
  return { body, verified, unknown, failed, verifiedKeyids };
}

/**
 * @param {string} envelopePath
 * @param {{ root?: string, keys?: string, sigstore?: boolean, recompute?: boolean, base?: string, suite?: boolean }} [opts]
 */
export async function verifyReceipt(envelopePath, opts = {}) {
  if (!envelopePath) return result(3, 'usage: verify-receipt <envelope>');
  let raw;
  try { raw = JSON.parse(fs.readFileSync(envelopePath, 'utf8')); }
  catch { return result(1, 'envelope is not JSON'); }
  if (opts.sigstore) return verifySigstore(raw);
  if (opts.recompute && opts.root) {
    const signature = verifyContractSignature(opts.root);
    if (signature.armed && !signature.ok) return result(2, `contract not owner-signed: ${signature.detail}`);
  }
  if (Array.isArray(raw?.signatures) && raw.signatures.length === 0) return result(2, 'unsigned L0 receipt; authenticity is not established', { level: 'L0' });
  const keys = loadKeys(opts.keys || (process.env.AGENTKEY_HOME ? path.join(process.env.AGENTKEY_HOME, 'keys') : ''));
  const sig = verifySignatures(raw, keys);
  if (sig.problem) return result(1, sig.detail);
  if (sig.failed) return result(1, 'signature failed');
  if (!sig.verified) return result(2, 'unknown key');
  let statement;
  try { statement = JSON.parse(sig.body.toString('utf8')); }
  catch { return result(1, 'payload is not a statement'); }
  if (raw.payloadType !== PAYLOAD_TYPE) return result(1, 'payloadType is not an in-toto statement');
  const schema = schemaProblem(statement);
  if (schema) return result(1, `schema: ${schema}`);
  const level = statement.predicate.level;
  const predicate = statement.predicate;
  if (level === 'L2') return result(1, 'L2 requires a CI attestation; ordinary agentkey DSSE verification cannot establish it', { level });
  if (predicate.task !== undefined && !sig.verifiedKeyids.includes(predicate.agent.kid)) {
    return result(1, 'predicate.agent.kid does not match a verified envelope keyid', { level });
  }
  const root = opts.root || process.cwd();
  if (predicate.task !== undefined && opts.root) {
    const localHead = git(['rev-parse', '--verify', '--quiet', 'HEAD'], root);
    const localTree = localHead.ok ? git(['rev-parse', '--verify', '--quiet', 'HEAD^{tree}'], root) : { ok: false, out: '' };
    if (localHead.ok && localHead.out !== predicate.head.gitCommit) {
      if (!localTree.ok || localTree.out !== predicate.head.gitTree) return result(1, 'receipt subject does not match the current repository head or tree', { level });
      if (!opts.recompute) return result(2, 'tree matches but the commit differs; base-relative fields tests.red_on_base and scope are unverified without --recompute', { level, unverified: ['tests.red_on_base', 'scope'] });
    }
    if (!opts.recompute) return result(0, `verified\nlevel ${level}`, { level });
    if (!opts.base) return result(3, '--recompute needs --base');
    if (opts.base !== predicate.base.gitCommit) return result(1, `base differs: receipt ${predicate.base.gitCommit || 'none'}; supplied ${opts.base}`, { level });
    if (!localHead.ok) return result(2, 'cannot resolve current HEAD for recomputation', { level, unverified: ['tests.red_on_base', 'tests.green_on_head', 'suite', 'scope'] });
    const live = verifyTask(root, predicate.task.id, { base: opts.base, fresh: true });
    const differences = [];
    if (live.decision !== predicate.decision) differences.push(`decision: receipt ${predicate.decision} recomputed ${live.decision}`);
    if (live.base !== predicate.base.gitCommit) differences.push(`base.gitCommit: receipt ${predicate.base.gitCommit} recomputed ${live.base}`);
    const red = live.results.find((x) => x.type === 'test_red_green')?.evidence?.red;
    const green = live.results.find((x) => x.type === 'test_red_green')?.evidence?.green;
    const redFailed = red ? red.exit !== 0 : null;
    const greenPassed = green ? green.exit === 0 : null;
    if (redFailed !== predicate.tests.red_on_base.failed) differences.push(`tests.red_on_base.failed: receipt ${predicate.tests.red_on_base.failed} recomputed ${redFailed}`);
    if (greenPassed !== predicate.tests.green_on_head.passed) differences.push(`tests.green_on_head.passed: receipt ${predicate.tests.green_on_head.passed} recomputed ${greenPassed}`);
    const changed = changedTests(root, opts.base).sort();
    if (JSON.stringify(changed) !== JSON.stringify([...predicate.tests.changed].sort())) differences.push('tests.changed differs from the current base-relative diff');
    const scope = live.results.find((x) => x.type === 'scope');
    if ((scope?.status === 'pass') !== predicate.scope.pass) differences.push(`scope.pass: receipt ${predicate.scope.pass} recomputed ${scope?.status === 'pass'}`);
    if (differences.length) {
      const detail = [...differences, ...(live.blocked || []).map((x) => `recompute blocked: ${x}`), ...(live.failing || []).map((x) => `recompute failed: ${x}`)];
      return result(1, detail.join('\n'), { level, differences: detail });
    }
    return result(0, `verified\nlevel ${level}\nrecomputed against ${opts.base}`, { level, recomputed: true });
  }
  if (!opts.recompute) return result(0, `verified\nlevel ${level}`, { level });
  if (!opts.base) return result(3, '--recompute needs --base');
  const live = receiptZeroConfig(root, { base: opts.base });
  const recomputed = live.exitCode === 0 && live.level === 'L1' && live.suites.every((s) => s.status === 'pass');
  const differences = [];
  if (Boolean(statement.predicate.green_on_head) !== recomputed) {
    differences.push(`green_on_head: envelope ${Boolean(statement.predicate.green_on_head)} recomputed ${recomputed}`);
  }
  if (differences.length) return result(1, differences.join('\n'), { level, differences });
  return result(0, `verified\nlevel ${level}`, { level });
}

async function verifySigstore(bundle) {
  const sigs = bundle?.verificationMaterial?.tlogEntries || bundle?.signatures || [];
  if (sigs.length !== 1) return result(1, 'a sigstore bundle carries exactly one signature');
  try { await import('sigstore'); }
  catch { return result(2, 'sigstore verifier is not available'); }
  return result(2, 'sigstore verification is not confirmed offline');
}
