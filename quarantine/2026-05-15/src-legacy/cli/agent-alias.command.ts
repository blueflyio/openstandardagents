/**
 * Singular `ossa agent` shortcuts for common workflows.
 * Prefer `ossa agents <subcommand>` for the full CRUD surface.
 */

import chalk from 'chalk';
import { Command } from 'commander';
import { runAgentsInitLayout } from './agents-init-layout.js';

export const agentSingularCommand = new Command('agent')
  .description('Shortcuts (alias). Full CRUD: use `ossa agents`');

agentSingularCommand
  .command('init')
  .description('Alias for `ossa agents init` — create .agents/ and optional .agents/skills/')
  .option('-f, --force', 'Write layout even if .agents/ already exists')
  .option('--no-skills', 'Do not create .agents/skills/')
  .action((options: { force?: boolean; skills?: boolean }) => {
    try {
      runAgentsInitLayout(options);
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
