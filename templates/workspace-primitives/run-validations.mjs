#!/usr/bin/env node
/**
 * run-validations.mjs — Workspace Health Entry Point
 *
 * Reads control_primitives.run_order from ai.json and executes each script
 * in .agents-workspace/ in sequence. Stops on first failure unless --all.
 *
 * Usage:
 *   node .agents-workspace/run-validations.mjs           — run ordered validators, stop on failure
 *   node .agents-workspace/run-validations.mjs --all     — run all, collect all failures
 *   node .agents-workspace/run-validations.mjs --json    — machine-readable output
 *   ossa workspace validate                               — alias (reads same run_order from ai.json)
 *
 * Source: ai.json → control_primitives.run_order
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT    = resolve(import.meta.dirname, '..');   // workspace root (one up from .agents-workspace/)
const WS_DIR  = resolve(import.meta.dirname);         // .agents-workspace/ itself
const AI_JSON = join(ROOT, 'ai.json');

const argv      = process.argv.slice(2);
const allMode   = argv.includes('--all');
const jsonMode  = argv.includes('--json');

// ── Load ai.json run_order ────────────────────────────────────────────────────
let runOrder = [];
try {
  const ai = JSON.parse(readFileSync(AI_JSON, 'utf8'));
  runOrder = ai?.control_primitives?.run_order ?? [];
} catch (e) {
  console.error('[run-validations] Failed to parse ai.json:', e.message);
  process.exit(1);
}

if (!runOrder.length) {
  console.error('[run-validations] ai.json control_primitives.run_order is empty or missing.');
  process.exit(1);
}

// ── Run ───────────────────────────────────────────────────────────────────────
const results = [];
let anyFailed = false;

for (const script of runOrder) {
  const scriptPath = join(WS_DIR, script);
  if (!existsSync(scriptPath)) {
    anyFailed = true;
    results.push({ script, status: 'FAIL', reason: 'script not found' });
    if (!jsonMode) {
      console.error(`[ FAIL ] ${script}  (not found — add to .agents-workspace/)`);
    }
    if (!allMode) {
      if (!jsonMode) console.error('\nStopped at first failure. Use --all to run all scripts.\n');
      break;
    }
    continue;
  }

  const start = Date.now();
  try {
    const extraArgs = jsonMode ? ['--json'] : [];
    execFileSync(process.execPath, [scriptPath, ...extraArgs], {
      cwd: ROOT,
      stdio: jsonMode ? 'pipe' : 'inherit',
      env: { ...process.env },
    });
    const ms = Date.now() - start;
    results.push({ script, status: 'OK', ms });
    if (!jsonMode) console.log(`[  OK  ] ${script}  (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - start;
    anyFailed = true;
    results.push({ script, status: 'FAIL', ms, exitCode: err.status ?? 1 });
    if (!jsonMode) {
      console.error(`[ FAIL ] ${script}  (${ms}ms, exit ${err.status ?? 1})`);
    }
    if (!allMode) {
      if (!jsonMode) console.error('\nStopped at first failure. Use --all to run all scripts.\n');
      break;
    }
  }
}

// ── Output ────────────────────────────────────────────────────────────────────
if (jsonMode) {
  console.log(JSON.stringify({
    runOrder,
    results,
    ok: !anyFailed,
    failed: results.filter(r => r.status === 'FAIL').length,
    skipped: results.filter(r => r.status === 'SKIP').length,
  }, null, 2));
} else {
  const ok     = results.filter(r => r.status === 'OK').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  const skip   = results.filter(r => r.status === 'SKIP').length;
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`  ${runOrder.length} scripts | ${ok} OK | ${failed} FAIL | ${skip} SKIP`);
  console.log(`${'─'.repeat(60)}\n`);
}

process.exit(anyFailed ? 1 : 0);
