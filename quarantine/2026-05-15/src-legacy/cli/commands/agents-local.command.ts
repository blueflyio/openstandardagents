/**
 * Local .agents/ folder management commands
 * Manages the flat agent structure: .agents/<name>/manifest.ossa.yaml
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import type { OssaAgent } from '../../types/index.js';
import { getApiVersion } from '../../utils/version.js';
import {
  AGENTS_DIR,
  WORKSPACE_DIR,
  LEGACY_MANIFEST_NAME,
  MANIFEST_NAME,
  REGISTRY_NAME,
} from '../../utils/constants.js';
import { execFileNoThrow } from '../../utils/execFileNoThrow.js';
import { safeParseYAML, safeStringifyYAML } from '../../utils/yaml-parser.js';

function resolveManifestPath(agentDir: string): string | null {
  const canonicalPath = path.join(agentDir, MANIFEST_NAME);
  if (fs.existsSync(canonicalPath)) {
    return canonicalPath;
  }

  const legacyPath = path.join(agentDir, LEGACY_MANIFEST_NAME);
  if (fs.existsSync(legacyPath)) {
    return legacyPath;
  }

  return null;
}

/**
 * Initialize .agents/ structure in current project
 */
const initCommand = new Command('init')
  .description(
    'Initialize .agents/ and .agents-workspace/ in current directory'
  )
  .option(
    '--ephemeral-workspace',
    'Append .agents-workspace ignore rules to .gitignore (legacy behavior)',
    false
  )
  .action((options: { ephemeralWorkspace?: boolean }) => {
    const agentsDir = path.resolve(AGENTS_DIR);
    const workspaceDir = path.resolve(WORKSPACE_DIR);

    if (fs.existsSync(agentsDir)) {
      console.log(chalk.yellow(`${AGENTS_DIR}/ already exists`));
    } else {
      fs.mkdirSync(agentsDir, { recursive: true });
      fs.writeFileSync(
        path.join(agentsDir, '.gitkeep'),
        `# .agents/ - Agent definitions (version controlled)
#
# Structure:
#   registry.yaml                     - Auto-generated agent index
#   <agent-name>/manifest.ossa.yaml   - OSSA manifest (one per agent)
#   _shared/                          - Cross-agent resources (optional)
`
      );
      console.log(chalk.green(`Created ${AGENTS_DIR}/`));
    }

    if (fs.existsSync(workspaceDir)) {
      console.log(chalk.yellow(`${WORKSPACE_DIR}/ already exists`));
    } else {
      fs.mkdirSync(workspaceDir, { recursive: true });
      fs.writeFileSync(
        path.join(workspaceDir, '.gitkeep'),
        `# .agents-workspace/ - Ephemeral runtime data (gitignored except this file)\n# exports/   - ossa export output\n# state/     - Runtime sessions, checkpoints\n# logs/      - Execution logs\n`
      );
      console.log(chalk.green(`Created ${WORKSPACE_DIR}/`));
    }

    if (options.ephemeralWorkspace) {
      const gitignorePath = path.resolve('.gitignore');
      if (fs.existsSync(gitignorePath)) {
        const content = fs.readFileSync(gitignorePath, 'utf-8');
        if (!content.includes('.agents-workspace')) {
          fs.appendFileSync(
            gitignorePath,
            '\n# Agent workspace (ephemeral)\n.agents-workspace/\n!.agents-workspace/.gitkeep\n'
          );
          console.log(chalk.green('Added .agents-workspace/ to .gitignore'));
        }
      }
    }

    console.log(
      chalk.green('\nReady. Add agents with: ossa agents-local add <name>')
    );
    process.exit(0);
  });

/**
 * Add a new agent to .agents/
 */
const addCommand = new Command('add')
  .argument('<name>', 'Agent name (kebab-case)')
  .option('--role <role>', 'Agent role/system prompt')
  .option('--provider <provider>', 'LLM provider', 'anthropic')
  .option('--model <model>', 'LLM model', 'claude-sonnet-4-5-20250929')
  .option('--kind <kind>', 'Agent kind (worker, specialist, orchestrator)')
  .description('Create a new agent in .agents/<name>/')
  .action(
    (
      name: string,
      options: {
        role?: string;
        provider?: string;
        model?: string;
        kind?: string;
      }
    ) => {
      const agentsDir = path.resolve(AGENTS_DIR);
      if (!fs.existsSync(agentsDir)) {
        console.error(
          chalk.red('No .agents/ directory. Run: ossa agents-local init')
        );
        process.exit(1);
      }

      // Validate name is kebab-case
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) {
        console.error(
          chalk.red('Agent name must be kebab-case (e.g., code-reviewer)')
        );
        process.exit(1);
      }

      const agentDir = path.join(agentsDir, name);
      if (fs.existsSync(agentDir)) {
        console.error(
          chalk.red(`Agent ${name} already exists at ${agentDir}/`)
        );
        process.exit(1);
      }

      fs.mkdirSync(agentDir, { recursive: true });

      const manifest: OssaAgent = {
        apiVersion: getApiVersion(),
        kind: 'Agent',
        metadata: {
          name,
          version: '1.0.0',
          description: `${name} agent`,
          ...(options.kind ? { agentKind: options.kind as any } : {}),
          labels: {
            category: 'general',
          },
        },
        spec: {
          role: options.role || `You are the ${name} agent.`,
          llm: {
            provider: options.provider || 'anthropic',
            model: options.model || 'claude-sonnet-4-5-20250929',
            temperature: 0.7,
            maxTokens: 4096,
          },
          tools: [],
        },
      };

      fs.writeFileSync(
        path.join(agentDir, MANIFEST_NAME),
        safeStringifyYAML(manifest)
      );

      console.log(
        chalk.green(`Created ${AGENTS_DIR}/${name}/${MANIFEST_NAME}`)
      );
      console.log(
        chalk.gray(`\nEdit the manifest, then run: ossa agents-local sync`)
      );
      process.exit(0);
    }
  );

