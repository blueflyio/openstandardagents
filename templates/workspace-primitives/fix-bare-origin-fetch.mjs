#!/usr/bin/env node
/**
 * Ensures bare repos under __BARE_REPOS have remote.origin.fetch so git fetch updates origin/*.
 * Run: node .agents-workspace/fix-bare-origin-fetch.mjs [--dry-run]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const BARE_ROOT = join(process.env.HOME || '', 'Sites', 'blueflyio', '__BARE_REPOS');
const STANDARD_FETCH = '+refs/heads/*:refs/remotes/origin/*';
const dryRun = process.argv.includes('--dry-run');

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
  statSync(BARE_ROOT);
  const configs = walk(BARE_ROOT).filter(isBareOriginConfig);
  const missing = [];
  for (const cfg of configs) {
    const gitDir = join(cfg, '..');
    if (getFetchCount(gitDir) === 0) missing.push(gitDir);
  }

  console.log(
    JSON.stringify(
      { bareReposWithOrigin: configs.length, missingFetch: missing.length, dryRun },
      null,
      2
    )
  );

  let failed = 0;
  for (const gitDir of missing) {
    if (dryRun) {
      console.log('would-fix', gitDir);
      continue;
    }
    const r = spawnSync('git', ['-C', gitDir, 'config', 'remote.origin.fetch', STANDARD_FETCH], {
      encoding: 'utf8'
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
