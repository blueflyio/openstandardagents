#!/usr/bin/env node
/**
 * Deprecated compatibility wrapper.
 *
 * This entrypoint now delegates to ingest-wiki-to-gkg so GKG sync behavior is
 * governed by the canonical ingestion primitive and shared metadata rules.
 */

import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SCRIPT = join(ROOT, '.agents-workspace', 'ingest-wiki-to-gkg.mjs');
const passthroughArgs = process.argv.slice(2);

execFileSync(process.execPath, [SCRIPT, ...passthroughArgs], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env },
});
