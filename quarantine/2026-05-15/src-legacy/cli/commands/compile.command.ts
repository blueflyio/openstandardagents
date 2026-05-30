/**
 * Compile Command
 *
 * Compiles an OSSA agent manifest + skills directory into runtime adapter files.
 * Works with any agent directory; not BLU-specific.
 *
 * Outputs:
 *   <output>/adapter.js           — ESM skill registry stub
 *   <output>/agent-export.json    — machine-readable export summary (must parse as JSON)
 */

import chalk from 'chalk';
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

export const compileCommand = new Command('compile')
  .description(
    'Compile OSSA agent manifest into runtime adapters (adapter.js + agent-export.json)'
  )
  .argument(
    '[manifest-or-dir]',
    'Path to agent.ossa.yaml or directory containing it (default: cwd)'
  )
  .option('-o, --output <dir>', 'Output directory for generated files', 'generated')
  .option('--dry-run', 'Print what would be emitted without writing files')
  .action(
    async (
      manifestOrDir: string | undefined,
      options: { output: string; dryRun?: boolean }
    ) => {
      try {
        // Resolve manifest path
        let manifestPath: string;
        const inputPath = path.resolve(manifestOrDir ?? process.cwd());
        if (fs.existsSync(inputPath) && fs.statSync(inputPath).isDirectory()) {
          manifestPath = path.join(inputPath, 'agent.ossa.yaml');
        } else if (inputPath.endsWith('.yaml') || inputPath.endsWith('.yml')) {
          manifestPath = inputPath;
        } else {
          manifestPath = path.join(inputPath, 'agent.ossa.yaml');
        }

        if (!fs.existsSync(manifestPath)) {
          throw new Error(`Manifest not found at ${manifestPath}`);
        }

        const rootDir = path.dirname(manifestPath);
        const outputDir = path.resolve(rootDir, options.output);

        console.log(chalk.blue(`Compiling: ${manifestPath}`));
        console.log(chalk.blue(`Output:    ${outputDir}`));
        if (options.dryRun) {
          console.log(chalk.yellow('DRY RUN — no files will be written'));
        }

        // 1. Parse manifest for metadata
        const manifestContent = fs.readFileSync(manifestPath, 'utf-8');
        const manifest = yaml.parse(manifestContent) as Record<string, unknown>;
        const metadata = (manifest.metadata ?? {}) as Record<string, unknown>;
        const agentName = String(metadata.name ?? path.basename(rootDir));
        const agentVersion = String(metadata.version ?? '0.0.0');

        // 2. Discover skills — sorted for determinism
        const skillsDir = path.join(rootDir, 'skills');
        const skillMap: Record<string, string> = {};
        if (fs.existsSync(skillsDir)) {
          for (const entry of fs.readdirSync(skillsDir).sort()) {
            const entryPath = path.join(skillsDir, entry);
            if (!fs.statSync(entryPath).isDirectory()) continue;
            const skillMd = path.join(entryPath, 'SKILL.md');
            if (fs.existsSync(skillMd)) {
              skillMap[entry] = skillMd;
            }
          }
        }

        const skillNames = Object.keys(skillMap); // already sorted

        // 3. Build adapter.js content
        const skillEntries = skillNames
          .map((k) => `  '${k}': true`)
          .join(',\n');
        const adapterJs = [
          '// AUTO-GENERATED — DO NOT EDIT MANUALLY',
          `// Source: ${manifestPath}`,
          `// Generated: ${new Date().toISOString()}`,
          '',
          `export const agentName = '${agentName}';`,
          `export const agentVersion = '${agentVersion}';`,
          `export const skillCount = ${skillNames.length};`,
          'export const skills = {',
          skillEntries,
          '};',
          'export default { agentName, agentVersion, skills, skillCount };',
          '',
        ].join('\n');

        // 4. Build agent-export.json content (must be valid JSON)
        const exportData = {
          schema: 'ossa/compile/v1',
          agent: { name: agentName, version: agentVersion },
          manifest: manifestPath,
          compiledAt: new Date().toISOString(),
          skillCount: skillNames.length,
          skills: skillNames,
        };
        const exportJson = JSON.stringify(exportData, null, 2);

        if (options.dryRun) {
          console.log(chalk.gray('\n--- adapter.js ---'));
          console.log(adapterJs);
          console.log(chalk.gray('\n--- agent-export.json ---'));
          console.log(exportJson);
          return;
        }

        // 5. Write outputs
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }
        fs.writeFileSync(path.join(outputDir, 'adapter.js'), adapterJs, 'utf-8');
        fs.writeFileSync(
          path.join(outputDir, 'agent-export.json'),
          exportJson,
          'utf-8'
        );

        console.log(chalk.green('\n\u2713 Compilation complete'));
        console.log(chalk.gray(`  Agent:  ${agentName}@${agentVersion}`));
        console.log(chalk.gray(`  Skills: ${skillNames.length}`));
        console.log(chalk.gray(`  Output: ${outputDir}`));
      } catch (error) {
        console.error(
          chalk.red(
            `Compilation failed: ${error instanceof Error ? error.message : String(error)}`
          )
        );
        process.exit(1);
      }
    }
  );
