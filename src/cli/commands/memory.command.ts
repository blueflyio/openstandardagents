/**
 * Memory Command
 * Manages hierarchical memory tiers for OSSA agents.
 *
 * Tiers (workspace > project > session):
 *   workspace/ — cross-project, long-lived facts
 *   project/   — repo-scoped context
 *   session/   — ephemeral, single-run state
 */

import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { Command } from 'commander';
import { ManifestRepository } from '../../repositories/manifest.repository.js';
import type { OssaAgent } from '../../types/index.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MEMORY_TIERS = ['workspace', 'project', 'session'] as const;
type MemoryTier = (typeof MEMORY_TIERS)[number];

const AGENTS_DIR = '.agents/agents';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Resolve the memory root for a named agent.
 * Returns  .agents/agents/<name>/memory  relative to cwd (or provided root).
 */
function agentMemoryRoot(agentName: string, workspaceRoot: string): string {
  return path.join(workspaceRoot, AGENTS_DIR, agentName, 'memory');
}

/**
 * Return the full path for a given tier under an agent's memory root.
 */
function tierPath(memRoot: string, tier: MemoryTier): string {
  return path.join(memRoot, tier);
}

const INDEX_FILENAME = 'manifest-index.json';

type MemoryIndexPayload = {
  agentName: string;
  indexedAt: string;
  manifestPath: string;
  metadata: {
    name?: string;
    version?: string;
    description?: string;
  };
  skills: string[];
  capabilities: unknown[];
  tools: Array<Record<string, unknown>>;
};

function writeJsonFile(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
}

function buildMemoryIndex(
  agentName: string,
  manifestPath: string,
  manifest: OssaAgent
): MemoryIndexPayload {
  const meta = manifest.metadata;
  const legacy = manifest.agent;
  const spec = manifest.spec;

  const tools: Array<Record<string, unknown>> = [];
  if (spec?.tools?.length) {
    for (const t of spec.tools) {
      tools.push({
        type: t.type,
        name: t.name,
        description: t.description,
        capabilityId: t.capabilityId,
      });
    }
  }
  if (legacy?.tools?.length) {
    for (const t of legacy.tools) {
      if (typeof t === 'string') {
        tools.push({ name: t, type: 'string' });
      } else if (t && typeof t === 'object') {
        tools.push(t as Record<string, unknown>);
      }
    }
  }

  const capabilities: unknown[] = [];
  if (spec?.capabilities?.length) {
    capabilities.push(...spec.capabilities);
  }
  if (legacy?.capabilities?.length) {
    capabilities.push(...legacy.capabilities);
  }

  const skills = [...(manifest.skills ?? [])];

  return {
    agentName,
    indexedAt: new Date().toISOString(),
    manifestPath,
    metadata: {
      name: meta?.name ?? legacy?.name,
      version: meta?.version ?? legacy?.version,
      description: meta?.description ?? legacy?.description,
    },
    skills,
    capabilities,
    tools,
  };
}

function listTierMemoryFiles(tierDir: string): string[] {
  if (!fs.existsSync(tierDir)) {
    return [];
  }
  return fs
    .readdirSync(tierDir)
    .filter((f) => {
      const lower = f.toLowerCase();
      return lower.endsWith('.json') || lower.endsWith('.yaml') || lower.endsWith('.yml');
    })
    .map((f) => path.join(tierDir, f));
}

function fileContainsQuery(filePath: string, qLower: string): boolean {
  const raw = fs.readFileSync(filePath, 'utf-8');
  if (raw.toLowerCase().includes(qLower)) {
    return true;
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      return objectValuesContain(obj, qLower);
    } catch {
      return false;
    }
  }
  return false;
}

function objectValuesContain(obj: unknown, qLower: string): boolean {
  if (obj === null || obj === undefined) {
    return false;
  }
  if (typeof obj === 'string') {
    return obj.toLowerCase().includes(qLower);
  }
  if (typeof obj === 'number' || typeof obj === 'boolean') {
    return String(obj).toLowerCase().includes(qLower);
  }
  if (Array.isArray(obj)) {
    return obj.some((item) => objectValuesContain(item, qLower));
  }
  if (typeof obj === 'object') {
    return Object.values(obj as Record<string, unknown>).some((v) =>
      objectValuesContain(v, qLower)
    );
  }
  return false;
}

