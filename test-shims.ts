#!/usr/bin/env tsx
/**
 * Test shims for openstandardagents CLI.
 * Converted from test-shims.sh — all tooling must be TypeScript per architecture policy.
 */
import { execSync } from 'child_process';

function run(cmd: string): { output: string; exitCode: number } {
  try {
    const output = execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return { output, exitCode: 0 };
  } catch (err: any) {
    return { output: (err.stdout ?? '') + (err.stderr ?? ''), exitCode: err.status ?? 1 };
  }
}

let failed = false;

// Test: ossa publish (deprecated command, expect exit 2 + DEPRECATED_COMMAND)
console.log('Testing ossa publish...');
const publish = run('node dist/cli.js publish manifest.yaml');
if (publish.exitCode !== 2) {
  console.error(`FAIL: expected exit code 2, got ${publish.exitCode}`);
  failed = true;
}
if (!publish.output.includes('DEPRECATED_COMMAND')) {
  console.error('FAIL: missing DEPRECATED_COMMAND in output');
  failed = true;
}
if (!publish.output.includes('proxy_allowed=false')) {
  console.error('FAIL: missing proxy_allowed=false in output');
  failed = true;
}

// Test: ossa execute (deprecated command, expect exit 2)
console.log('Testing ossa execute...');
const execute = run('node dist/cli.js run manifest.yaml');
if (execute.exitCode !== 2) {
  console.error(`FAIL: expected exit code 2, got ${execute.exitCode}`);
  failed = true;
}

if (failed) {
  console.error('openstandardagents shim tests FAILED.');
  process.exit(1);
}

console.log('All openstandardagents shim tests passed.');
