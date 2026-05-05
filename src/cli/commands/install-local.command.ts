import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export const installLocalCommand = new Command('install-local')
  .description('Install an agent locally with a shell wrapper script')
  .argument('<manifest>', 'Path to OSSA agent manifest')
  .option('--name <name>', 'Name of the executable command (e.g., blu)')
  .option('--shell <shell>', 'Target shell (zsh, bash)', 'zsh')
  .option('--apply', 'Apply changes and write the script to disk')
  .option('--dry-run', 'Preview the generated script without writing')
  .action(
    async (
      manifestPath: string,
      options: { name?: string; shell: string; apply?: boolean; dryRun?: boolean }
    ) => {
      if (!options.name) {
        console.error(chalk.red('Error: --name <name> is required'));
        process.exit(1);
      }

      if (!options.apply && !options.dryRun) {
        console.error(chalk.red('Error: Must specify either --apply or --dry-run'));
        process.exit(1);
      }

      try {
        const manifestAbsPath = path.resolve(process.cwd(), manifestPath);
        if (!fs.existsSync(manifestAbsPath)) {
          throw new Error(`Manifest not found at ${manifestAbsPath}`);
        }
        
        // Read manifest to get the agent name
        const manifestContent = fs.readFileSync(manifestAbsPath, 'utf8');
        const agentNameMatch = manifestContent.match(/name:\s*([^\n]+)/);
        const agentName = agentNameMatch ? agentNameMatch[1].trim() : 'agent';

        const agentDir = path.dirname(manifestAbsPath);
        // The expected runtime path based on the ClaudeAgentSdkAdapter output
        const runtimeDir = path.join(agentDir, 'runtime', 'claude-sdk', 'claude-agent-sdk', agentName, 'typescript');
        
        const binDir = path.join(os.homedir(), '.local', 'bin');
        const scriptPath = path.join(binDir, options.name);

        const scriptContent = `#!/usr/bin/env ${options.shell}
set -euo pipefail
cd ${runtimeDir}
exec op run --env-file=${path.join(os.homedir(), '.op-env')} --account blueflyiollc -- npx tsx src/index.ts "$@"
`;

        if (options.dryRun) {
          console.log(chalk.blue('🔍 DRY RUN MODE - Script preview:'));
          console.log(chalk.gray('-'.repeat(40)));
          console.log(scriptContent.trim());
          console.log(chalk.gray('-'.repeat(40)));
          console.log(chalk.blue(`Would be written to: ${scriptPath}`));
          return;
        }

        if (options.apply) {
          if (!fs.existsSync(binDir)) {
            fs.mkdirSync(binDir, { recursive: true });
          }
          
          fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
          
          console.log(chalk.green(`✓ Local launcher created at: ${scriptPath}`));
          console.log(chalk.yellow(`\nMake sure ${binDir} is in your PATH.`));
          console.log(chalk.gray(`Optional: Add this to your ~/.${options.shell}rc`));
          console.log(`export PATH="$HOME/bin:$PATH"`);
        }

      } catch (error) {
        console.error(chalk.red(`Installation failed: ${error instanceof Error ? error.message : String(error)}`));
        process.exit(1);
      }
    }
  );
