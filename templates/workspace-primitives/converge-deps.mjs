#!/usr/bin/env node
/**
 * Dependency Convergence Tool
 *
 * Reads drift from ai.json → dependency_standards, then for each drifted service:
 * 1. Creates a worktree from the bare repo (or reuses existing)
 * 2. Runs npm install with canonical versions
 * 3. Commits with conventional commit
 * 4. Pushes
 *
 * Usage:
 *   node .agents-workspace/converge-deps.mjs --dry-run     # Preview only
 *   node .agents-workspace/converge-deps.mjs               # Execute convergence
 *   node .agents-workspace/converge-deps.mjs <service>     # Single service
 *   node .agents-workspace/converge-deps.mjs --report      # Show current drift
 *
 * Reads: ai.json → dependency_standards
 * Scans: __BARE_REPOS/agent-platform/services/*.git + tools/*.git + apps/*.git
 */

import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { isOlderThan } from './lib/semver.mjs';
import { findBareRepos } from './lib/repos.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const BARE = join(ROOT, '__BARE_REPOS');
const WORKTREES = join(ROOT, 'worktrees');
const AI_JSON = join(ROOT, 'ai.json');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const reportOnly = args.includes('--report');
const filterService = args.find(a => !a.startsWith('--')) || null;

// ─── Load standards ────────────────────────────────────────────────────────

let aiConfig;
try {
  aiConfig = JSON.parse(readFileSync(AI_JSON, 'utf-8'));
} catch (e) {
  console.error(`FATAL: ai.json missing or invalid: ${e.message}`);
  process.exit(1);
}
const standards = aiConfig.dependency_standards;
if (!standards) {
  console.error('FATAL: ai.json missing dependency_standards');
  process.exit(2);
}

const required = { ...standards.required };
for (const [k, v] of Object.entries(standards.ai_stack || {})) {
  if (!k.startsWith('_')) required[k] = v;
}
const deprecated = standards.deprecated || {};
const excludedRepos = new Set(standards.excluded_repos || []);

function gitShow(bareDir, path) {
  try {
    return execFileSync('git', ['show', `HEAD:${path}`], { cwd: bareDir, encoding: 'utf-8', timeout: 5000 }).trim();
  } catch { return null; }
}

function getDefaultBranch(bareDir) {
  try {
    const ref = execFileSync('git', ['symbolic-ref', 'HEAD'], { cwd: bareDir, encoding: 'utf-8', timeout: 3000 }).trim();
    return ref.replace('refs/heads/', '');
  } catch { return 'release/v0.1.x'; }
}

// ─── Analyze drift ─────────────────────────────────────────────────────────

const repos = findBareRepos(BARE, excludedRepos);
const driftReport = [];

for (const repo of repos) {
  if (filterService && repo.name !== filterService) continue;

  const raw = gitShow(repo.bareDir, 'package.json');
  if (!raw) continue;

  let pkg;
  try { pkg = JSON.parse(raw); } catch { continue; }

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const upgrades = [];
  const removals = [];

  for (const [pkgName, targetVer] of Object.entries(required)) {
    const current = allDeps[pkgName];
    if (!current) continue;
    if (isOlderThan(current, targetVer)) {
      upgrades.push({ pkg: pkgName, from: current, to: targetVer });
    }
  }

  for (const dep of Object.keys(allDeps)) {
    if (deprecated[dep]) {
      removals.push({ pkg: dep, reason: deprecated[dep] });
    }
  }

  if (upgrades.length > 0 || removals.length > 0) {
    const branch = getDefaultBranch(repo.bareDir);
    driftReport.push({ ...repo, upgrades, removals, branch, totalDeps: Object.keys(allDeps).length });
  }
}

// ─── Report / dry-run ──────────────────────────────────────────────────────

