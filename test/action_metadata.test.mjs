import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

// Parse the small YAML subset used by GitHub metadata without adding a runtime dependency.
function parseYaml(source) {
  const lines = source.split(/\r?\n/).map((raw, number) => {
    const text = raw.trim();
    return { indent: raw.match(/^ */)[0].length, text, number: number + 1 };
  }).filter((line) => line.text && !line.text.startsWith('#'));

  function scalar(value) {
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (value === 'null') return null;
    if (value.startsWith('"')) return JSON.parse(value);
    if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
    return value;
  }

  function entry(text) {
    const match = text.match(/^([^:]+):(?:\s*(.*))?$/);
    assert.ok(match, `invalid metadata line: ${text}`);
    return [match[1], match[2] || ''];
  }

  function block(start, indent) {
    const array = lines[start].text.startsWith('-');
    const value = array ? [] : {};
    let i = start;
    while (i < lines.length && lines[i].indent === indent) {
      const line = lines[i];
      if (array) {
        assert.ok(line.text.startsWith('-'), `mixed sequence and mapping at line ${line.number}`);
        const item = line.text.slice(1).trim();
        if (!item) {
          const [child, next] = block(i + 1, lines[i + 1].indent);
          value.push(child);
          i = next;
          continue;
        }
        const [key, rest] = entry(item);
        const object = { [key]: rest ? scalar(rest) : null };
        i += 1;
        if (i < lines.length && lines[i].indent > indent) {
          const [child, next] = block(i, lines[i].indent);
          Object.assign(object, child);
          i = next;
        }
        value.push(object);
      } else {
        assert.ok(!line.text.startsWith('-'), `mixed mapping and sequence at line ${line.number}`);
        const [key, rest] = entry(line.text);
        assert.ok(!(key in value), `duplicate metadata key ${key}`);
        i += 1;
        if (rest) value[key] = scalar(rest);
        else {
          assert.ok(i < lines.length && lines[i].indent > indent, `empty metadata key ${key}`);
          const [child, next] = block(i, lines[i].indent);
          value[key] = child;
          i = next;
        }
      }
    }
    return [value, i];
  }

  return block(0, lines[0].indent)[0];
}

const rootMetadata = fs.readdirSync(ROOT).filter((file) => /^action\.ya?ml$/.test(file));

test('exactly one root action metadata file has the complete Marketplace identity', () => {
  assert.deepEqual(rootMetadata, ['action.yml']);
  const action = parseYaml(fs.readFileSync(path.join(ROOT, 'action.yml'), 'utf8'));
  assert.equal(action.name, 'Proofline Acceptance Gate');
  assert.equal(typeof action.description, 'string');
  assert.ok(action.description.length > 20);
  assert.deepEqual(Object.keys(action.inputs), ['task', 'base', 'role', 'receipt']);
  assert.equal(action.inputs.task.required, true);
  assert.equal(action.inputs.base.required, true);
  assert.equal(action.inputs.role.required, false);
  assert.equal(action.inputs.receipt.required, false);
  assert.equal(action.inputs.receipt.default, 'false');
  assert.deepEqual(Object.keys(action.outputs), ['decision', 'report', 'receipt', 'summary']);
  for (const output of Object.values(action.outputs)) {
    assert.equal(typeof output.description, 'string');
    assert.match(output.value, /^\$\{\{ steps\.proofline\.outputs\.(decision|report|receipt|summary) \}\}$/);
  }
  assert.equal(action.runs.using, 'composite');
  assert.ok(Array.isArray(action.runs.steps));
  assert.equal(typeof action.branding.icon, 'string');
  assert.equal(typeof action.branding.color, 'string');
});

test('the composite action installs safely and delegates to the checked-in runner', () => {
  const action = parseYaml(fs.readFileSync(path.join(ROOT, 'action.yml'), 'utf8'));
  const steps = action.runs.steps;
  assert.ok(steps.every((step) => step.shell === 'bash'));
  assert.ok(steps.some((step) => step.run === 'npm ci --ignore-scripts' && step['working-directory'] === '${{ github.action_path }}'));
  const runner = steps.find((step) => step.id === 'proofline');
  assert.equal(runner.run, 'node "${{ github.action_path }}/src/action.mjs"');
  assert.deepEqual(Object.keys(runner.env), ['INPUT_TASK', 'INPUT_BASE', 'INPUT_ROLE', 'INPUT_RECEIPT']);
  assert.equal(runner.env.INPUT_TASK, '${{ inputs.task }}');
  assert.equal(runner.env.INPUT_BASE, '${{ inputs.base }}');
  assert.equal(runner.env.INPUT_ROLE, '${{ inputs.role }}');
  assert.equal(runner.env.INPUT_RECEIPT, '${{ inputs.receipt }}');
  const source = fs.readFileSync(path.join(ROOT, 'src', 'action.mjs'), 'utf8');
  const combined = `${fs.readFileSync(path.join(ROOT, 'action.yml'), 'utf8')}\n${source}`;
  assert.doesNotMatch(combined, /pull_request_target|GITHUB_TOKEN|github\.token|createComment|issues\.create/i);
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'action.mjs')));
});
