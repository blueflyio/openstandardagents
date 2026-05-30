/**
 * OSSA Init Command
 *
 * Default: Create .agents/ directory structure with required subdirectories.
 * --manifest: Legacy interactive manifest wizard (creates agent.ossa.json).
 * --dry-run: Show what would be created without writing to disk.
 * --json: Machine-readable JSON output.
 *
 * Phase 3 enforcement: `ossa init` MUST create the canonical .agents/ layout.
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import path from 'path';
import readline from 'readline';
import * as yaml from 'yaml';
import {
  getInitDefaults,
  getRequiredAgentsDirs,
  getDefaultOutputDir,
} from '../../config/defaults.js';
import { IdCardService } from '../../services/id-card.service.js';
import { IdentityService } from '../../services/identity/identity.service.js';
import type { OssaAgent } from '../../types/index.js';
import { getApiVersion } from '../../utils/version.js';
import { dryRunInit } from '../../validation/structure-validator.js';
import { outputJSON } from '../utils/index.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createReadlineInterface() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

function question(
  rl: readline.Interface,
  query: string
): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

// ---------------------------------------------------------------------------
// Main init command
// ---------------------------------------------------------------------------

export const initCommand = new Command('init')
  .argument('[name]', 'Agent or project name')
  .option(
    '-o, --output <path>',
    'Output directory (default: .agents)',
    getDefaultOutputDir()
  )
  .option('-y, --yes', 'Use defaults without prompting')
  .option('--manifest', 'Create a single agent.ossa.json manifest (legacy wizard)')
  .option('--interactive', 'Use enhanced interactive wizard (requires --manifest)')
  .option(
    '--use-case <type>',
    'Specify use case (code-review, documentation, etc.)'
  )
  .option('--dry-run', 'Show what would be created without writing to disk')
  .option('--json', 'Machine-readable JSON output')
  .option('-f, --force', 'Overwrite existing structure')
  .description(
    'Initialize .agents/ directory structure (default) or create a manifest (--manifest)'
  )
  .action(
    async (
      name?: string,
      options?: {
        output?: string;
        yes?: boolean;
        manifest?: boolean;
        interactive?: boolean;
        useCase?: string;
        dryRun?: boolean;
        json?: boolean;
        force?: boolean;
      }
    ) => {
      try {
        if (options?.manifest) {
          // Legacy path: create a single agent.ossa.json
          await runManifestWizard(name, options);
        } else {
          // Default path: create .agents/ directory structure
          await runStructureInit(name, options);
        }
      } catch (error) {
        if (options?.json) {
          outputJSON({
            success: false,
            error: error instanceof Error ? error.message : String(error),
          });
        } else {
          console.error(
            chalk.red('Error:'),
            error instanceof Error ? error.message : String(error)
          );
        }
        process.exit(1);
      }
    }
  );

// ---------------------------------------------------------------------------
// Default: Create .agents/ directory structure
// ---------------------------------------------------------------------------

async function runStructureInit(
  name?: string,
  options?: {
    output?: string;
    yes?: boolean;
    dryRun?: boolean;
    json?: boolean;
    force?: boolean;
  }
): Promise<void> {
  const cwd = process.cwd();
  const agentsDir = path.resolve(cwd, options?.output || getDefaultOutputDir());
  const projectName = name || path.basename(cwd);

  // Dry-run mode: compute and report what would change
  if (options?.dryRun) {
    const changes = dryRunInit(cwd);

    if (options.json) {
      outputJSON({
        command: 'init',
        mode: 'dry-run',
        agentsDir: path.relative(cwd, agentsDir),
        changes,
        summary: {
          create: changes.filter((c) => c.action === 'create').length,
          skip: changes.filter((c) => c.action === 'skip').length,
        },
      });
    } else {
      console.log(chalk.blue('Dry run: ossa init'));
      console.log(chalk.gray(`  Target: ${path.relative(cwd, agentsDir)}/`));
      console.log('');
      for (const change of changes) {
        const icon =
          change.action === 'create'
            ? chalk.green('+')
            : chalk.gray('·');
        const label =
          change.action === 'create'
            ? chalk.green(change.path)
            : chalk.gray(change.path);
        console.log(`  ${icon} ${label}  ${chalk.gray(change.reason)}`);
      }
      console.log('');
      const creates = changes.filter((c) => c.action === 'create').length;
      const skips = changes.filter((c) => c.action === 'skip').length;
      console.log(
        chalk.gray(`  ${creates} to create, ${skips} already exist`)
      );
    }
    process.exit(0);
  }

  // Check existing
  if (fs.existsSync(agentsDir) && !options?.force) {
    const dirName = path.relative(cwd, agentsDir);
    if (options?.json) {
      outputJSON({
        success: false,
        error: `${dirName}/ already exists. Use --force to overwrite.`,
      });
    } else {
      console.log(chalk.yellow(`⚠ ${dirName}/ already exists`));
      console.log(chalk.gray('  Use --force to re-initialize'));
    }
    process.exit(1);
  }

  // Create directory structure
  const requiredDirs = getRequiredAgentsDirs();

  if (!options?.json) {
    console.log(chalk.blue(`Initializing ${path.relative(cwd, agentsDir)}/...`));
  }

  // Create each required subdirectory
  for (const dir of requiredDirs) {
    const dirPath = path.join(agentsDir, dir);
    fs.mkdirSync(dirPath, { recursive: true });
    if (!options?.json) {
      console.log(chalk.gray(`  Created ${dir}/`));
    }
  }

  // Create registry.yaml
  const registryPath = path.join(agentsDir, 'registry.yaml');
  if (!fs.existsSync(registryPath)) {
    const registryContent = yaml.stringify({
      apiVersion: 'ossa.dev/v1',
      kind: 'AgentRegistry',
      metadata: {
        name: projectName,
        version: '1.0.0',
      },
      agents: [],
    });
    fs.writeFileSync(
      registryPath,
      `# OSSA Local Agent Registry\n# Auto-generated by ossa init\n\n${registryContent}`
    );
    if (!options?.json) {
      console.log(chalk.gray('  Created registry.yaml'));
    }
  }

  // Create README.md
  const readmePath = path.join(agentsDir, 'README.md');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      `# .agents

Project-level OSSA agents for ${projectName}.

## Structure

\`\`\`
.agents/
├── agents/          # Agent manifests (*.ossa.yaml)
├── workflows/       # Multi-agent workflow definitions
├── rules/           # Governance rules and policies
├── tooling/         # Tool configurations and MCP server specs
├── context/         # Shared context and conventions
├── registry.yaml    # Local agent registry
└── README.md
\`\`\`

## Commands

- Add an agent: \`ossa agents-local add <agent-name>\`
- Validate structure: \`ossa validate --structure .\`
- Rebuild registry: \`ossa agents-local sync\`
- Discover agents: \`ossa workspace discover\`
`
    );
    if (!options?.json) {
      console.log(chalk.gray('  Created README.md'));
    }
  }

  // Create placeholder files in each subdirectory
  const placeholders: Record<string, string> = {
    'agents/.gitkeep': '',
    'workflows/.gitkeep': '',
    'rules/.gitkeep': '',
    'tooling/.gitkeep': '',
    'context/.gitkeep': '',
  };

  for (const [relPath, content] of Object.entries(placeholders)) {
    const fullPath = path.join(agentsDir, relPath);
    if (!fs.existsSync(fullPath)) {
      fs.writeFileSync(fullPath, content);
    }
  }

  // JSON output
  if (options?.json) {
    outputJSON({
      success: true,
      command: 'init',
      agentsDir: path.relative(cwd, agentsDir),
      directories: requiredDirs,
      files: ['registry.yaml', 'README.md'],
    });
  } else {
    console.log('');
    console.log(chalk.green('✓ .agents/ structure initialized'));
    console.log('');
    console.log(chalk.blue('Next steps:'));
    console.log(
      chalk.gray('  1. ossa agents-local add <agent-name>  — add an agent manifest')
    );
    console.log(
      chalk.gray('  2. ossa validate --structure .         — validate the structure')
    );
    console.log(
      chalk.gray('  3. ossa workspace init                 — set up workspace governance')
    );
  }

  process.exit(0);
}

// ---------------------------------------------------------------------------
// Legacy: Interactive manifest wizard (--manifest)
// ---------------------------------------------------------------------------

async function runManifestWizard(
  name?: string,
  options?: {
    output?: string;
    yes?: boolean;
    json?: boolean;
  }
): Promise<void> {
  const rl = createReadlineInterface();

  try {
    const outputPath = options?.output
      ? // If user passed -o with --manifest, use it as-is
        options.output.endsWith('.json') || options.output.endsWith('.yaml')
          ? options.output
          : path.join(options.output, 'agent.ossa.json')
      : 'agent.ossa.json';
    const useDefaults = options?.yes || false;

    const initDefaults = getInitDefaults();
    let agentName = name;
    let agentDisplayName: string;
    let description: string;
    let version = initDefaults.defaultVersion;
    let role: string;
    let llmProvider = initDefaults.defaultLLMProvider;
    let llmModel =
      initDefaults.defaultLLMModels[
        initDefaults.defaultLLMProvider as keyof typeof initDefaults.defaultLLMModels
      ] || initDefaults.defaultLLMModels.openai;
    let platforms: string[] = [];

    if (!useDefaults) {
      if (!agentName) {
        agentName = await question(
          rl,
          chalk.blue('Agent ID (DNS-1123 format): ')
        );
      }
      agentDisplayName =
        (await question(rl, chalk.blue('Agent Display Name: '))) || agentName;
      description = (await question(rl, chalk.blue('Description: '))) || '';
      version =
        (await question(rl, chalk.blue('Version (default: 1.0.0): '))) ||
        '1.0.0';
      role =
        (await question(rl, chalk.blue('Agent Role/System Prompt: '))) || '';
      llmProvider =
        (await question(
          rl,
          chalk.blue(
            `LLM Provider (openai/anthropic/google, default: ${initDefaults.defaultLLMProvider}): `
          )
        )) || initDefaults.defaultLLMProvider;
      const defaultModelForProvider =
        initDefaults.defaultLLMModels[
          llmProvider as keyof typeof initDefaults.defaultLLMModels
        ] || initDefaults.defaultLLMModels.openai;
      llmModel =
        (await question(
          rl,
          chalk.blue(`LLM Model (default: ${defaultModelForProvider}): `)
        )) || defaultModelForProvider;

      const platformsInput =
        (await question(
          rl,
          chalk.blue(
            'Target Platforms (comma-separated: cursor,openai,crewai,langchain,etc): '
          )
        )) || '';
      platforms = platformsInput
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
    } else {
      agentName = agentName || 'agent-smith';
      agentDisplayName = agentName;
      description = initDefaults.defaultDescription;
      role = 'You are a helpful AI agent.';
      platforms = initDefaults.defaultPlatforms;
    }

    // 1. Generate core NIST identity payload
    const agentDir = path.dirname(path.resolve(outputPath));
    const identity = IdentityService.provisionIdentityForAgent(agentDir);

    const manifest: OssaAgent = {
      apiVersion: getApiVersion(),
      kind: 'Agent',
      metadata: {
        name: agentName,
        version: version,
        description:
          description || `${agentDisplayName} - OSSA-compliant agent`,
        identity: {
          publicKey: identity.publicKey,
          algorithm: identity.algorithm,
        },
      },
      spec: {
        role: role || `You are ${agentDisplayName}. ${description}`,
        llm: {
          provider: llmProvider,
          model: llmModel,
        },
        tools: [],
      },
    };

    if (platforms.length > 0) {
      manifest.extensions = {};
      if (platforms.includes('cursor')) {
        manifest.extensions.cursor = {
          enabled: true,
          agent_type: 'composer',
        };
      }
      if (platforms.includes('openai')) {
        manifest.extensions.openai_agents = { enabled: true };
      }
      if (platforms.includes('crewai')) {
        manifest.extensions.crewai = {
          enabled: true,
          agent_type: 'worker',
        };
      }
      if (platforms.includes('langchain')) {
        manifest.extensions.langchain = { enabled: true };
      }
      if (platforms.includes('langflow')) {
        manifest.extensions.langflow = { enabled: true };
      }
      if (platforms.includes('anthropic')) {
        manifest.extensions.anthropic = { enabled: true };
      }
      if (platforms.includes('vercel')) {
        manifest.extensions.vercel_ai = { enabled: true };
      }
      if (platforms.includes('llamaindex')) {
        manifest.extensions.llamaindex = { enabled: true };
      }
      if (platforms.includes('langgraph')) {
        manifest.extensions.langgraph = { enabled: true };
      }
      if (platforms.includes('autogen')) {
        manifest.extensions.autogen = {
          enabled: true,
          agent_type: 'assistant',
        };
      }
    }

    // Auto-append audit entry if manifest has an ID Card
    IdCardService.applyMutation(manifest, {
      action: 'created',
      actor: process.env.USER || 'ossa-cli',
      details: {
        field: 'manifest',
        newValue: agentName,
        reason: 'Agent manifest created via ossa init --manifest',
      },
    });

    fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2));

    if (options?.json) {
      outputJSON({
        success: true,
        command: 'init --manifest',
        outputPath,
        agent: {
          name: agentName,
          version,
          provider: llmProvider,
          model: llmModel,
          platforms,
        },
      });
    } else {
      console.log(
        chalk.green(`✓ Created OSSA agent manifest: ${outputPath}`)
      );
      console.log(chalk.gray(`  Name: ${agentName}`));
      console.log(chalk.gray(`  Version: ${version}`));
      console.log(
        chalk.cyan(
          `  Identity PUB: ${identity.publicKey.substring(0, 64)}...`
        )
      );
      console.log(
        chalk.red(
          `  Private Key securely generated in: ${identity.privateKeyPath}`
        )
      );
      if (platforms.length > 0) {
        console.log(chalk.gray(`  Platforms: ${platforms.join(', ')}`));
      }
    }

    rl.close();
    process.exit(0);
  } catch (error) {
    rl.close();
    throw error;
  }
}