/**
 * Rebuild registry.yaml from filesystem
 */
const syncCommand = new Command('sync')
  .description('Rebuild registry.yaml from .agents/ filesystem')
  .option('-t, --target <path>', 'Target directory to sync against')
  .option('--dry-run', 'Show what would be changed without writing')
  .option('--additive', 'Only add missing items, do not overwrite')
  .option('--backup', 'Create a backup before syncing')
  .option('--json', 'Output results as JSON')
  .option('--policy-only', 'Only apply policy blocks')
  .action((options: any) => {
    const targetBase = options.target ? path.resolve(options.target) : process.cwd();
    const agentsDir = path.resolve(targetBase, AGENTS_DIR);
    if (!fs.existsSync(agentsDir)) {
      console.error(
        chalk.red(`No .agents/ directory found at ${targetBase}. Run: ossa agents-local init`)
      );
      process.exit(1);
    }

    const entries = fs.readdirSync(agentsDir, { withFileTypes: true });
    const agents: Array<{
      name: string;
      manifest: string;
      kind?: string;
      labels?: Record<string, string>;
    }> = [];

    for (const entry of entries) {
      if (
        !entry.isDirectory() ||
        entry.name.startsWith('.') ||
        entry.name.startsWith('_')
      ) {
        continue;
      }

      const agentDir = path.join(agentsDir, entry.name);
      const manifestPath = resolveManifestPath(agentDir);
      if (!manifestPath) {
        console.log(
          chalk.yellow(
            `Skipping ${entry.name}/ (no ${MANIFEST_NAME} or ${LEGACY_MANIFEST_NAME})`
          )
        );
        continue;
      }

      try {
        const content = fs.readFileSync(manifestPath, 'utf-8');
        const manifest = safeParseYAML<OssaAgent>(content);
        const manifestFileName = path.basename(manifestPath);

        agents.push({
          name: manifest.metadata?.name || entry.name,
          manifest: `${entry.name}/${manifestFileName}`,
          kind: (manifest.metadata as any)?.agentKind,
          labels: manifest.metadata?.labels as Record<string, string>,
        });
      } catch (err) {
        console.log(chalk.yellow(`Skipping ${entry.name}/ (invalid YAML)`));
      }
    }

    agents.sort((a, b) => a.name.localeCompare(b.name));

    const registry = {
      '# Auto-generated by': 'ossa agents sync',
      '# Do not edit manually': '',
      version: '1.0',
      agents: agents.map((a) => ({
        name: a.name,
        manifest: a.manifest,
        ...(a.kind ? { kind: a.kind } : {}),
        ...(a.labels && Object.keys(a.labels).length > 0
          ? { labels: a.labels }
          : {}),
      })),
    };

    // Write clean YAML without the comment hack
    const yamlContent = `# Auto-generated by: ossa agents sync\n# Do not edit manually\nversion: "1.0"\nagents:\n${agents
      .map((a) => {
        let entry = `  - name: ${a.name}\n    manifest: ${a.manifest}`;
        if (a.kind) entry += `\n    kind: ${a.kind}`;
        if (a.labels && Object.keys(a.labels).length > 0) {
          const labelsStr = Object.entries(a.labels)
            .map(([k, v]) => `${k}: ${v}`)
            .join(', ');
          entry += `\n    labels: { ${labelsStr} }`;
        }
        return entry;
      })
      .join('\n\n')}\n`;

    fs.writeFileSync(path.join(agentsDir, REGISTRY_NAME), yamlContent);

    console.log(
      chalk.green(
        `Synced ${agents.length} agent(s) to ${AGENTS_DIR}/${REGISTRY_NAME}`
      )
    );
    agents.forEach((a) => {
      console.log(chalk.gray(`  ${a.name}${a.kind ? ` (${a.kind})` : ''}`));
    });
    process.exit(0);
  });

