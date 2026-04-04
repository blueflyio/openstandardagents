#!/usr/bin/env node
/**
 * Read-only: bare repos under __BARE_REPOS with remote origin must define remote.origin.fetch
 * so `git fetch` updates refs/remotes/origin/*.
 * Exit 1 if any are missing (lists paths). Use fix-bare-origin-fetch.mjs to repair.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const BARE_ROOT = join(process.env.HOME || '', 'Sites', 'blueflyio', '__BARE_REPOS');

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
  if (!/\bbare\s*=\s*true\b/.test(text)) return false;
  if (!/\[remote\s+"origin"\]/.test(text)) return false;
  return true;
}

function getFetchCount(gitDir) {
  const r = spawnSync('git', ['-C', gitDir, 'config', '--get-all', 'remote.origin.fetch'], {
    encoding: 'utf8'
  });
  if (r.status !== 0) return 0;
  return r.stdout
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function main() {
  const json = process.argv.includes('--json');
  try {
    statSync(BARE_ROOT);
  } catch {
    if (json) console.log(JSON.stringify({ ok: false, error: 'missing_bare_root', path: BARE_ROOT }));
    else console.error('Missing __BARE_REPOS:', BARE_ROOT);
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
    console.log(JSON.stringify({ ok, bareReposWithOrigin: configs.length, missingFetch: missing.length, missing }, null, 2));
  } else {
    console.log(`bare repos with origin: ${configs.length}, missing remote.origin.fetch: ${missing.length}`);
    if (!ok) {
      for (const p of missing) console.error('MISSING_FETCH', p);
    }
  }
  process.exit(ok ? 0 : 1);
}

main();