function resolveManifestIndexHit(
  indexPath: string,
  qLower: string
): string | null {
  if (!fs.existsSync(indexPath)) {
    return null;
  }
  try {
    const idx = JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as MemoryIndexPayload;
    const hay = [
      idx.metadata?.name,
      idx.metadata?.version,
      idx.metadata?.description,
      ...idx.skills,
      ...idx.tools.map((t) => String(t.name ?? t.type ?? '')),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (hay.includes(qLower)) {
      return `manifest metadata/skills/tools match (see ${INDEX_FILENAME})`;
    }
  } catch {
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Subcommand: init
// ---------------------------------------------------------------------------

const memoryInitCommand = new Command('init')
  .description(
    'Initialize memory tier directories for an agent (.agents/agents/<name>/memory/{workspace,project,session}/)'
  )
  .argument('<agent-name>', 'Name of the OSSA agent')
  .option(
    '-w, --workspace-root <path>',
    'Workspace root directory',
    process.cwd()
  )
  .action(async (agentName: string, options: { workspaceRoot: string }) => {
    const root = path.resolve(options.workspaceRoot);
    const memRoot = agentMemoryRoot(agentName, root);

    console.log(chalk.blue(`Initializing memory tiers for agent: ${agentName}`));
    console.log(chalk.gray(`  Memory root: ${memRoot}\n`));

    for (const tier of MEMORY_TIERS) {
      const dir = tierPath(memRoot, tier);
      fs.mkdirSync(dir, { recursive: true });
      console.log(chalk.green(`  ✓ ${tier}/`));
    }

    console.log('');
    console.log(
      chalk.cyan(
        `Memory initialized. Use 'ossa memory index ${agentName}' to populate workspace/ tier.`
      )
    );
  });

// ---------------------------------------------------------------------------
// Subcommand: index
// ---------------------------------------------------------------------------

const memoryIndexCommand = new Command('index')
  .description(
    'Index agent files into the memory hierarchy (reads manifest, catalogs capabilities/tools into memory/workspace/)'
  )
  .argument('<agent-name>', 'Name of the OSSA agent to index')
  .option(
    '-w, --workspace-root <path>',
    'Workspace root directory',
    process.cwd()
  )
  .option(
    '-m, --manifest <path>',
    'Path to agent manifest (defaults to .agents/agents/<name>/<name>.ossa.yaml)'
  )
  .action(
    async (agentName: string, options: { workspaceRoot: string; manifest?: string }) => {
      const root = path.resolve(options.workspaceRoot);
      const memRoot = agentMemoryRoot(agentName, root);
      const workspaceTier = tierPath(memRoot, 'workspace');

      const manifestPath =
        options.manifest ??
        path.join(root, AGENTS_DIR, agentName, `${agentName}.ossa.yaml`);

      console.log(chalk.blue(`Indexing agent: ${agentName}`));
      console.log(chalk.gray(`  Manifest: ${manifestPath}`));
      console.log(chalk.gray(`  Target:   ${workspaceTier}\n`));

      if (!fs.existsSync(manifestPath)) {
        console.error(
          chalk.red(
            `Manifest not found: ${manifestPath}\n` +
              `Run 'ossa memory init ${agentName}' first, then ensure a manifest exists.`
          )
        );
        process.exit(1);
      }

      fs.mkdirSync(workspaceTier, { recursive: true });

      const manifestRepo = new ManifestRepository();
      const manifest = await manifestRepo.load(manifestPath);
      const indexPayload = buildMemoryIndex(agentName, manifestPath, manifest);

      writeJsonFile(path.join(workspaceTier, INDEX_FILENAME), indexPayload);
      writeJsonFile(path.join(workspaceTier, 'capabilities.json'), {
        capabilities: indexPayload.capabilities,
      });
      writeJsonFile(path.join(workspaceTier, 'tools.json'), { tools: indexPayload.tools });
      writeJsonFile(path.join(workspaceTier, 'skills.json'), { skills: indexPayload.skills });

      console.log(chalk.green(`  Wrote ${INDEX_FILENAME}, capabilities.json, tools.json, skills.json`));
      console.log(
        chalk.cyan(
          `  Tools: ${indexPayload.tools.length}  Capabilities: ${indexPayload.capabilities.length}  Skills: ${indexPayload.skills.length}`
        )
      );
    }
  );

// ---------------------------------------------------------------------------
// Subcommand: resolve
// ---------------------------------------------------------------------------

const memoryResolveCommand = new Command('resolve')
  .description(
    'Resolve a memory query across tiers (workspace → project → session, returns first match)'
  )
  .argument('<agent-name>', 'Name of the OSSA agent')
  .argument('<query>', 'Memory key or query string to resolve')
  .option(
    '-w, --workspace-root <path>',
    'Workspace root directory',
    process.cwd()
  )
  .option(
    '--tier <tier>',
    `Restrict search to a specific tier (${MEMORY_TIERS.join('|')})`
  )
  .action(
    async (
      agentName: string,
      query: string,
      options: { workspaceRoot: string; tier?: string }
    ) => {
      const root = path.resolve(options.workspaceRoot);
      const memRoot = agentMemoryRoot(agentName, root);

      const tiersToSearch: MemoryTier[] = options.tier
        ? ([options.tier] as MemoryTier[])
        : [...MEMORY_TIERS]; // workspace first (highest priority)

      console.log(chalk.blue(`Resolving query: "${query}" for agent: ${agentName}`));
      console.log(chalk.gray(`  Tiers: ${tiersToSearch.join(' → ')}\n`));

      const qLower = query.trim().toLowerCase();
      if (!qLower) {
        console.error(chalk.red('Query must be a non-empty string.'));
        process.exit(1);
      }

      let found: { tier: MemoryTier; file: string; detail: string } | null = null;

      for (const tier of tiersToSearch) {
        const dir = tierPath(memRoot, tier);
        if (!fs.existsSync(dir)) {
          console.log(chalk.gray(`  [${tier}] directory not found - skipping`));
          continue;
        }

        const indexHit = resolveManifestIndexHit(path.join(dir, INDEX_FILENAME), qLower);
        if (indexHit) {
          found = { tier, file: path.join(dir, INDEX_FILENAME), detail: indexHit };
          break;
        }

        for (const file of listTierMemoryFiles(dir)) {
          if (fileContainsQuery(file, qLower)) {
            found = { tier, file, detail: 'content match' };
            break;
          }
        }
        if (found) {
          break;
        }
      }

      console.log('');
      if (found) {
        console.log(chalk.green(`Match in tier "${found.tier}":`));
        console.log(chalk.gray(`  File: ${found.file}`));
        console.log(chalk.gray(`  ${found.detail}`));
      } else {
        console.log(chalk.yellow('No match in searched tiers.'));
        process.exitCode = 1;
      }
    }
  );

// ---------------------------------------------------------------------------
// Subcommand: promote
// ---------------------------------------------------------------------------

const memoryPromoteCommand = new Command('promote')
  .description(
    'Promote a session-tier memory entry to project or workspace tier'
  )
  .argument('<agent-name>', 'Name of the OSSA agent')
  .argument('<entry-key>', 'Key of the memory entry to promote')
  .option(
    '-w, --workspace-root <path>',
    'Workspace root directory',
    process.cwd()
  )
  .option(
    '--from <tier>',
    'Source tier to promote from',
    'session' satisfies MemoryTier
  )
  .option(
    '--to <tier>',
    'Destination tier to promote to',
    'project' satisfies MemoryTier
  )
  .action(
    async (
      agentName: string,
      entryKey: string,
      options: { workspaceRoot: string; from: string; to: string }
    ) => {
      const root = path.resolve(options.workspaceRoot);
      const memRoot = agentMemoryRoot(agentName, root);

      const validTiers = new Set<string>(MEMORY_TIERS);
      if (!validTiers.has(options.from)) {
        console.error(
          chalk.red(
            `Invalid --from tier: "${options.from}". Must be one of: ${MEMORY_TIERS.join(', ')}`
          )
        );
        process.exit(1);
      }
      if (!validTiers.has(options.to)) {
        console.error(
          chalk.red(
            `Invalid --to tier: "${options.to}". Must be one of: ${MEMORY_TIERS.join(', ')}`
          )
        );
        process.exit(1);
      }

      const fromDir = tierPath(memRoot, options.from as MemoryTier);
      const toDir = tierPath(memRoot, options.to as MemoryTier);

      console.log(chalk.blue(`Promoting memory entry: "${entryKey}" for agent: ${agentName}`));
      console.log(chalk.gray(`  From: ${fromDir}`));
      console.log(chalk.gray(`  To:   ${toDir}\n`));

      const safeKey = path.basename(entryKey);
      const candidates = [
        path.join(fromDir, safeKey),
        path.join(fromDir, `${safeKey}.json`),
        path.join(fromDir, `${safeKey}.yaml`),
        path.join(fromDir, `${safeKey}.yml`),
      ];
      const source = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
      if (!source) {
        console.error(
          chalk.red(
            `No file found in ${options.from}/ for key "${safeKey}". Tried: ${safeKey}, ${safeKey}.json, .yaml, .yml`
          )
        );
        process.exit(1);
      }

      fs.mkdirSync(toDir, { recursive: true });
      const dest = path.join(toDir, path.basename(source));
      fs.copyFileSync(source, dest);
      fs.unlinkSync(source);

      console.log(chalk.green(`  Moved ${path.basename(source)} -> ${options.to}/`));
    }
  );

// ---------------------------------------------------------------------------
// Root memory command group
// ---------------------------------------------------------------------------

export const memoryCommand = new Command('memory')
  .description(
    'Manage hierarchical memory tiers for OSSA agents (workspace | project | session)'
  )
  .addCommand(memoryInitCommand)
  .addCommand(memoryIndexCommand)
  .addCommand(memoryResolveCommand)
  .addCommand(memoryPromoteCommand);

// ---------------------------------------------------------------------------
// Register helper (matches task spec — also works with .addCommand() pattern)
// ---------------------------------------------------------------------------

/**
 * Register the memory command group on a commander program.
 * Prefer `program.addCommand(memoryCommand)` directly; this helper exists
 * for callers that use a register-function convention.
 */
export function registerMemoryCommand(program: Command): void {
  program.addCommand(memoryCommand);
}
