#!/usr/bin/env node
/**
 * Validate ai.json control_primitives declarations against the actual
 * .agents-workspace files and detect root-level script drift.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const WS_DIR = join(ROOT, '.agents-workspace');
const AI_JSON = join(ROOT, 'ai.json');
const jsonOutput = process.argv.includes('--json');

const results = { pass: [], fail: [], warn: [] };
function pass(message) { results.pass.push(message); }
function fail(message) { results.fail.push(message); }
function warn(message) { results.warn.push(message); }

let platform;
try {
  platform = JSON.parse(readFileSync(AI_JSON, 'utf8'));
} catch (error) {
  fail(`ai.json missing or invalid: ${error.message}`);
  if (jsonOutput) console.log(JSON.stringify(results, null, 2));
  else console.log(`FAIL: ${results.fail.join('\nFAIL: ')}`);
  process.exit(1);
}

const primitives = platform.control_primitives || {};
const declaredScripts = Object.keys(primitives).filter((key) => key.endsWith('.mjs'));
const runOrder = primitives.run_order || [];

for (const script of declaredScripts) {
  const scriptPath = join(WS_DIR, script);
  if (existsSync(scriptPath)) {
    pass(`${script} exists in .agents-workspace/`);
  } else {
    fail(`${script} declared in ai.json but missing from .agents-workspace/`);
  }
}

for (const script of runOrder) {
  if (!declaredScripts.includes(script)) {
    fail(`${script} present in control_primitives.run_order but missing from control_primitives declarations`);
  }
}

for (const file of readdirSync(ROOT)) {
  if (file.endsWith('.mjs')) {
    warn(`root-level script drift detected: ${file}`);
  }
}

if (jsonOutput) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log('\nControl Primitive Validation');
  for (const message of results.fail) console.log('  [FAIL]', message);
  for (const message of results.warn) console.log('  [WARN]', message);
  for (const message of results.pass) console.log('  [ OK ]', message);
  console.log('');
}

process.exit(results.fail.length > 0 ? 1 : 0);
