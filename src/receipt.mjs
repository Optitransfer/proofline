// Contract receipts bind independently rerun evidence to a committed revision.
// The zero-config path remains for the Stop hook and existing local workflows.
import fs from 'node:fs';
import path from 'node:path';
import * as C from './contract.mjs';
import { verifyTask } from './engine.mjs';
import { resolveBase } from './checks.mjs';
import { changedTests, receiptZeroConfig } from './infer.mjs';
import { attachMemory, probeDigest, receiptNote, writeReceiptNote } from './vault.mjs';
import { git, sha256, writeJson } from './util.mjs';
import { COVERAGE_LIMITS } from './isolate.mjs';
import { receiptPredicateProblem } from './verify-receipt.mjs';
import { verifyContractSignature } from './signature.mjs';

export const PREDICATE_TYPE = 'https://proofline.dev/receipt/v1';
const STATEMENT_TYPE = 'https://in-toto.io/Statement/v1';
const PAYLOAD_TYPE = 'application/vnd.in-toto+json';

const commandCode = (decision) => decision === 'PASS' ? 0 : decision === 'FAIL' ? 1 : 2;
const runEvidence = (result) => result?.evidence || null;
const isSha = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

function safeRemote(root) {
  const found = git(['remote', 'get-url', 'origin'], root);
  if (!found.ok || !found.out) return null;
  const raw = found.out.trim();
  const scp = raw.match(/^(?:[^@/]+@)?([^:/]+):(.+)$/);
  if (scp && !raw.includes('://')) return `https://${scp[1]}/${scp[2].replace(/^\/+/, '')}`;
  try {
    const url = new URL(raw);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function repositoryInfo(root, options) {
  const url = safeRemote(root);
  const value = options.visibility || process.env.PROOFLINE_REPOSITORY_VISIBILITY;
  return { url, visibility: value === 'public' && url ? 'public' : 'private' };
}

function changedPaths(root) {
  const status = git(['status', '--porcelain', '--untracked-files=all'], root);
  if (!status.ok) return ['<git status unavailable>'];
  return status.out.split('\n').filter(Boolean).map((line) => line.slice(3)).filter((file) => file && !file.startsWith('.proofline/'));
}

function treeAt(root, ref) {
  const r = git(['rev-parse', '--verify', '--quiet', `${ref}^{tree}`], root);
  return r.ok ? r.out : null;
}

function revisionState(root) {
  const commit = git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], root);
  const tree = commit.ok ? treeAt(root, 'HEAD') : null;
  const diff = git(['diff', '--binary', 'HEAD', '--', '.', ':(exclude).proofline'], root);
  const untracked = git(['ls-files', '--others', '--exclude-standard'], root);
  const untrackedHashes = (untracked.ok ? untracked.out.split('\n').filter(Boolean) : [])
    .filter((file) => !file.startsWith('.proofline/'))
    .map((file) => {
      const full = path.join(root, file);
      try {
        const stat = fs.lstatSync(full);
        return [file, sha256(stat.isSymbolicLink() ? fs.readlinkSync(full) : fs.readFileSync(full))];
      } catch (e) { return [file, `unreadable: ${e.message}`]; }
    });
  return {
    commit: commit.ok ? commit.out : null,
    tree,
    dirty: changedPaths(root),
    fingerprint: sha256(JSON.stringify({ commit: commit.out, tree, diff: diff.out, untracked: untrackedHashes })),
  };
}

function refuseDrift(before, after, when) {
  if (before.commit !== after.commit || before.tree !== after.tree || before.fingerprint !== after.fingerprint) {
    throw new Error(`repository changed ${when}: HEAD, tree, or worktree drift; refusing receipt`);
  }
}

function makeAttempts(results) {
  return results.filter((r) => r.type === 'test_red_green').map((r) => {
    const evidence = r.evidence || {};
    const red = evidence.red;
    const green = evidence.green;
    return {
      id: r.id,
      red_on_base: {
        ran: Boolean(red),
        failed: red ? red.exit !== 0 : null,
        output_sha256: isSha(red?.output_sha256) ? red.output_sha256 : null,
      },
      green_on_head: {
        ran: Boolean(green),
        passed: green ? green.exit === 0 : null,
        output_sha256: isSha(green?.output_sha256) ? green.output_sha256 : null,
      },
    };
  });
}

function aggregateAttempt(attempts, field, outcome) {
  const rows = attempts.map((a) => a[field]).filter((a) => a.ran);
  return {
    ran: rows.length > 0,
    [outcome]: rows.length ? rows.every((a) => a[outcome] === true) : null,
    output_sha256: rows.length === 1 ? rows[0].output_sha256 : rows.length ? sha256(JSON.stringify(rows.map((a) => a.output_sha256))) : null,
  };
}

