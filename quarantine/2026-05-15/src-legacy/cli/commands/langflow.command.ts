/**
 * Langflow CLI Commands
 *
 * Framework integration commands for Langflow.
 * SOLID: Single Responsibility - Langflow CLI only
 * Credentials: LANGFLOW_API_KEY — inject via 1Password:
 *   op run --env-file=.op-env --account blueflyiollc -- ossa langflow <cmd>
 * Default host: DataStax Astra LangFlow API
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { parse } from 'yaml';
import { LangflowImporterService } from '../../services/framework-import/langflow-importer.service.js';
import { LangflowAdapter } from '../../adapters/langflow-adapter.js';
import { LangflowRuntime } from '../../runtime/langflow.runtime.js';

// DataStax Astra LangFlow API base — sk-Km* tokens use this host
const LANGFLOW_API_BASE =
  process.env.LANGFLOW_API_BASE ||
  'https://api.langflow.astra.datastax.com';

function getLangflowKey(): string {
  const key = process.env.LANGFLOW_API_KEY;
  if (!key) {
    console.error(
      chalk.red(
        '❌ LANGFLOW_API_KEY not set. Inject via 1Password:\n' +
          '   op run --env-file=/Users/flux423/Sites/blueflyio/.secrets/.op-env --account blueflyiollc -- ossa langflow <command>\n' +
          '   Or set OP_SERVICE_ACCOUNT_TOKEN and use resolveSecret() from @1password/sdk'
      )
    );
    process.exit(1);
  }
  return key.trim();
}

export const langflowCommand = new Command('langflow')
  .alias('lf')
  .description('Langflow integration commands');

// langflow:import - Import Langflow flow → OSSA
langflowCommand
  .command('import')
  .description('Import Langflow flow and convert to OSSA manifest')
  .argument('<flowFile>', 'Path to Langflow flow JSON file')
  .option(
    '-o, --output <path>',
    'Output path for OSSA manifest',
    'agent.ossa.yaml'
  )
  .action(async (flowFile: string, options: { output: string }) => {
    console.log(chalk.blue('📥 Importing Langflow Flow'));
    console.log(chalk.gray('==========================\n'));

    if (!existsSync(flowFile)) {
      console.error(chalk.red(`❌ File not found: ${flowFile}`));
      process.exit(1);
    }

    try {
      const importer = new LangflowImporterService();
      const manifest = await importer.importFromFile(flowFile);

      // Write to output file
      const yaml = await import('yaml');
      writeFileSync(options.output, yaml.stringify(manifest));

      console.log(
        chalk.green(`\n✅ Imported Langflow flow to: ${options.output}`)
      );
      console.log(
        chalk.gray(
          `\nManifest: ${manifest.metadata?.name || 'unknown'} (${manifest.kind})`
        )
      );
    } catch (error) {
      console.error(
        chalk.red(
          `\n❌ Error: ${error instanceof Error ? error.message : String(error)}`
        )
      );
      process.exit(1);
    }
  });

// langflow:export - Export OSSA → Langflow
langflowCommand
  .command('export')
  .description('Export OSSA manifest to Langflow flow format')
  .argument('<manifestFile>', 'Path to OSSA manifest file')
  .option(
    '-o, --output <path>',
    'Output path for Langflow flow JSON',
    'flow.json'
  )
  .action(async (manifestFile: string, options: { output: string }) => {
    console.log(chalk.blue('📤 Exporting OSSA to Langflow'));
    console.log(chalk.gray('==============================\n'));

    if (!existsSync(manifestFile)) {
      console.error(chalk.red(`❌ File not found: ${manifestFile}`));
      process.exit(1);
    }

    try {
      const content = readFileSync(manifestFile, 'utf-8');
      const manifest = parse(content);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const flowJson = LangflowAdapter.toJSON(manifest);

      writeFileSync(options.output, flowJson);

      console.log(
        chalk.green(`\n✅ Exported OSSA manifest to: ${options.output}`)
      );
      console.log(
        chalk.gray('\nYou can import this file into Langflow visual editor')
      );
    } catch (error) {
      console.error(
        chalk.red(
          `\n❌ Error: ${error instanceof Error ? error.message : String(error)}`
        )
      );
      process.exit(1);
    }
  });

// langflow:execute - Execute OSSA agent via Langflow
langflowCommand
  .command('execute')
  .description('Execute OSSA agent via Langflow API')
  .argument('<manifestFile>', 'Path to OSSA manifest file')
  .option('--base-url <url>', 'Langflow base URL', 'http://localhost:7860')
  .option(
    '--api-key <key>',
    'Langflow API key (or set LANGFLOW_API_KEY env var)'
  )
  .option('--input <json>', 'Input JSON string', '{}')
  .action(
    async (
      manifestFile: string,
      options: { baseUrl: string; apiKey?: string; input: string }
    ) => {
      console.log(chalk.blue('🚀 Executing OSSA Agent via Langflow'));
      console.log(chalk.gray('=====================================\n'));

      if (!existsSync(manifestFile)) {
        console.error(chalk.red(`❌ File not found: ${manifestFile}`));
        process.exit(1);
      }

      try {
        const content = readFileSync(manifestFile, 'utf-8');
        const manifest = parse(content);
        const inputs = JSON.parse(options.input);

        // Get flow_id from extensions
        const extensions = manifest.extensions?.langflow;
        if (!extensions?.flow_id) {
          console.error(
            chalk.red('❌ Langflow flow_id not found in manifest extensions')
          );
          process.exit(1);
        }

        const runtime = new LangflowRuntime({
          base_url: options.baseUrl,
          api_key: options.apiKey || process.env.LANGFLOW_API_KEY,
          flow_id: extensions.flow_id,
        });

        console.log(chalk.gray(`Executing flow: ${extensions.flow_id}...`));
        const result = await runtime.execute(manifest, inputs);

        console.log(chalk.green('\n✅ Execution complete:'));
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error(
          chalk.red(
            `\n❌ Error: ${error instanceof Error ? error.message : String(error)}`
          )
        );
        process.exit(1);
      }
    }
  );

// ─── langflow:push ───────────────────────────────────────────────────────────
langflowCommand
  .command('push')
  .description('Push OSSA manifest to LangFlow as a new flow (DataStax Astra or self-hosted)')
  .argument('<manifestFile>', 'Path to OSSA manifest file (.ossa.yaml)')
  .option('--base-url <url>', 'Override LangFlow API base URL', LANGFLOW_API_BASE)
  .option('--folder-id <id>', 'LangFlow folder ID to place the flow in')
  .option('--dry-run', 'Preview payload without pushing')
  .action(
    async (
      manifestFile: string,
      options: { baseUrl: string; folderId?: string; dryRun?: boolean }
    ) => {
      console.log(chalk.blue('📤 Pushing OSSA manifest to LangFlow'));
      console.log(chalk.gray('─'.repeat(40) + '\n'));

      if (!existsSync(manifestFile)) {
        console.error(chalk.red(`❌ File not found: ${manifestFile}`));
        process.exit(1);
      }

      const apiKey = getLangflowKey();

      try {
        const content = readFileSync(manifestFile, 'utf-8');
        const manifest = parse(content);
        const agentName: string = manifest.metadata?.name || 'ossa-agent';

        // Generate the Langflow-importable JSON
        const flowPayload = JSON.parse(LangflowAdapter.toJSON(manifest)) as {
          name: string;
          description: string;
          data: unknown;
          is_component: boolean;
        };

        // Add folder if specified
        const body: Record<string, unknown> = { ...flowPayload };
        if (options.folderId) {
          body['folder_id'] = options.folderId;
        }

        console.log(chalk.gray(`Agent:   ${agentName}`));
        console.log(chalk.gray(`API:     ${options.baseUrl}`));
        console.log(
          chalk.gray(`Nodes:   ${
            Array.isArray((flowPayload.data as { nodes?: unknown[] })?.nodes)
              ? (flowPayload.data as { nodes: unknown[] }).nodes.length
              : 0
          }`)
        );
        console.log('');

        if (options.dryRun) {
          console.log(chalk.yellow('⚠️  DRY RUN — Payload preview:'));
          console.log(chalk.gray(JSON.stringify(body, null, 2).substring(0, 1200) + '...'));
          return;
        }

        // POST to LangFlow API
        const res = await fetch(`${options.baseUrl}/api/v1/flows/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
          },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          throw new Error(
            `LangFlow API error (${res.status}): ${await res.text()}`
          );
        }

        const created = await res.json() as { id?: string; name?: string };
        const flowId = created.id || 'unknown';

        console.log(chalk.green(`✅ Flow pushed to LangFlow`));
        console.log(chalk.gray(`   Flow ID: ${flowId}`));
        console.log(chalk.gray(`   Name:    ${created.name || agentName}`));
        console.log('');
        console.log(
          chalk.cyan(`🔗 ${options.baseUrl}/flow/${flowId}`)
        );

        // Write flow_id back as a hint
        console.log(
          chalk.gray(
            `\nTip: add to your OSSA manifest extensions:\n` +
            `  extensions:\n` +
            `    langflow:\n` +
            `      flow_id: ${flowId}\n` +
            `      base_url: ${options.baseUrl}`
          )
        );
      } catch (error) {
        console.error(
          chalk.red(
            `\n❌ Error: ${error instanceof Error ? error.message : String(error)}`
          )
        );
        process.exit(1);
      }
    }
  );
