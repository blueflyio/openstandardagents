/**
 * OSSA Sync Command — Additive Template Merge
 *
 * Ensures .agents/ and .agents-workspace/ directories have all required
 * subdirectories and seed files without overwriting existing content.
 *
 * Phase 3 enforcement: `ossa sync` performs additive-only merge.
 * Never deletes or overwrites existing files. Only creates missing structure.
 *
 * For GitHub PR → GitLab MR sync, use `ossa github-sync`.
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import path from 'path';
import * as yaml from 'yaml';
import {
  getRequiredAgentsDirs,
  getRequiredWorkspaceDirs,
  getDefaultOutputDir,
  getDefaultWorkspaceDir,
  getWorkspaceRegistryPath,
  getWorkspacePolicyPath,
} from '../../config/defaults.js';
import { dryRunSync } from '../../validation/structure-validator.js';
import { outputJSON } from '../utils/index.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SyncAction {
  path: string;
  action: 'create' | 'skip';
  reason: string;
}

// ---------------------------------------------------------------------------
// Main sync command
// ---------------------------------------------------------------------------

export const syncCommand = new Command('sync')
  .description(
    'Additive merge: ensure .agents/ and .agents-workspace/ have required structure without overwriting'
  )
  .option(
    '--target <target>',
    'What to sync: agents, workspace, or both',
    'both'
  )
  .option('--dry-run', 'Show what would be created without writing to disk')
  .option('--json', 'Machine-readable JSON output')
  .action(async (options: { target?: string; dryRun?: boolean; json?: boolean }) => {
    try {
      const cwd = process.cwd();
      const target = options.target || 'both';

      // Dry-run mode
      if (options.dryRun) {
        const changes = dryRunSync(cwd);
        const filtered =
          target === 'both'
            ? changes
            : changes.filter((c) =>
                target === 'agents'
                  ? c.path.startsWith('.agents/')
                  : c.path.startsWith('.agents-workspace/')
              );

        if (options.json) {
          outputJSON({
            command: 'sync',
            mode: 'dry-run',
            target,
            changes: filtered,
            summary: {
              create: filtered.filter((c) => c.action === 'create').length,
              skip: filtered.filter((c) => c.action === 'skip').length,
            },
          });
        } else {
          console.log(chalk.blue(`Dry run: ossa sync --target ${target}`));
          console.log('');
          for (const change of filtered) {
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
          const creates = filtered.filter((c) => c.action === 'create').length;
          console.log(
            chalk.gray(`  ${creates} to create, ${filtered.length - creates} already exist`)
          );
        }
        process.exit(0);
      }

      // Execute sync
      const actions: SyncAction[] = [];

      if (target === 'agents' || target === 'both') {
        const agentsActions = syncAgentsDir(cwd);
        actions.push(...agentsActions);
      }

      if (target === 'workspace' || target === 'both') {
        const workspaceActions = syncWorkspaceDir(cwd);
        actions.push(...workspaceActions);
      }

      // Output results
      const created = actions.filter((a) => a.action === 'create');
      const skipped = actions.filter((a) => a.action === 'skip');

      if (options.json) {
        outputJSON({
          command: 'sync',
          target,
          actions,
          summary: {
            created: created.length,
            skipped: skipped.length,
          },
        });
      } else {
        if (created.length > 0) {
          console.log(chalk.blue('Created:'));
          for (const a of created) {
            console.log(chalk.green(`  + ${a.path}`));
          }
        }
        if (skipped.length > 0 && created.length === 0) {
          console.log(chalk.gray('  All required structure already exists'));
        }
        console.log('');
        console.log(
          chalk.green(
            `✓ Sync complete: ${created.length} created, ${skipped.length} already existed`
          )
        );
      }

      process.exit(0);
    } catch (error) {
      if (options.json) {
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
  });

// ---------------------------------------------------------------------------
// Sync .agents/ structure
// ---------------------------------------------------------------------------

function syncAgentsDir(cwd: string): SyncAction[] {
  const agentsDir = path.join(cwd, getDefaultOutputDir());
  const actions: SyncAction[] = [];

  // Create base dir if missing
  if (!fs.existsSync(agentsDir)) {
    fs.mkdirSync(agentsDir, { recursive: true });
    actions.push({
      path: `${getDefaultOutputDir()}/`,
      action: 'create',
      reason: 'base directory',
    });
  } else {
    actions.push({
      path: `${getDefaultOutputDir()}/`,
      action: 'skip',
      reason: 'already exists',
    });
  }

  // Create required subdirectories
  for (const dir of getRequiredAgentsDirs()) {
    const dirPath = path.join(agentsDir, dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      // Add .gitkeep
      fs.writeFileSync(path.join(dirPath, '.gitkeep'), '');
      actions.push({
        path: `${getDefaultOutputDir()}/${dir}/`,
        action: 'create',
        reason: 'required subdirectory',
      });
    } else {
      actions.push({
        path: `${getDefaultOutputDir()}/${dir}/`,
        action: 'skip',
        reason: 'already exists',
      });
    }
  }

  // Create registry.yaml if missing
  const registryPath = path.join(agentsDir, 'registry.yaml');
  if (!fs.existsSync(registryPath)) {
    const registryContent = yaml.stringify({
      apiVersion: 'ossa.dev/v1',
      kind: 'AgentRegistry',
      metadata: {
        name: path.basename(cwd),
        version: '1.0.0',
      },
      agents: [],
    });
    fs.writeFileSync(
      registryPath,
      `# OSSA Local Agent Registry\n# Auto-generated by ossa sync\n\n${registryContent}`
    );
    actions.push({
      path: `${getDefaultOutputDir()}/registry.yaml`,
      action: 'create',
      reason: 'registry seed file',
    });
  } else {
    actions.push({
      path: `${getDefaultOutputDir()}/registry.yaml`,
      action: 'skip',
      reason: 'already exists',
    });
  }

  return actions;
}

// ---------------------------------------------------------------------------
// Sync .agents-workspace/ structure
// ---------------------------------------------------------------------------

function syncWorkspaceDir(cwd: string): SyncAction[] {
  const workspaceDir = path.join(cwd, getDefaultWorkspaceDir());
  const actions: SyncAction[] = [];

  // Create base dir if missing
  if (!fs.existsSync(workspaceDir)) {
    fs.mkdirSync(workspaceDir, { recursive: true });
    actions.push({
      path: `${getDefaultWorkspaceDir()}/`,
      action: 'create',
      reason: 'base directory',
    });
  } else {
    actions.push({
      path: `${getDefaultWorkspaceDir()}/`,
      action: 'skip',
      reason: 'already exists',
    });
  }

  // Create required subdirectories
  for (const dir of getRequiredWorkspaceDirs()) {
    const dirPath = path.join(workspaceDir, dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      actions.push({
        path: `${getDefaultWorkspaceDir()}/${dir}/`,
        action: 'create',
        reason: 'required subdirectory',
      });
    } else {
      actions.push({
        path: `${getDefaultWorkspaceDir()}/${dir}/`,
        action: 'skip',
        reason: 'already exists',
      });
    }
  }

  // Create registry if missing
  const registryPath = path.join(workspaceDir, getWorkspaceRegistryPath());
  const registryDir = path.dirname(registryPath);
  if (!fs.existsSync(registryDir)) {
    fs.mkdirSync(registryDir, { recursive: true });
  }
  if (!fs.existsSync(registryPath)) {
    const registryContent = yaml.stringify({
      apiVersion: 'ossa.dev/v1',
      kind: 'AgentRegistry',
      metadata: {
        name: path.basename(cwd),
        version: '1.0.0',
      },
      agents: [],
    });
    fs.writeFileSync(
      registryPath,
      `# OSSA Agent Registry\n# Auto-generated by ossa sync\n\n${registryContent}`
    );
    actions.push({
      path: `${getDefaultWorkspaceDir()}/${getWorkspaceRegistryPath()}`,
      action: 'create',
      reason: 'workspace registry',
    });
  } else {
    actions.push({
      path: `${getDefaultWorkspaceDir()}/${getWorkspaceRegistryPath()}`,
      action: 'skip',
      reason: 'already exists',
    });
  }

  // Create policy if missing
  const policyPath = path.join(workspaceDir, getWorkspacePolicyPath());
  const policyDir = path.dirname(policyPath);
  if (!fs.existsSync(policyDir)) {
    fs.mkdirSync(policyDir, { recursive: true });
  }
  if (!fs.existsSync(policyPath)) {
    const policyContent = yaml.stringify({
      apiVersion: 'ossa.dev/v1',
      kind: 'ToolPolicy',
      metadata: {
        name: `${path.basename(cwd)}-policy`,
        version: '1.0.0',
      },
      spec: {
        mcp_servers: {
          allowed: [],
          denied: [],
        },
      },
    });
    fs.writeFileSync(
      policyPath,
      `# OSSA Tool Policy\n# Auto-generated by ossa sync\n\n${policyContent}`
    );
    actions.push({
      path: `${getDefaultWorkspaceDir()}/${getWorkspacePolicyPath()}`,
      action: 'create',
      reason: 'workspace policy',
    });
  } else {
    actions.push({
      path: `${getDefaultWorkspaceDir()}/${getWorkspacePolicyPath()}`,
      action: 'skip',
      reason: 'already exists',
    });
  }

  return actions;
}