function suiteEvidence(results) {
  const rows = results.filter((r) => r.type === 'command');
  const runs = rows.map((r) => {
    const e = runEvidence(r) || {};
    return {
      id: r.id,
      command: e.cmd || null,
      ran: Number.isInteger(e.exit),
      exit: Number.isInteger(e.exit) ? e.exit : null,
      count: Number.isInteger(e.counts?.tests) ? e.counts.tests : Number.isInteger(e.counts?.pass) ? e.counts.pass : null,
      duration_ms: Number.isFinite(e.ms) ? e.ms : null,
      output_sha256: isSha(e.output_sha256) ? e.output_sha256 : null,
      status: r.status,
    };
  });
  const suite = rows.find((r) => /\b(test|suite|pytest|cargo test|go test)\b/i.test(`${r.statement || ''} ${r.evidence?.cmd || ''}`)) || rows[0];
  const selected = runs.find((r) => r.id === suite?.id);
  return selected
    ? { ...selected, runs }
    : { ran: false, command: null, exit: null, count: null, duration_ms: null, output_sha256: null, runs };
}

function metricEvidence(results, task) {
  return results.filter((r) => r.type === 'metric').map((r) => {
    const criterion = task.criteria.find((x) => x.id === r.id);
    const evidence = r.evidence || {};
    return {
      name: criterion?.verifier?.name || criterion?.verifier?.key || r.id,
      ran: Number.isFinite(evidence.measured),
      value: Number.isFinite(evidence.measured) ? evidence.measured : null,
      op: criterion?.verifier?.op || null,
      target: Number.isFinite(criterion?.verifier?.value) ? criterion.verifier.value : null,
      status: r.status,
    };
  });
}

function makePredicate({ root, contract, task, verification, head, base, repository, started, role }) {
  const attempts = makeAttempts(verification.results);
  const scopeResult = verification.results.find((r) => r.type === 'scope');
  const claims = verification.claims || [];
  const hasClaims = claims.length > 0;
  const predicate = {
    level: 'L1',
    producer: `${contract.package?.name || '@optitransfer/proofline'}@${contract.package?.version || '0.2.0-next.2'}`,
    decision: verification.decision,
    exitCode: commandCode(verification.decision),
    base: { gitCommit: base.commit, gitTree: base.tree, ref: verification.base_ref || base.commit },
    head,
    task: { id: task.id, title: task.title, phase: task.phase, contract_hash: verification.contract_hash },
    tests: {
      changed: base.commit ? changedTests(root, base.commit) : [],
      red_on_base: aggregateAttempt(attempts, 'red_on_base', 'failed'),
      green_on_head: aggregateAttempt(attempts, 'green_on_head', 'passed'),
      attempts,
    },
    suite: suiteEvidence(verification.results),
    metrics: metricEvidence(verification.results, task),
    scope: {
      ran: Boolean(scopeResult),
      allowed: [...(task.scope?.allow || [])],
      changed: [...verification.changed].sort(),
      pass: scopeResult ? scopeResult.status === 'pass' : null,
    },
    forbidden: { ran: true, findings: verification.forbidden || [], pass: (verification.forbidden || []).length === 0 },
    claims: {
      ran: hasClaims,
      reported: claims.map((x) => x.claim),
      reconciled: hasClaims ? claims.every((x) => x.ok) : null,
    },
    agent: {
      role,
      kid: null,
      run_id: process.env.GITHUB_RUN_ID || process.env.PROOFLINE_RUN_ID || null,
      model: process.env.PROOFLINE_MODEL || null,
      trace: process.env.PROOFLINE_TRACE || null,
    },
    repository,
    timestamps: { started, finished: new Date().toISOString() },
    heuristic: true,
    heuristic_ran: true,
    coverage_limits: [...(verification.coverage_limits || COVERAGE_LIMITS)],
    isolation: {
      ran: true,
      isolated: verification.isolated === true,
      env_digest: verification.env_digest || null,
    },
  };
  return predicate;
}

function statementFor(subject, predicate) {
  return { _type: STATEMENT_TYPE, subject: [subject], predicateType: PREDICATE_TYPE, predicate };
}

async function legacyReceipt(root, a) {
  const receipt = receiptZeroConfig(root, { base: a.base });
  if (a.vault !== true) return receipt;
  const digest = await probeDigest();
  const attached = attachMemory(receipt, digest);
  const note = receiptNote({
    receipt: attached.receipt,
    role: typeof a.role === 'string' && a.role ? a.role : 'agent',
    subject: typeof a.subject === 'string' ? a.subject : '',
  });
  await writeReceiptNote(note, { vault: true });
  return attached.receipt;
}

