#!/usr/bin/env node
/**
 * Workspace Health Validator
 *
 * Reads ai.json + OWNERSHIP.md metadata and validates:
 * 1. Every declared service has a bare repo
 * 2. No stale worktrees (unpushed or orphaned)
 * 3. Package.json in services uses shared packages (DRY check)
 * 4. No active worktrees on main branch
 * 5. Required root files (AGENTS.md, OWNERSHIP.md, ai.json, llms.txt, CLAUDE.md, README.md)
 * 6. ai.json consistency
 * 7. dependency_standards + validate-deps.mjs present
 * 8. Per-project canonical layout (validate-project-layout.mjs)
 * 9. OSSA three-layer (validate-three-layer.mjs: workspace_semantics, spec docs, optional ossa workspace validate)
 *
 * Usage: node .agents-workspace/validate.mjs [--json]
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { loadWorkspaceAi } from './load-workspace-ai.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const BARE = join(ROOT, '__BARE_REPOS');
const WORKTREES = join(ROOT, 'worktrees');
const flags = new Set(process.argv.slice(2));
const jsonOutput = flags.has('--json');

const results = { pass: [], fail: [], warn: [] };

function pass(msg) { results.pass.push(msg); }
function fail(msg) { results.fail.push(msg); }
function warn(msg) { results.warn.push(msg); }

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf-8', timeout: 5000 }).trim();
  } catch {
    return null;
  }
}

// ─── 1. Load ai.json ────────────────────────────────────────────────────────

let aiConfig;
try {
  aiConfig = loadWorkspaceAi(ROOT);
  pass('ai.json loaded (merged with context_authority_path when present)');
} catch (e) {
  fail(`ai.json missing or invalid: ${e.message}`);
  report();
  process.exit(1);
}

// ─── 2. Validate declared services have bare repos ──────────────────────────

for (const [name, svc] of Object.entries(aiConfig.services || {})) {
  if (!svc.repo) continue;

  const candidates = [
    join(BARE, `${svc.repo}.git`),
    join(BARE, `blueflyio/${svc.repo}.git`),
  ];

  const found = candidates.some(p => existsSync(p));
  if (found) {
    pass(`${name}: bare repo exists`);
  } else {
    fail(`${name}: bare repo NOT FOUND (expected ${svc.repo}.git)`);
  }
}

// ─── 3. Check worktree health ───────────────────────────────────────────────

if (existsSync(WORKTREES)) {
  const projects = readdirSync(WORKTREES).filter(d => {
    const p = join(WORKTREES, d);
    return statSync(p).isDirectory() && !d.startsWith('.');
  });

  for (const project of projects) {
    const projectDir = join(WORKTREES, project);
    const branches = readdirSync(projectDir).filter(d => {
      const p = join(projectDir, d);
      return statSync(p).isDirectory() && !d.startsWith('.');
    });

    for (const branch of branches) {
      const wtDir = join(projectDir, branch);
      if (!existsSync(join(wtDir, '.git'))) {
        // Skip subdirectories of worktrees (e.g. config/, src/, tests/ in Drupal modules)
        // Only actual worktree roots have a .git file
        continue;
      }

      // Uncommitted changes
      const status = git(['status', '--porcelain'], wtDir);
      if (status) {
        warn(`${project}/${branch}: ${status.split('\n').length} uncommitted files`);
      }

      // Prohibited branch
      const currentBranch = git(['branch', '--show-current'], wtDir);
      if (currentBranch === 'main' || currentBranch === 'master') {
        fail(`${project}/${branch}: worktree on PROHIBITED branch '${currentBranch}'`);
      }

      // Unpushed commits
      const upstream = git(['rev-parse', '--abbrev-ref', '@{u}'], wtDir);
      if (!upstream) {
        warn(`${project}/${branch}: no upstream configured — cannot check for unpushed commits`);
      } else {
        const unpushed = git(['log', '@{u}..HEAD', '--oneline'], wtDir);
        if (unpushed) {
          fail(`${project}/${branch}: ${unpushed.split('\n').length} UNPUSHED commits`);
        }
      }
    }
  }
}

// ─── 4. DRY check: delegate to canonical primitive ──────────────────────────

if (existsSync(join(ROOT, '.agents-workspace', 'check-dry.mjs'))) {
  try {
    const sub = spawnSync('node', [join(ROOT, '.agents-workspace', 'check-dry.mjs'), '--json'], {
      encoding: 'utf-8',
      cwd: ROOT,
      maxBuffer: 2 * 1024 * 1024,
    });
    if (sub.error) throw sub.error;
    const out = sub.stdout && sub.stdout.trim();
    if (!out) throw new Error(sub.stderr || 'no output');

    const dryResult = JSON.parse(out);
    for (const message of dryResult.pass || []) pass(`DRY: ${message}`);
    for (const message of dryResult.warn || []) warn(`DRY: ${message}`);
    for (const message of dryResult.fail || []) fail(`DRY: ${message}`);
    pass(`DRY: scanned ${dryResult.scanned_projects?.length || 0} project(s)`);
  } catch (error) {
    fail(`DRY primitive execution failed: ${error.message}`);
  }
} else {
  fail('check-dry.mjs MISSING — cannot enforce DRY audit');
}

// ─── 5. Required root files ─────────────────────────────────────────────────

for (const f of ['AGENTS.md', 'OWNERSHIP.md', 'ai.json', 'llms.txt', 'CLAUDE.md', 'README.md']) {
  if (existsSync(join(ROOT, f))) {
    pass(`${f} exists`);
  } else {
    fail(`${f} MISSING from workspace root`);
  }
}

// ─── 6. ai.json consistency ─────────────────────────────────────────────────

if (aiConfig.cedar_policies?.repo === 'agent-platform/services/compliance-engine') {
  warn('ai.json: cedar_policies.repo should be cedar-policies, not compliance-engine (OWNERSHIP.md rule)');
}

const neverPublic = new Set(aiConfig.access_policy?.never_public || []);
const internalOnly = new Set(aiConfig.access_policy?.internal_only || []);
for (const np of neverPublic) {
  if (!internalOnly.has(np)) {
    warn(`ai.json: ${np} is never_public but not in internal_only`);
  }
}

// ─── 7. Dependency standards presence ────────────────────────────────────────

if (aiConfig.dependency_standards) {
  pass('ai.json has dependency_standards section');

  const required = aiConfig.dependency_standards.required || {};
  const requiredCount = Object.keys(required).length;
  if (requiredCount > 0) {
    pass(`dependency_standards declares ${requiredCount} required package versions`);
  } else {
    warn('dependency_standards.required is empty — no canonical versions declared');
  }

  const prohibited = aiConfig.dependency_standards.prohibited || [];
  if (prohibited.length > 0) {
    pass(`dependency_standards declares ${prohibited.length} prohibited packages`);
  }

  if (existsSync(join(ROOT, '.agents-workspace', 'validate-deps.mjs'))) {
    pass('validate-deps.mjs exists (dependency compliance validator)');
  } else {
    fail('validate-deps.mjs MISSING — run dependency compliance checks manually');
  }
} else {
  fail('ai.json MISSING dependency_standards section — dependency governance not configured');
}

// ─── 8. Project layout (canonical per OWNERSHIP.md) ───────────────────────────

if (existsSync(join(ROOT, '.agents-workspace', 'validate-project-layout.mjs'))) {
  try {
    const sub = spawnSync('node', [join(ROOT, '.agents-workspace', 'validate-project-layout.mjs'), '--json'], { encoding: 'utf-8', cwd: ROOT, maxBuffer: 2 * 1024 * 1024 });
    if (sub.error) throw sub.error;
    const out = sub.stdout && sub.stdout.trim();
    if (!out) throw new Error(sub.stderr || 'no output');
    const layoutResult = JSON.parse(out);
    if (layoutResult?.projects?.length) {
      const failed = layoutResult.projects.filter((p) => !p.ok);
      for (const p of failed) {
        const missing = [...(p.missingDirs || []), ...(p.missingFiles || [])];
        fail(`project layout ${p.name}: missing ${missing.join(', ')}`);
      }
      if (failed.length === 0) pass('all worktree projects have canonical layout');
    }
  } catch (e) {
    warn('validate-project-layout.mjs failed or not runnable: ' + (e.message || e));
  }
}

// ─── 9. OSSA three-layer (workspace_semantics, spec docs) ─────────────────────

if (existsSync(join(ROOT, '.agents-workspace', 'validate-three-layer.mjs'))) {
  try {
    const sub = spawnSync('node', [join(ROOT, '.agents-workspace', 'validate-three-layer.mjs'), '--json'], { encoding: 'utf-8', cwd: ROOT, maxBuffer: 512 * 1024 });
    if (sub.error) throw sub.error;
    const out = sub.stdout && sub.stdout.trim();
    if (out) {
      const threeLayer = JSON.parse(out);
      for (const f of threeLayer.fail || []) fail(f);
      for (const w of threeLayer.warn || []) warn(w);
      if ((threeLayer.pass || []).length > 0 && (threeLayer.fail || []).length === 0) pass('OSSA three-layer checks passed');
    }
  } catch (e) {
    warn('validate-three-layer.mjs failed or not runnable: ' + (e.message || e));
  }
}

// ─── Report ──────────────────────────────────────────────────────────────────

function report() {
  if (jsonOutput) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  Workspace Health Report  (${new Date().toISOString().slice(0, 10)})`);
  console.log(`${'═'.repeat(60)}\n`);

  if (results.fail.length) {
    console.log(`  FAILURES (${results.fail.length}):`);
    for (const f of results.fail) console.log(`    [FAIL] ${f}`);
    console.log('');
  }

  if (results.warn.length) {
    console.log(`  WARNINGS (${results.warn.length}):`);
    for (const w of results.warn) console.log(`    [WARN] ${w}`);
    console.log('');
  }

  console.log(`  PASSED (${results.pass.length}):`);
  for (const p of results.pass) console.log(`    [ OK ] ${p}`);

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`  ${results.pass.length} passed, ${results.warn.length} warnings, ${results.fail.length} failures`);
  console.log(`${'─'.repeat(60)}\n`);

  if (results.fail.length > 0) process.exitCode = 1;
}

report();
