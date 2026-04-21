#!/usr/bin/env node
/**
 * validate-primitive-surface.mjs
 *
 * Enforces a one-to-one contract between ai.json control_primitives and the
 * executable .agents-workspace surface.
 *
 * Fails when:
 * - a declared *.mjs primitive file is missing
 * - an executable *.mjs exists in .agents-workspace but is undeclared
 * - a primitive's invoke string points at a different script than its key
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const AI_JSON = join(ROOT, 'ai.json');
const WS_DIR = join(ROOT, '.agents-workspace');
const jsonOutput = process.argv.includes('--json');

const results = { pass: [], warn: [], fail: [] };
const pass = (m) => results.pass.push(m);
const warn = (m) => results.warn.push(m);
const fail = (m) => results.fail.push(m);

let ai;
try {
  ai = JSON.parse(readFileSync(AI_JSON, 'utf8'));
  pass('ai.json parsed');
} catch (error) {
  fail(`ai.json missing or invalid: ${error.message}`);
}

if (results.fail.length === 0) {
  const primitives = ai.control_primitives || {};
  const declaredMjs = Object.keys(primitives).filter((k) => k.endsWith('.mjs'));
  const workspaceMjs = readdirSync(WS_DIR)
    .filter((f) => f.endsWith('.mjs'))
    .sort();

  for (const file of declaredMjs) {
    if (existsSync(join(WS_DIR, file))) {
      pass(`declared primitive exists: ${file}`);
    } else {
      fail(`declared primitive missing from .agents-workspace: ${file}`);
    }
  }

  for (const file of workspaceMjs) {
    if (declaredMjs.includes(file)) {
      pass(`workspace primitive declared: ${file}`);
    } else {
      fail(`undeclared executable in .agents-workspace: ${file}`);
    }
  }

  for (const key of declaredMjs) {
    const primitive = primitives[key];
    if (!primitive || typeof primitive !== 'object') continue;
    const invoke = primitive.invoke;
    if (typeof invoke !== 'string') {
      warn(`primitive has no invoke string: ${key}`);
      continue;
    }

    const m = invoke.match(/\.agents-workspace\/([A-Za-z0-9._-]+\.mjs)/);
    if (!m) continue;
    const invokeTarget = m[1];
    if (invokeTarget !== key) {
      fail(`invoke mismatch for ${key}: points to ${invokeTarget}`);
    } else {
      pass(`invoke path matches key: ${key}`);
    }
  }
}

if (jsonOutput) {
  console.log(JSON.stringify({ ...results, ok: results.fail.length === 0 }, null, 2));
} else {
  console.log('\nPrimitive Surface Validation');
  for (const m of results.fail) console.log(`  [FAIL] ${m}`);
  for (const m of results.warn) console.log(`  [WARN] ${m}`);
  for (const m of results.pass) console.log(`  [ OK ] ${m}`);
  console.log('');
}

process.exit(results.fail.length > 0 ? 1 : 0);