/** Build a contract-bound DSSE receipt, or retain zero-config inference when no task is supplied. */
export async function buildReceipt(root, a = {}) {
  const signature = verifyContractSignature(root);
  if (signature.armed && !signature.ok) throw new Error(`contract not owner-signed: ${signature.detail}`);
  if (typeof a.task !== 'string' || !a.task.trim()) return legacyReceipt(root, a);

  const contract = C.load(root);
  const task = contract.tasks.find((t) => t.id === a.task);
  if (!task) throw new Error(`unknown task ${a.task}`);
  const initial = revisionState(root);
  if (!initial.commit || !initial.tree) throw new Error('receipt needs a committed HEAD and Git tree');
  const headCommit = { out: initial.commit };
  const headTree = initial.tree;

  const started = new Date().toISOString();
  const verification = verifyTask(root, task.id, { base: a.base, claims: a.claims, fresh: true, isolated: a.isolated === true });
  const verified = revisionState(root);
  refuseDrift(initial, verified, 'during receipt verification');
  const baseCommit = verification.base;
  const base = { commit: baseCommit || null, tree: baseCommit ? treeAt(root, baseCommit) : null };
  const repository = repositoryInfo(root, a);
  const role = typeof a.role === 'string' && a.role.trim()
    ? a.role.trim()
    : typeof process.env.PROOFLINE_AGENT_ROLE === 'string' && process.env.PROOFLINE_AGENT_ROLE.trim()
      ? process.env.PROOFLINE_AGENT_ROLE.trim()
      : null;
  const predicate = makePredicate({
    root, contract: { ...contract, package: JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')) },
    task, verification, head: { gitCommit: headCommit.out, gitTree: headTree, ref: headCommit.out }, base, repository, started, role,
  });
  const dirty = verified.dirty;
  let reason = null;
  let signingKey = null;
  if (dirty.length) reason = `worktree is not clean: ${dirty.join(', ')}`;
  else if (!base.commit) reason = 'no base revision; signed receipt cannot bind red/green and scope evidence';
  else if (!role) reason = 'no agent role configured; receipt is unsigned';
  else {
    try {
      const agentkey = await import('@optitransfer/agentkey');
      signingKey = agentkey.load(role);
      predicate.agent.kid = signingKey.kid;
    } catch (e) {
      reason = e?.message || 'agentkey could not load the configured role';
    }
  }

  const signed = Boolean(signingKey) && !dirty.length && Boolean(base.commit);
  predicate.level = signed ? 'L1' : 'L0';
  if (reason) predicate.reason = reason;
  if (a.vault === true) {
    const attached = attachMemory(predicate, await probeDigest());
    Object.assign(predicate, attached.receipt);
  }

  const validation = receiptPredicateProblem(predicate);
  if (validation) throw new Error(`receipt predicate fails schema/receipt-v1.json: ${validation}`);
  const subject = {
    name: repository.visibility === 'public' && repository.url
      ? `git+${repository.url}@${headCommit.out}`
      : headCommit.out,
    digest: { gitCommit: headCommit.out, gitTree: headTree },
  };
  const statement = statementFor(subject, predicate);
  const payload = Buffer.from(JSON.stringify(statement), 'utf8');
  let envelope;
  if (signed) {
    const agentkey = await import('@optitransfer/agentkey');
    refuseDrift(verified, revisionState(root), 'before receipt signing');
    envelope = agentkey.signDSSE(PAYLOAD_TYPE, payload, signingKey);
  } else {
    envelope = { payloadType: PAYLOAD_TYPE, payload: payload.toString('base64'), signatures: [] };
    process.stderr.write(`proofline receipt: ${reason || 'agent identity is unavailable'}\n`);
  }

  const short = headCommit.out.slice(0, 7);
  const destination = typeof a.out === 'string' && a.out.trim()
    ? path.resolve(root, a.out)
    : path.join(root, '.proofline', 'receipts', `${short}.json`);
  writeJson(destination, envelope);

  if (a.vault === true) {
    const note = receiptNote({
      receipt: predicate,
      role: role || 'agent',
      subject: task.id,
      envelopeSha: sha256(JSON.stringify(envelope)),
      date: predicate.timestamps.finished,
    });
    await writeReceiptNote(note, { vault: true });
  }

  return { envelope, path: destination, predicate, level: predicate.level, signed, exitCode: predicate.exitCode, reason };
}
