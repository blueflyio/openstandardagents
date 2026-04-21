#!/usr/bin/env node
/**
 * economics-engine.mjs
 *
 * Builds deterministic execution market evidence from ai.json and the current
 * worktree inventory. Writes the result to .agents-workspace/.economics-cache/.
 *
 * Usage:
 *   node .agents-workspace/economics-engine.mjs
 *   node .agents-workspace/economics-engine.mjs --json
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const AI_JSON = join(ROOT, 'ai.json');
const WORKTREES = join(ROOT, 'worktrees');
const CACHE_DIR = join(ROOT, '.agents-workspace', '.economics-cache');
const CACHE_FILE = join(CACHE_DIR, 'context-market.json');
const jsonOutput = process.argv.includes('--json');

function collectWorktreeContexts() {
  const contexts = [];
  if (!existsSync(WORKTREES)) return contexts;

  const isWorktreeRoot = (dir) => (
    existsSync(join(dir, '.git')) ||
    existsSync(join(dir, 'package.json')) ||
    existsSync(join(dir, 'composer.json')) ||
    existsSync(join(dir, '.agents'))
  );

  for (const project of readdirSync(WORKTREES)) {
    const projectDir = join(WORKTREES, project);
    if (project.startsWith('.') || !statSync(projectDir).isDirectory()) continue;

    if (isWorktreeRoot(projectDir)) {
      contexts.push({
        project,
        branch: project,
        path: relative(ROOT, projectDir),
        hasPackageJson: existsSync(join(projectDir, 'package.json')),
        hasAgentsDir: existsSync(join(projectDir, '.agents')),
      });
      continue;
    }

    for (const branch of readdirSync(projectDir)) {
      const branchDir = join(projectDir, branch);
      if (branch.startsWith('.') || !statSync(branchDir).isDirectory()) continue;
      if (!isWorktreeRoot(branchDir)) continue;

      contexts.push({
        project,
        branch,
        path: relative(ROOT, branchDir),
        hasPackageJson: existsSync(join(branchDir, 'package.json')),
        hasAgentsDir: existsSync(join(branchDir, '.agents')),
      });
    }
  }

  return contexts;
}

let ai;
try {
  ai = JSON.parse(readFileSync(AI_JSON, 'utf8'));
} catch (error) {
  console.error(`economics-engine: could not read ai.json: ${error.message}`);
  process.exit(2);
}

const economics = ai.execution_semantics?.economics;
if (!economics?.default_profile || !economics?.profiles?.[economics.default_profile]) {
  console.error('economics-engine: execution_semantics.economics.default_profile is not valid');
  process.exit(2);
}

const defaultProfile = economics.default_profile;
const defaultProfileConfig = economics.profiles[defaultProfile];
const contexts = collectWorktreeContexts();

mkdirSync(CACHE_DIR, { recursive: true });

const market = {
  platform: ai.metadata?.name || 'bluefly-agent-platform',
  catalog_updated: ai.metadata?.updated || null,
  generated_at: new Date().toISOString(),
  default_profile: {
    name: defaultProfile,
    ...defaultProfileConfig,
    unit: economics.unit,
  },
  gkg: ai.services?.gkg ? {
    url: ai.services.gkg.url,
    mcp: ai.services.gkg.mcp,
    tools: ai.services.gkg.tools || [],
  } : null,
  workspace_semantics: {
    purpose: ai.workspace_semantics?.purpose || null,
    allowed_contents: ai.workspace_semantics?.allowed_contents || [],
    min_dirs: ai.workspace_semantics?.min_dirs || [],
  },
  control_primitives_run_order: ai.control_primitives?.run_order || [],
  contexts: contexts.map((context) => ({
    id: `workspace://${context.project}/${context.branch}`,
    project: context.project,
    branch: context.branch,
    path: context.path,
    execution_profile: defaultProfile,
    cost_ceiling: defaultProfileConfig.cost_ceiling,
    latency_target_ms: defaultProfileConfig.latency_target_ms,
    has_package_json: context.hasPackageJson,
    has_agents_dir: context.hasAgentsDir,
  })),
};

writeFileSync(CACHE_FILE, `${JSON.stringify(market, null, 2)}\n`);

if (jsonOutput) {
  console.log(JSON.stringify({
    ok: true,
    platform: market.platform,
    catalog_updated: market.catalog_updated,
    cache_file: relative(ROOT, CACHE_FILE),
    default_profile: market.default_profile,
    contexts_indexed: market.contexts.length,
    sample_contexts: market.contexts.slice(0, 5),
    run_order_size: market.control_primitives_run_order.length,
    gkg_url: market.gkg?.url || null,
  }, null, 2));
  process.exit(0);
}

console.log(`Execution market written to ${relative(ROOT, CACHE_FILE)}`);
console.log(`Default profile: ${defaultProfile}`);
console.log(`Contexts indexed: ${market.contexts.length}`);