if (reportOnly || dryRun) {
  console.log(`\n${'═'.repeat(64)}`);
  console.log(`  Dependency Convergence ${dryRun ? '(DRY RUN)' : 'Report'}`);
  console.log(`${'═'.repeat(64)}\n`);

  if (driftReport.length === 0) {
    console.log('  All services compliant. Nothing to converge.');
    process.exit(0);
  }

  for (const svc of driftReport) {
    console.log(`  ${svc.name} (branch: ${svc.branch}, ${svc.totalDeps} deps)`);
    for (const u of svc.upgrades) {
      console.log(`    ↑ ${u.pkg}: ${u.from} → ${u.to}`);
    }
    for (const r of svc.removals) {
      console.log(`    ✗ REMOVE ${r.pkg}: ${r.reason}`);
    }
    console.log('');
  }

  console.log(`  ${driftReport.length} services need convergence`);
  console.log(`  ${driftReport.reduce((s, d) => s + d.upgrades.length, 0)} upgrades`);
  console.log(`  ${driftReport.reduce((s, d) => s + d.removals.length, 0)} removals\n`);

  if (dryRun) {
    console.log('  Run without --dry-run to execute.\n');
  }
  process.exit(0);
}

// ─── Execute convergence ───────────────────────────────────────────────────

console.log(`\n${'═'.repeat(64)}`);
console.log(`  Executing Dependency Convergence`);
console.log(`${'═'.repeat(64)}\n`);

let successCount = 0;
let failCount = 0;

for (const svc of driftReport) {
  console.log(`\n  ── ${svc.name} ──`);

  const wtName = 'deps-converge';
  const wtDir = join(WORKTREES, svc.name, wtName);

  try {
    if (!existsSync(wtDir)) {
      const parentDir = join(WORKTREES, svc.name);
      if (!existsSync(parentDir)) mkdirSync(parentDir, { recursive: true });

      console.log(`    Creating worktree on ${svc.branch}...`);
      execFileSync('git', ['worktree', 'add', wtDir, svc.branch], {
        cwd: svc.bareDir,
        encoding: 'utf-8',
        timeout: 15000,
      });
    } else {
      console.log(`    Reusing existing worktree...`);
    }

    // Run upgrades via execFileSync (no shell injection)
    if (svc.upgrades.length > 0) {
      const installArgs = ['install', '--save'];
      for (const u of svc.upgrades) {
        installArgs.push(`${u.pkg}@${u.to.replace('^', '')}`);
      }
      console.log(`    npm ${installArgs.join(' ')}`);
      execFileSync('npm', installArgs, {
        cwd: wtDir,
        encoding: 'utf-8',
        timeout: 120000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    }

    // Stage, commit, push
    const stageFiles = ['package.json'];
    if (existsSync(join(wtDir, 'package-lock.json'))) stageFiles.push('package-lock.json');
    execFileSync('git', ['add', ...stageFiles], { cwd: wtDir, timeout: 5000 });

    const commitMsg = svc.upgrades.map(u => `${u.pkg}@${u.to}`).join(', ');
    try {
      execFileSync('git', ['commit', '-m', `chore(deps): converge ${commitMsg}`], {
        cwd: wtDir,
        encoding: 'utf-8',
        timeout: 10000,
      });
      console.log(`    Committed.`);
    } catch (e) {
      if (e.stderr?.includes('nothing to commit') || e.stdout?.includes('nothing to commit')) {
        console.log(`    Already up to date.`);
        successCount++;
        continue;
      }
      throw e;
    }

    execFileSync('git', ['push'], { cwd: wtDir, encoding: 'utf-8', timeout: 30000 });
    console.log(`    Pushed.`);
    successCount++;

  } catch (e) {
    console.error(`    FAILED: ${e.message?.split('\n')[0] || e}`);
    failCount++;
  }
}

console.log(`\n${'─'.repeat(64)}`);
console.log(`  ${successCount} converged, ${failCount} failed`);
console.log(`${'─'.repeat(64)}\n`);

process.exitCode = failCount > 0 ? 1 : 0;
