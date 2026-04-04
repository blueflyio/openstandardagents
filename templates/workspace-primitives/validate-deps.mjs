#!/usr/bin/env node
/**
 * Dependency Compliance Validator
 *
 * Reads ai.json dependency_standards and checks every service's package.json
 * against the canonical versions. Reports drift, deprecated packages, and
 * prohibited dependencies.
 *
 * Usage:
 *   node .agents-workspace/validate-deps.mjs [--json] [--fix-report]
 *
 * --json        Machine-readable output
 * --fix-report  Emit per-service npm commands to converge on canonical versions
 */

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { meetsFloor } from './lib/semver.mjs';
import { findBareRepos } from './lib/repos.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const BARE = join(ROOT, '__BARE_REPOS');
const AI_JSON = join(ROOT, 'ai.json');

const flags = new Set(process.argv.slice(2));
const jsonOutput = flags.has('--json');
const fixReport = flags.has('--fix-report');

// ─── Load ai.json ──────────────────────────────────────────────────────────

let aiConfig;
try {
  aiConfig = JSON.parse(readFileSync(AI_JSON, 'utf-8'));
} catch (e) {
  console.error(`FATAL: ai.json missing or invalid: ${e.message}`);
  process.exit(1);
}

const standards = aiConfig.dependency_standards;
if (!standards) {
  console.error('FATAL: ai.json missing dependency_standards section');
  process.exit(1);
}

const required = standards.required || {};
const deprecated = standards.deprecated || {};
const prohibited = new Set(standards.prohibited || []);
const aiStack = standards.ai_stack || {};

// Merge ai_stack into required (minus _note keys)
const allRequired = { ...required };
for (const [k, v] of Object.entries(aiStack)) {
  if (!k.startsWith('_')) allRequired[k] = v;
}

// ─── Resolve service bare repos ────────────────────────────────────────────

function gitShow(bareDir, path) {
  try {
    return execFileSync('git', ['show', `HEAD:${path}`], {
      cwd: bareDir,
      encoding: 'utf-8',
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
}

// ─── Main ──────────────────────────────────────────────────────────────────

const results = { services: {}, summary: { compliant: 0, drifted: 0, prohibited_found: 0, deprecated_found: 0 } };
const fixCommands = {};

const excludedRepos = new Set(standards.excluded_repos || []);
const repos = findBareRepos(BARE, excludedRepos);

for (const { name, bareDir } of repos) {
  const raw = gitShow(bareDir, 'package.json');
  if (!raw) continue;

  let pkg;
  try {
    pkg = JSON.parse(raw);
  } catch {
    continue;
  }

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const svcResult = { drift: [], prohibited: [], deprecated: [], missing: [], ok: [] };
  const fixes = [];

  // Check required packages
  for (const [pkgName, canonicalVersion] of Object.entries(allRequired)) {
    const current = allDeps[pkgName];
    if (!current) continue; // Not all services need all packages

    if (meetsFloor(current, canonicalVersion)) {
      svcResult.ok.push({ package: pkgName, version: current });
    } else {
      svcResult.drift.push({ package: pkgName, current, canonical: canonicalVersion });
      fixes.push(`npm install ${pkgName}@"${canonicalVersion}"`);
    }
  }

  // Check for prohibited packages
  for (const dep of Object.keys(allDeps)) {
    if (prohibited.has(dep)) {
      svcResult.prohibited.push({ package: dep, version: allDeps[dep] });
      fixes.push(`npm uninstall ${dep}`);
    }
  }

  // Check for deprecated packages
  for (const dep of Object.keys(allDeps)) {
    if (deprecated[dep]) {
      svcResult.deprecated.push({ package: dep, version: allDeps[dep], reason: deprecated[dep] });
      fixes.push(`# DEPRECATED ${dep}: ${deprecated[dep]}`);
    }
  }

  results.services[name] = svcResult;

  if (svcResult.drift.length === 0 && svcResult.prohibited.length === 0 && svcResult.deprecated.length === 0) {
    results.summary.compliant++;
  } else {
    results.summary.drifted++;
    results.summary.prohibited_found += svcResult.prohibited.length;
    results.summary.deprecated_found += svcResult.deprecated.length;
  }

  if (fixes.length > 0) {
    fixCommands[name] = fixes;
  }
}

// ─── Output ────────────────────────────────────────────────────────────────

if (jsonOutput) {
  const output = { results, fixCommands: fixReport ? fixCommands : undefined };
  console.log(JSON.stringify(output, null, 2));
  process.exit(results.summary.drifted > 0 ? 1 : 0);
}

// Human-readable output
console.log(`\n${'═'.repeat(64)}`);
console.log(`  Dependency Compliance Report  (${new Date().toISOString().slice(0, 10)})`);
console.log(`  Source of truth: ai.json → dependency_standards`);
console.log(`${'═'.repeat(64)}\n`);

for (const [name, svc] of Object.entries(results.services)) {
  const hasIssues = svc.drift.length + svc.prohibited.length + svc.deprecated.length > 0;
  if (!hasIssues && !fixReport) continue;

  const status = hasIssues ? 'DRIFT' : 'OK';
  console.log(`  [${status}] ${name}`);

  for (const d of svc.drift) {
    console.log(`    version drift: ${d.package}  ${d.current} → ${d.canonical}`);
  }
  for (const p of svc.prohibited) {
    console.log(`    PROHIBITED:    ${p.package}@${p.version}`);
  }
  for (const d of svc.deprecated) {
    console.log(`    deprecated:    ${d.package}@${d.version} — ${d.reason}`);
  }
  console.log('');
}

console.log(`${'─'.repeat(64)}`);
console.log(`  ${repos.length} services scanned`);
console.log(`  ${results.summary.compliant} compliant, ${results.summary.drifted} drifted`);
console.log(`  ${results.summary.prohibited_found} prohibited deps, ${results.summary.deprecated_found} deprecated deps`);
console.log(`${'─'.repeat(64)}\n`);

if (fixReport && Object.keys(fixCommands).length > 0) {
  console.log(`${'═'.repeat(64)}`);
  console.log(`  Fix Commands (run in each service worktree)`);
  console.log(`${'═'.repeat(64)}\n`);

  for (const [name, cmds] of Object.entries(fixCommands)) {
    console.log(`  # ${name}`);
    for (const cmd of cmds) {
      console.log(`  ${cmd}`);
    }
    console.log('');
  }
}

process.exitCode = results.summary.drifted > 0 ? 1 : 0;
