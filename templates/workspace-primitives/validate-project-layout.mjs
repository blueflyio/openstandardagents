#!/usr/bin/env node
/**
 * Canonical Project Layout Validator
 *
 * Checks each worktree project root for required files and folders per OWNERSHIP.md
 * "Canonical Project Layout (Required Files and Folders)".
 *
 * Required folders: .agents/, docs/, src/ (src/ optional for Drupal/static/config-only)
 * Required files: README.md, LICENSE or LICENSE.txt, AGENTS.md, llms.txt, ai.json, CLAUDE.md
 * Optional: CONTRIBUTING.md, SECURITY.md, SECURITY.txt, CHANGELOG.md, .cursorrules
 *
 * Usage: node .agents-workspace/validate-project-layout.mjs [--json] [path]
 *   path: optional path to a single project root (default: scan all worktrees)
 */

import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const WORKTREES = join(ROOT, 'worktrees');

const args = process.argv.slice(2).filter(a => a !== '--json');
const jsonOutput = process.argv.includes('--json');
const singlePath = args.length > 0 && !args[0].startsWith('--') ? args[0] : null;

const REQUIRED_DIRS = ['.agents', 'docs'];
const REQUIRED_FILES = ['README.md', 'AGENTS.md', 'llms.txt', 'ai.json', 'CLAUDE.md'];
const LICENSE_ALTERNATIVES = ['LICENSE', 'LICENSE.txt'];
const OPTIONAL_FILES = ['CONTRIBUTING.md', 'SECURITY.md', 'SECURITY.txt', 'CHANGELOG.md', '.cursorrules'];
const SRC_OPTIONAL_FOR = ['drupal', 'demo_agent', 'demo_agent_marketplace', 'drupal_fleet', 'drupal-audit', 'openstandardagents.org', 'gitlab_components'];

function isDrupalOrStaticProject(projectPath) {
  const name = projectPath.split(/[/\\]/).filter(Boolean).pop() || '';
  return SRC_OPTIONAL_FOR.some(p => name.toLowerCase().includes(p.toLowerCase())) ||
    (existsSync(join(projectPath, 'composer.json')) && existsSync(join(projectPath, 'web')));
}

function getProjectRoots() {
  if (singlePath) {
    const abs = resolve(process.cwd(), singlePath);
    if (!existsSync(abs)) return [];
    return [abs];
  }
  if (!existsSync(WORKTREES)) return [];
  const out = [];
  for (const project of readdirSync(WORKTREES)) {
    if (project.startsWith('.')) continue;
    const projectDir = join(WORKTREES, project);
    if (!statSync(projectDir).isDirectory()) continue;
    for (const branch of readdirSync(projectDir)) {
      if (branch.startsWith('.')) continue;
      const wtDir = join(projectDir, branch);
      if (!statSync(wtDir).isDirectory()) continue;
      if (!existsSync(join(wtDir, '.git'))) continue;
      out.push(wtDir);
    }
  }
  return out;
}

function validateProject(dir) {
  const name = relative(ROOT, dir).replace(/^worktrees[\\/]/, '');
  const missingDirs = [];
  const missingFiles = [];
  const warnings = [];

  for (const d of REQUIRED_DIRS) {
    if (!existsSync(join(dir, d))) missingDirs.push(d);
  }

  const hasLicense = LICENSE_ALTERNATIVES.some(f => existsSync(join(dir, f)));
  if (!hasLicense) missingFiles.push('LICENSE or LICENSE.txt');

  for (const f of REQUIRED_FILES) {
    if (!existsSync(join(dir, f))) missingFiles.push(f);
  }

  const needsSrc = !isDrupalOrStaticProject(dir);
  if (needsSrc && !existsSync(join(dir, 'src'))) {
    warnings.push('src/ missing (expected for non-Drupal project)');
  }

  const optionalMissing = OPTIONAL_FILES.filter(f => !existsSync(join(dir, f)));
  if (optionalMissing.length === OPTIONAL_FILES.length) {
    warnings.push('No optional files (CONTRIBUTING, SECURITY, CHANGELOG, .cursorrules)');
  }

  return {
    name,
    path: dir,
    ok: missingDirs.length === 0 && missingFiles.length === 0,
    missingDirs,
    missingFiles,
    warnings,
  };
}

const roots = getProjectRoots();
const results = roots.map(validateProject);

if (jsonOutput) {
  console.log(JSON.stringify({ projects: results }, null, 2));
  process.exit(results.some(r => !r.ok) ? 1 : 0);
}

console.log('\n' + '='.repeat(60));
console.log('  Canonical Project Layout (OWNERSHIP.md)');
console.log('='.repeat(60) + '\n');

let failed = 0;
for (const r of results) {
  const status = r.ok ? '[ OK ]' : '[FAIL]';
  console.log(`${status} ${r.name}`);
  if (r.missingDirs.length) console.log('     Missing dirs: ' + r.missingDirs.join(', '));
  if (r.missingFiles.length) console.log('     Missing files: ' + r.missingFiles.join(', '));
  for (const w of r.warnings) console.log('     Warn: ' + w);
  if (!r.ok) failed++;
}
console.log('\n' + '-'.repeat(60));
console.log(`  ${results.length} projects, ${failed} with missing required layout`);
console.log('-'.repeat(60) + '\n');

process.exit(failed > 0 ? 1 : 0);
