#!/usr/bin/env node
/**
 * OSSA StateMesh Validator
 *
 * Checks workspace configuration and agents against StateMesh principles.
 * Verifies that the Agent Memory as Deployable Infrastructure vision is
 * technically rooted in ai.json and other workspace primitives.
 *
 * Usage: node .agents-workspace/validate-state-mesh.mjs [--json]
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const AI_JSON = join(ROOT, 'ai.json');
const STATE_MESH_SPEC = join(ROOT, 'plans', 'StateMesh.md');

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

// ─── Spec Documentation ──────────────────────────────────────────────────────

if (existsSync(STATE_MESH_SPEC)) {
  pass('StateMesh.md spec document exists');
} else {
  fail('StateMesh.md spec document is missing');
}

// ─── Drupal Module Foundations ───────────────────────────────────────────────

const requiredModules = [
  'agent_state_plane',
  'agent_state_policy',
  'agent_state_attestation'
];

const drupalModules = aiConfig.drupal_modules || {};

for (const mod of requiredModules) {
  if (drupalModules[mod]) {
    pass(`ai.json defines StateMesh module: ${mod}`);
  } else {
    fail(`ai.json missing required StateMesh module: ${mod}`);
  }
}

// ─── Control Primitives Registration ─────────────────────────────────────────

const primitives = aiConfig.control_primitives || {};
if (primitives['validate-state-mesh.mjs']) {
  pass('validate-state-mesh.mjs registered in control_primitives');
} else {
  fail('validate-state-mesh.mjs missing from ai.json control_primitives');
}

if (primitives.run_order && primitives.run_order.includes('validate-state-mesh.mjs')) {
  pass('validate-state-mesh.mjs included in control_primitives.run_order');
} else {
  fail('validate-state-mesh.mjs missing from control_primitives.run_order');
}

// ─── Report ─────────────────────────────────────────────────────────────────

if (jsonOutput) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log('\nOSSA StateMesh Validation');
  for (const f of results.fail) console.log('  [FAIL]', f);
  for (const w of results.warn) console.log('  [WARN]', w);
  for (const p of results.pass) console.log('  [ OK ]', p);
  console.log('');
}
process.exit(results.fail.length > 0 ? 1 : 0);
