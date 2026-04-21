#!/usr/bin/env node
/**
 * validate-economics.mjs
 *
 * Validates the workspace execution economics contract declared in ai.json.
 *
 * Usage:
 *   node .agents-workspace/validate-economics.mjs
 *   node .agents-workspace/validate-economics.mjs --json
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const AI_JSON = join(ROOT, 'ai.json');
const jsonOutput = process.argv.includes('--json');

const results = { pass: [], warn: [], fail: [] };

function pass(message) { results.pass.push(message); }
function warn(message) { results.warn.push(message); }
function fail(message) { results.fail.push(message); }

function outputAndExit() {
  if (jsonOutput) {
    console.log(JSON.stringify({
      ...results,
      ok: results.fail.length === 0,
    }, null, 2));
  } else {
    console.log('\nExecution Economics Validation');
    console.log('='.repeat(32));
    if (results.fail.length) {
      console.log('\nFAIL');
      for (const message of results.fail) console.log(`  - ${message}`);
    }
    if (results.warn.length) {
      console.log('\nWARN');
      for (const message of results.warn) console.log(`  - ${message}`);
    }
    if (results.pass.length) {
      console.log('\nPASS');
      for (const message of results.pass) console.log(`  - ${message}`);
    }
    console.log(`\nSummary: ${results.pass.length} pass | ${results.warn.length} warn | ${results.fail.length} fail\n`);
  }

  process.exit(results.fail.length ? 1 : 0);
}

let ai;
try {
  ai = JSON.parse(readFileSync(AI_JSON, 'utf8'));
  pass('ai.json loaded');
} catch (error) {
  fail(`ai.json missing or invalid: ${error.message}`);
  outputAndExit();
}

const executionSemantics = ai.execution_semantics;
const economics = executionSemantics?.economics;
const preflight = executionSemantics?.preflight_contract;

if (!executionSemantics) {
  fail('execution_semantics missing from ai.json');
} else {
  pass('execution_semantics present');
}

if (!economics) {
  fail('execution_semantics.economics missing from ai.json');
} else {
  pass(`economics layer declared with default profile ${economics.default_profile}`);
}

const profiles = economics?.profiles || {};
const profileNames = Object.keys(profiles);
if (!profileNames.length) {
  fail('execution_semantics.economics.profiles is empty');
} else {
  pass(`economics profiles declared: ${profileNames.join(', ')}`);
}

if (!economics?.default_profile) {
  fail('execution_semantics.economics.default_profile missing');
} else if (!profiles[economics.default_profile]) {
  fail(`default_profile ${economics.default_profile} is not declared in economics.profiles`);
} else {
  pass(`default_profile ${economics.default_profile} is defined`);
}

if (!preflight?.quote_required) {
  fail('execution_semantics.preflight_contract.quote_required must be true');
} else {
  pass('preflight quote gate enabled');
}

const requiredPreflightFields = [
  'selected_execution_profile',
  'projected_compute_tokens',
  'projected_context_tokens',
  'required_context_packs',
  'cheapest_valid_route',
];

const declaredFields = new Set(preflight?.fields || []);
for (const field of requiredPreflightFields) {
  if (declaredFields.has(field)) {
    pass(`preflight field declared: ${field}`);
  } else {
    fail(`preflight field missing: ${field}`);
  }
}

for (const primitive of ['task-quote.mjs', 'validate-economics.mjs', 'verify-market.mjs']) {
  if (ai.control_primitives?.[primitive]?.invoke) {
    pass(`control primitive declared: ${primitive}`);
  } else {
    fail(`control primitive missing from ai.json: ${primitive}`);
  }
}

if (existsSync(join(ROOT, '.agents-workspace', 'economics-engine.mjs'))) {
  pass('economics-engine.mjs exists');
} else {
  fail('economics-engine.mjs missing from .agents-workspace/');
}

if (ai.services?.gkg?.url) {
  pass(`GKG declared for economics-aware discovery: ${ai.services.gkg.url}`);
} else {
  warn('ai.json services.gkg.url missing; market verification will have reduced context');
}

outputAndExit();
