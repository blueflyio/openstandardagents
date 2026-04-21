#!/usr/bin/env node
/**
 * validate-delivery-gate.mjs
 *
 * Reads hub ai.json -> delivery_gate (workspace root = env BLUEFLY_WORKSPACE_ROOT,
 * else first ancestor containing worktrees/ and ai.json, else repo root).
 * For each path in monitored_repos (relative to hub root): if .git exists,
 * require a clean working tree unless --allow-dirty.
 * Warns when local branch count exceeds max_active_branches_guidance.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const jsonMode = process.argv.includes('--json');
const allowDirty = process.argv.includes('--allow-dirty');

const __filename = fileURLToPath(import.meta.url);
const SCRIPT_DIR = dirname(__filename);
const REPO_ROOT = resolve(SCRIPT_DIR, '..');

function findHubRoot() {
  if (process.env.BLUEFLY_WORKSPACE_ROOT) {
    return resolve(process.env.BLUEFLY_WORKSPACE_ROOT);
  }
  let d = REPO_ROOT;
  for (let i = 0; i < 12; i++) {
    const wt = join(d, 'worktrees');
    const ai = join(d, 'ai.json');
    if (existsSync(wt) && existsSync(ai)) {
      return d;
    }
    const parent = dirname(d);
    if (parent === d) break;
    d = parent;
  }
  return REPO_ROOT;
}

const hubRoot = findHubRoot();
const aiPath = join(hubRoot, 'ai.json');

const results = { pass: [], warn: [], fail: [] };
const pass = (m) => results.pass.push(m);
const warn = (m) => results.warn.push(m);
const fail = (m) => results.fail.push(m);

let dg = { monitored_repos: [], max_active_branches_guidance: 5 };
try {
  const ai = JSON.parse(readFileSync(aiPath, 'utf8'));
  if (ai.delivery_gate && typeof ai.delivery_gate === 'object') {
    dg = { ...dg, ...ai.delivery_gate };
  }
  pass(`loaded delivery_gate from ${aiPath}`);
} catch (e) {
  warn(`no hub ai.json at ${aiPath} (${e.message}); using empty monitored_repos`);
}

const repos = Array.isArray(dg.monitored_repos) ? dg.monitored_repos : [];
const maxBranches = Number(dg.max_active_branches_guidance) || 5;

if (repos.length === 0) {
  pass('delivery_gate.monitored_repos empty — nothing to enforce');
} else {
  for (const rel of repos) {
    if (typeof rel !== 'string' || !rel.trim()) continue;
    const abs = resolve(hubRoot, rel);
    const gitDir = join(abs, '.git');
    if (!existsSync(abs)) {
      warn(`monitored repo path missing (skip): ${rel}`);
      continue;
    }
    if (!existsSync(gitDir)) {
      warn(`not a git checkout (skip): ${rel}`);
      continue;
    }

    let dirty = '';
    try {
      dirty = execFileSync('git', ['-C', abs, 'status', '--porcelain'], {
        encoding: 'utf8',
      }).trim();
    } catch (e) {
      fail(`git status failed for ${rel}: ${e.message}`);
      continue;
    }

    if (dirty && !allowDirty) {
      const lines = dirty.split('\n').length;
      fail(`uncommitted changes in ${rel} (${lines} line(s) in git status --porcelain)`);
    } else if (dirty && allowDirty) {
      warn(`dirty tree allowed (--allow-dirty): ${rel}`);
    } else {
      pass(`clean working tree: ${rel}`);
    }

    let branchLines = [];
    try {
      const out = execFileSync('git', ['-C', abs, 'branch', '-a'], {
        encoding: 'utf8',
      }).trim();
      branchLines = out ? out.split('\n').filter(Boolean) : [];
    } catch {
      /* optional */
    }
    if (branchLines.length > maxBranches) {
      warn(
        `branch count ${branchLines.length} exceeds guidance ${maxBranches} for ${rel}`,
      );
    }
  }
}

if (jsonMode) {
  console.log(JSON.stringify({ ...results, ok: results.fail.length === 0 }, null, 2));
} else {
  console.log('\nDelivery gate');
  for (const m of results.fail) console.log(`  [FAIL] ${m}`);
  for (const m of results.warn) console.log(`  [WARN] ${m}`);
  for (const m of results.pass) console.log(`  [ OK ] ${m}`);
  console.log('');
}

process.exit(results.fail.length > 0 ? 1 : 0);
