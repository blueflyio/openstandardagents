#!/usr/bin/env node
/**
 * OSSA Three-Layer Validator
 *
 * Checks workspace and project layout against ai.json orchestration_model,
 * workspace_semantics, project_agent_semantics (plans/ossa-three-layer/).
 * Optionally invokes ossa workspace validate when available.
 *
 * Usage: node .agents-workspace/validate-three-layer.mjs [--json]
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

process.env.OSSA_VERSION = '0.5.0';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const WORKSPACE_DIR = join(ROOT, '.agents-workspace');
const AI_JSON = join(ROOT, 'ai.json');
const PLANS_THREE_LAYER = join(ROOT, 'plans', 'ossa-three-layer');

const jsonOutput = process.argv.includes('--json');
const results = { pass: [], fail: [], warn: [] };
function pass(m) { results.pass.push(m); }
function fail(m) { results.fail.push(m); }
function warn(m) { results.warn.push(m); }

let aiConfig;
try {
  aiConfig = JSON.parse(readFileSync(AI_JSON, 'utf-8'));
} catch {
  fail('ai.json missing or invalid');
  if (jsonOutput) console.log(JSON.stringify(results, null, 2));
  else console.log('FAIL: ai.json missing or invalid');
  process.exit(1);
}

const wsSemantics = aiConfig.workspace_semantics;
const minDirs = (wsSemantics && wsSemantics.min_dirs) || ['registry', 'policies'];

// ─── Workspace: .agents-workspace/ ──────────────────────────────────────────

if (!existsSync(WORKSPACE_DIR)) {
  fail('OSSA three-layer: .agents-workspace/ missing (run ossa workspace init or see plans/ossa-three-layer/)');
} else {
  pass('.agents-workspace/ exists');
  for (const d of minDirs) {
    const p = join(WORKSPACE_DIR, d);
    if (existsSync(p) && statSync(p).isDirectory()) {
      pass(`.agents-workspace/${d}/ exists`);
    } else {
      fail(`OSSA three-layer: .agents-workspace/${d}/ missing (required by workspace_semantics)`);
    }
  }
}

// ─── Spec docs present ─────────────────────────────────────────────────────

const specFiles = ['workspace-spec.md', 'project-agent-spec.md', 'orchestration-model.md', 'capability-object-model.md', 'drupal-layout.md', 'RFC-three-layer-orchestration.md'];
for (const f of specFiles) {
  const p = join(PLANS_THREE_LAYER, f);
  if (existsSync(p)) pass(`plans/ossa-three-layer/${f} exists`);
  else warn(`plans/ossa-three-layer/${f} missing`);
}

// ─── ai.json three-layer keys ──────────────────────────────────────────────

for (const key of ['orchestration_model', 'workspace_semantics', 'project_agent_semantics', 'capability_objects', 'required_ossa_cli', 'execution_economics', 'benchmark_hooks']) {
  if (aiConfig[key]) pass(`ai.json ${key} present`);
  else warn(`ai.json ${key} missing (machine-readable three-layer slice)`);
}

// ─── Optional: ossa workspace validate ──────────────────────────────────────
// Only runs if `ossa` binary is already installed — never auto-installs via npx -y
// to avoid supply-chain risk and offline failures in CI.

const env = { ...process.env, OSSA_VERSION: '0.5.0' };
const ossaCheck = spawnSync('ossa', ['--version'], { encoding: 'utf-8', timeout: 2000, env });
if (ossaCheck.status === 0) {
  const ossaValidate = spawnSync('ossa', ['workspace', 'validate'], { encoding: 'utf-8', cwd: ROOT, timeout: 15000, env });
  if (ossaValidate.status === 0) {
    pass('ossa workspace validate passed');
  } else if (ossaValidate.error || ossaValidate.status === null) {
    warn('ossa workspace validate not runnable (timeout or spawn error)');
  } else {
    warn('ossa workspace validate failed (non-zero exit); ensure OSSA CLI is installed and workspace structure matches spec');
  }
} else {
  warn('ossa workspace validate skipped (ossa CLI not installed — run: npm install -g @bluefly/openstandardagents)');
}

// ─── Report ─────────────────────────────────────────────────────────────────

if (jsonOutput) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log('\nOSSA Three-Layer (plans/ossa-three-layer/, ai.json slice)');
  for (const f of results.fail) console.log('  [FAIL]', f);
  for (const w of results.warn) console.log('  [WARN]', w);
  for (const p of results.pass) console.log('  [ OK ]', p);
  console.log('');
}
process.exit(results.fail.length > 0 ? 1 : 0);
