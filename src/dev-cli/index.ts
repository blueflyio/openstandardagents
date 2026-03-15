#!/usr/bin/env node

import { Command } from 'commander';
import { getVersion } from '../utils/version.js';
import { migrateCommand } from './commands/migrate.command.js';
import { releaseCommand } from './commands/release.command.js';
import { specCommand } from './commands/spec.command.js';
import { versionCommand } from './commands/version.command.js';
import { workflowCommand } from './commands/workflow.command.js';

const program = new Command();

program
  .name('ossa-dev')
  .description('OSSA maintainer tooling')
  .version(getVersion());

program.addCommand(versionCommand);
program.addCommand(releaseCommand);
program.addCommand(specCommand);
program.addCommand(migrateCommand);
program.addCommand(workflowCommand);

program.parseAsync(process.argv).catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n❌ ${message}`);
  process.exit(1);
});