/**
 * List agents from local .agents/ directory
 */
const localListCommand = new Command('local')
  .description('List agents from local .agents/ directory')
  .option('--kind <kind>', 'Filter by agent kind')
  .option('--category <category>', 'Filter by category label')
  .option('--json', 'Output as JSON')
  .action((options: { kind?: string; category?: string; json?: boolean }) => {
    const agentsDir = path.resolve(AGENTS_DIR);
    if (!fs.existsSync(agentsDir)) {
      console.error(
        chalk.red('No .agents/ directory. Run: ossa agents-local init')
      );
      process.exit(1);
    }

    const registryPath = path.join(agentsDir, REGISTRY_NAME);
    let agents: Array<{
      name: string;
      manifest: string;
      kind?: string;
      labels?: Record<string, string>;
    }> = [];

    if (fs.existsSync(registryPath)) {
      const content = fs.readFileSync(registryPath, 'utf-8');
      const registry = safeParseYAML<{ agents?: typeof agents }>(content);
      agents = registry?.agents || [];
    } else {
      // Fallback: scan filesystem
      const entries = fs.readdirSync(agentsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          !entry.isDirectory() ||
          entry.name.startsWith('.') ||
          entry.name.startsWith('_')
        )
          continue;
        const manifestPath = resolveManifestPath(path.join(agentsDir, entry.name));
        if (manifestPath) {
          try {
            const manifest = safeParseYAML<OssaAgent>(
              fs.readFileSync(manifestPath, 'utf-8')
            );
            const manifestFileName = path.basename(manifestPath);
            agents.push({
              name: manifest.metadata?.name || entry.name,
              manifest: `${entry.name}/${manifestFileName}`,
              kind: (manifest.metadata as any)?.agentKind,
              labels: manifest.metadata?.labels as Record<string, string>,
            });
          } catch {
            /* skip invalid */
          }
        }
      }
    }

    // Apply filters
    if (options.kind) {
      agents = agents.filter((a) => a.kind === options.kind);
    }
    if (options.category) {
      agents = agents.filter((a) => a.labels?.category === options.category);
    }

    if (options.json) {
      console.log(JSON.stringify(agents, null, 2));
      process.exit(0);
    }

    if (agents.length === 0) {
      console.log(chalk.yellow('No agents found'));
      process.exit(0);
    }

    console.log(chalk.bold(`\n${agents.length} agent(s) in ${AGENTS_DIR}/\n`));
    for (const agent of agents) {
      const kindBadge = agent.kind ? chalk.cyan(` [${agent.kind}]`) : '';
      const category = agent.labels?.category
        ? chalk.gray(` (${agent.labels.category})`)
        : '';
      console.log(`  ${chalk.white(agent.name)}${kindBadge}${category}`);
      console.log(chalk.gray(`    ${agent.manifest}`));
    }
    console.log('');
    process.exit(0);
  });

/**
 * Export a specific agent from .agents/
 */
const exportAgentCommand = new Command('export-agent')
  .argument('<name>', 'Agent name from .agents/')
  .requiredOption('-p, --platform <platform>', 'Target platform')
  .option('-o, --output <dir>', 'Output directory')
  .description('Export an agent from .agents/ to a platform')
  .action(
    async (name: string, options: { platform: string; output?: string }) => {
      const manifestPath = resolveManifestPath(path.resolve(AGENTS_DIR, name));
      if (!manifestPath) {
        console.error(
          chalk.red(
            `Agent not found: ${AGENTS_DIR}/${name}/${MANIFEST_NAME} or ${AGENTS_DIR}/${name}/${LEGACY_MANIFEST_NAME}`
          )
        );
        process.exit(1);
      }

      const outputDir =
        options.output ||
        `.agents-workspace/exports/${name}-${options.platform}`;

      // Delegate to the existing export command
      console.log(chalk.blue(`Exporting ${name} to ${options.platform}...`));
      const result = await execFileNoThrow(
        'node',
        [
          path.resolve('dist/cli/index.js'),
          'export',
          manifestPath,
          '-p',
          options.platform,
          '-o',
          outputDir,
          '--verbose',
        ],
        { cwd: process.cwd() }
      );
      if (result.status !== 0) {
        if (result.stdout) {
          process.stdout.write(result.stdout);
        }
        if (result.stderr) {
          process.stderr.write(result.stderr);
        }
        process.exit(1);
      }
      process.exit(0);
    }
  );

/**
 * Agents local command group
 */
export const agentsLocalCommandGroup = new Command('agents-local').description(
  'Manage local .agents/ folder structure'
);

agentsLocalCommandGroup.addCommand(initCommand);
agentsLocalCommandGroup.addCommand(addCommand);
agentsLocalCommandGroup.addCommand(syncCommand);
agentsLocalCommandGroup.addCommand(localListCommand);
agentsLocalCommandGroup.addCommand(exportAgentCommand);
