#!/usr/bin/env node
/**
 * Deprecated compatibility wrapper.
 *
 * This primitive previously wrote synthetic market payloads directly.
 * It now delegates to the canonical economics engine so market state is built
 * from ai.json and live workspace context.
 */

import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SCRIPT = join(ROOT, '.agents-workspace', 'economics-engine.mjs');
const passthroughArgs = process.argv.slice(2);

execFileSync(process.execPath, [SCRIPT, ...passthroughArgs], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env },
});
