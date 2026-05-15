/**
 * Embedded .mjs validators for bare git repos + origin fetch refspec.
 * Written by `ossa workspace init`; optional run_order entry in consumer ai.json.
 */

export const VALIDATE_BARE_ORIGIN_FETCH_MJS = `#!/usr/bin/env node
/**
 * Read-only: bare repos under BARE_REPOS_ROOT with remote origin must define remote.origin.fetch
 * so git fetch updates refs/remotes/origin/*. Exit 1 if any are missing.
 * Env: BARE_REPOS_ROOT (optional). Otherwise resolves __BARE_REPOS from cwd parents, then optional fallback.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

function resolveBareReposRoot() {
  if (process.env.BARE_REPOS_ROOT) return process.env.BARE_REPOS_ROOT;
  let dir = process.cwd();
  for (let i = 0; i < 16; i++) {
    const cand = join(dir, '__BARE_REPOS');
    try {
      if (statSync(cand).isDirectory()) return cand;
    } catch {}
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const fallback = join(process.env.HOME || '', 'Sites', 'blueflyio', '__BARE_REPOS');
  try {
    if (statSync(fallback).isDirectory()) return fallback;
  } catch {}
  return '';
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile() && e.name === 'config') out.push(p);
  }
  return out;
}

function isBareOriginConfig(configPath) {
  let text;
  try {
    text = readFileSync(configPath, 'utf8');
  } catch {
    return false;
  }
  if (!/\\bbare\\s*=\\s*true\\b/.test(text)) return false;
  if (!/\\[remote\\s+"origin"\\]/.test(text)) return false;
  return true;
}

function getFetchCount(gitDir) {
  const r = spawnSync('git', ['-C', gitDir, 'config', '--get-all', 'remote.origin.fetch'], {
    encoding: 'utf8',
  });
  if (r.status !== 0) return 0;
  return r.stdout
    .split('\\n')
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function main() {
  const json = process.argv.includes('--json');
  const BARE_ROOT = resolveBareReposRoot();
  if (!BARE_ROOT) {
    if (json) {
      console.log(JSON.stringify({ ok: true, skipped: true, reason: 'no_bare_repos_root' }));
    } else {
      console.log('No BARE_REPOS_ROOT or discoverable __BARE_REPOS — skipping bare exit 0');
    }
    process.exit(0);
  }

  const configs = walk(BARE_ROOT).filter(isBareOriginConfig);
  const missing = [];
  for (const cfg of configs) {
    const gitDir = join(cfg, '..');
    if (getFetchCount(gitDir) === 0) missing.push(gitDir);
  }

  const ok = missing.length === 0;
  if (json) {
    console.log(
      JSON.stringify({ ok, bareRoot: BARE_ROOT, bareReposWithOrigin: configs.length, missingFetch: missing.length, missing }, null, 2)
    );
  } else {
    console.log('bare root: ' + BARE_ROOT);
    console.log('bare repos with origin: ' + configs.length + ', missing remote.origin.fetch: ' + missing.length);
    if (!ok) for (const p of missing) console.error('MISSING_FETCH', p);
  }
  process.exit(ok ? 0 : 1);
}

main();
`;

export const FIX_BARE_ORIGIN_FETCH_MJS = `#!/usr/bin/env node
/**
 * Ensures bare repos under BARE_REPOS_ROOT have remote.origin.fetch.
 * Env: BARE_REPOS_ROOT (optional). Resolution matches validate-bare-origin-fetch.mjs.
 * Run: node .agents-workspace/fix-bare-origin-fetch.mjs [--dry-run]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const STANDARD_FETCH = '+refs/heads/*:refs/remotes/origin/*';
const dryRun = process.argv.includes('--dry-run');

function resolveBareReposRoot() {
  if (process.env.BARE_REPOS_ROOT) return process.env.BARE_REPOS_ROOT;
  let dir = process.cwd();
  for (let i = 0; i < 16; i++) {
    const cand = join(dir, '__BARE_REPOS');
    try {
      if (statSync(cand).isDirectory()) return cand;
    } catch {}
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const fallback = join(process.env.HOME || '', 'Sites', 'blueflyio', '__BARE_REPOS');
  try {
    if (statSync(fallback).isDirectory()) return fallback;
  } catch {}
  return '';
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile() && e.name === 'config') out.push(p);
  }
  return out;
}

function isBareOriginConfig(configPath) {
  let text;
  try {
    text = readFileSync(configPath, 'utf8');
  } catch {
    return false;
  }
  if (!/\\bbare\\s*=\\s*true\\b/.test(text)) return false;
  if (!/\\[remote\\s+"origin"\\]/.test(text)) return false;
  return true;
}

function getFetchCount(gitDir) {
  const r = spawnSync('git', ['-C', gitDir, 'config', '--get-all', 'remote.origin.fetch'], {
    encoding: 'utf8',
  });
  if (r.status !== 0) return 0;
  return r.stdout
    .split('\\n')
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function main() {
  const BARE_ROOT = resolveBareReposRoot();
  if (!BARE_ROOT) {
    console.error('No BARE_REPOS_ROOT or discoverable __BARE_REPOS — cannot fix');
    process.exit(1);
  }

  const configs = walk(BARE_ROOT).filter(isBareOriginConfig);
  const missing = [];
  for (const cfg of configs) {
    const gitDir = join(cfg, '..');
    if (getFetchCount(gitDir) === 0) missing.push(gitDir);
  }

  console.log(
    JSON.stringify({ bareRoot: BARE_ROOT, bareReposWithOrigin: configs.length, missingFetch: missing.length, dryRun }, null, 2)
  );

  let failed = 0;
  for (const gitDir of missing) {
    if (dryRun) {
      console.log('would-fix', gitDir);
      continue;
    }
    const r = spawnSync('git', ['-C', gitDir, 'config', 'remote.origin.fetch', STANDARD_FETCH], {
      encoding: 'utf8',
    });
    if (r.status !== 0) {
      console.error('FAIL', gitDir, r.stderr);
      failed++;
    } else {
      console.log('fixed', gitDir);
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}

main();
`;
