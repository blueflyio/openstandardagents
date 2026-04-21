#!/usr/bin/env node
/**
 * verify-market.mjs
 *
 * Canonical execution market control primitive.
 * Composes:
 * 1) validate-economics.mjs
 * 2) economics-engine.mjs
 *
 * Usage:
 *   node .agents-workspace/verify-market.mjs
 *   node .agents-workspace/verify-market.mjs --json
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const WS_DIR = resolve(import.meta.dirname);
const jsonMode = process.argv.includes('--json');

const steps = [
  { name: 'validate-economics.mjs', file: 'validate-economics.mjs' },
  { name: 'economics-engine.mjs', file: 'economics-engine.mjs' },
];

const results = [];
let failed = false;

for (const step of steps) {
  const scriptPath = join(WS_DIR, step.file);
  if (!existsSync(scriptPath)) {
    failed = true;
    results.push({ step: step.name, status: 'FAIL', reason: 'script not found' });
    if (!jsonMode) {
      console.error(`[ FAIL ] ${step.name} (missing at ${scriptPath})`);
    }
    break;
  }

  const start = Date.now();
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, ...(jsonMode ? ['--json'] : [])], {
      cwd: ROOT,
      stdio: jsonMode ? 'pipe' : 'inherit',
      env: { ...process.env },
      encoding: jsonMode ? 'utf8' : undefined,
      maxBuffer: 10 * 1024 * 1024,
    });

    const result = {
      step: step.name,
      status: 'OK',
      ms: Date.now() - start,
    };
    if (jsonMode && stdout) {
      result.output = JSON.parse(stdout);
    }
    results.push(result);

    if (!jsonMode) {
      console.log(`[  OK  ] ${step.name}`);
    }
  } catch (error) {
    failed = true;
    results.push({
      step: step.name,
      status: 'FAIL',
      ms: Date.now() - start,
      exitCode: error.status ?? 1,
    });
    if (!jsonMode) {
      console.error(`[ FAIL ] ${step.name} (exit ${error.status ?? 1})`);
    }
    break;
  }
}

if (jsonMode) {
  console.log(JSON.stringify({ ok: !failed, results }, null, 2));
} else {
  const okCount = results.filter((result) => result.status === 'OK').length;
  const failCount = results.filter((result) => result.status === 'FAIL').length;
  console.log(`verify-market: ${okCount} OK, ${failCount} FAIL`);
}

process.exit(failed ? 1 : 0);
