/**
 * Shared implementation for ossa agents init and ossa agent init (alias).
 */

import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';

export type AgentsInitOptions = {
  force?: boolean;
  skills?: boolean;
};

export function runAgentsInitLayout(options: AgentsInitOptions): void {
  const agentsDir = path.resolve(process.cwd(), '.agents');
  const hasAgents = fs.existsSync(agentsDir);

  if (hasAgents && !options.force) {
    console.log(chalk.yellow('.agents/ already exists'));
    console.log(chalk.gray('  Use --force to ensure standard subdirectories exist'));
    process.exit(1);
  }

  fs.mkdirSync(agentsDir, { recursive: true });
  console.log(chalk.gray('  Created .agents/'));

  if (options.skills !== false) {
    const skillsDir = path.join(agentsDir, 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });
    console.log(chalk.gray('  Created .agents/skills/'));
  }

  console.log('');
  console.log(chalk.green('Agent layout initialized'));
  console.log(chalk.gray('  Add manifests under .agents/ (e.g. manifest.ossa.yaml or *.ossa.yaml)'));
  console.log(chalk.gray('  Or run: ossa generate agent <type> -o .agents/<name>.ossa.yaml'));
  console.log(chalk.gray('  Then: ossa workspace discover (from workspace root)'));
}
