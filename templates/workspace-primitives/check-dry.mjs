#!/usr/bin/env node
/**
 * check-dry.mjs
 *
 * Workspace DRY enforcement. Uses ai.json as the authority for the GKG endpoint
 * and scans local projects for known shared-package reimplementations.
 *
 * Usage:
 *   node .agents-workspace/check-dry.mjs
 *   node .agents-workspace/check-dry.mjs --json
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { loadWorkspaceAi } from './load-workspace-ai.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const AI_JSON = join(ROOT, 'ai.json');
const jsonOutput = process.argv.includes('--json');

const results = { pass: [], warn: [], fail: [], scanned_projects: [] };

function pass(message) { results.pass.push(message); }
function warn(message) { results.warn.push(message); }
function fail(message) { results.fail.push(message); }

function outputAndExit() {
  if (jsonOutput) {
    console.log(JSON.stringify({
      ...results,
      ok: results.fail.length === 0,
    }, null, 2));
  } else {
    console.log('\nDRY Audit');
    console.log('='.repeat(24));
    if (results.fail.length) {
      console.log('\nFAIL');
      for (const message of results.fail) console.log(`  - ${message}`);
    }
    if (results.warn.length) {
      console.log('\nWARN');
      for (const message of results.warn) console.log(`  - ${message}`);
    }
    if (results.pass.length) {
      console.log('\nPASS');
      for (const message of results.pass) console.log(`  - ${message}`);
    }
    console.log(`\nScanned projects: ${results.scanned_projects.length}`);
    console.log(`Summary: ${results.pass.length} pass | ${results.warn.length} warn | ${results.fail.length} fail\n`);
  }

  process.exit(results.fail.length ? 1 : 0);
}

function collectPackageProjects(baseDir, maxDepth = 3) {
  const projects = [];

  function walk(currentDir, depth) {
    if (depth > maxDepth || !existsSync(currentDir)) return;

    const entries = readdirSync(currentDir, { withFileTypes: true });
    const hasPackageJson = entries.some((entry) => entry.isFile() && entry.name === 'package.json');
    if (hasPackageJson) {
      projects.push(currentDir);
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
      walk(join(currentDir, entry.name), depth + 1);
    }
  }

  walk(baseDir, 0);
  return projects;
}

let ai;
try {
  ai = loadWorkspaceAi(ROOT);
  pass('ai.json loaded for DRY audit (merged with context_authority_path when present)');
} catch (error) {
  fail(`ai.json missing or invalid: ${error.message}`);
  outputAndExit();
}

const gkg = ai?.services?.gkg;
if (!gkg?.url || !gkg?.mcp) {
  fail('ai.json services.gkg must declare both url and mcp for DRY enforcement');
} else {
  pass(`GKG declared at ${gkg.url}`);
}

const requiredGkgTools = [
  'search_codebase_definitions',
  'get_references',
  'import_usage',
  'repo_map',
  'read_definitions',
];

for (const tool of requiredGkgTools) {
  if (gkg?.tools?.includes(tool)) {
    pass(`GKG capability declared: ${tool}`);
  } else {
    fail(`ai.json services.gkg.tools missing ${tool}`);
  }
}

const dryPatterns = [
  {
    file: 'src/tracing.ts',
    sharedPackage: '@bluefly/agent-tracer',
    excludeMatch: /agent-tracer/,
  },
  {
    file: 'src/infrastructure/telemetry/otel-setup.ts',
    sharedPackage: '@bluefly/agent-tracer',
    excludeMatch: /agent-tracer/,
  },
  {
    file: 'src/infrastructure/telemetry/phoenix-tracer.ts',
    sharedPackage: '@bluefly/agent-tracer',
    excludeMatch: /agent-tracer/,
  },
  {
    file: 'src/stubs/PhoenixTracer.stub.ts',
    sharedPackage: '@bluefly/agent-tracer',
    excludeMatch: /agent-tracer/,
  },
];

const projectRoots = [
  join(ROOT, 'WORKING_DEMOs'),
  join(ROOT, 'worktrees'),
];

const scanned = new Set();

for (const baseDir of projectRoots) {
  for (const projectDir of collectPackageProjects(baseDir)) {
    if (scanned.has(projectDir)) continue;
    scanned.add(projectDir);
    results.scanned_projects.push(relative(ROOT, projectDir));

    let pkg;
    try {
      pkg = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8'));
    } catch (error) {
      warn(`${relative(ROOT, projectDir)}: package.json unreadable (${error.message})`);
      continue;
    }

    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
      ...(pkg.optionalDependencies || {}),
    };

    for (const pattern of dryPatterns) {
      const implementationPath = join(projectDir, pattern.file);
      if (!existsSync(implementationPath)) continue;
      if (pattern.excludeMatch?.test(projectDir)) continue;

      const relPath = relative(ROOT, implementationPath);
      if (!allDeps[pattern.sharedPackage]) {
        fail(`${relPath}: local implementation exists but ${pattern.sharedPackage} is not declared`);
      } else {
        warn(`${relPath}: local implementation overlaps with declared shared package ${pattern.sharedPackage}`);
      }
    }
  }
}

if (!results.scanned_projects.length) {
  warn('No package projects found under WORKING_DEMOs/ or worktrees/');
}

if (!results.fail.length && !results.warn.length) {
  pass('No local duplicate implementation drift detected in scanned projects');
}

outputAndExit();
