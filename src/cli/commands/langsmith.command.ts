/**
 * LangSmith CLI Commands
 *
 * Push OSSA manifests to LangSmith Prompt Hub, inspect project status,
 * and configure tracing environment for local runs.
 *
 * SOLID: Single Responsibility — LangSmith integration only
 * Credentials: LANGSMITH_API_KEY env var (source ~/.tokens/langsmith.token)
 * Org: 8806b8ca-edfd-4c2c-bb58-71417bdd855f
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync, existsSync } from 'fs';
import { parse } from 'yaml';
import { LangChainAdapter } from '../../adapters/langchain-adapter.js';

const LANGSMITH_API_BASE = 'https://api.smith.langchain.com';
const LANGSMITH_ORG = '8806b8ca-edfd-4c2c-bb58-71417bdd855f';

function getLangSmithKey(): string {
  const key =
    process.env.LANGSMITH_API_KEY ||
    process.env.LANGCHAIN_API_KEY;

  if (!key) {
    console.error(
      chalk.red(
        '❌ LANGSMITH_API_KEY not set.\n' +
        '   Run: export LANGSMITH_API_KEY=$(cat ~/.tokens/langsmith.token)'
      )
    );
    process.exit(1);
  }
  return key.trim();
}

export const langsmithCommand = new Command('langsmith')
  .alias('ls')
  .description('LangSmith integration — push, trace, and monitor OSSA agents');

// ─── langsmith:push ──────────────────────────────────────────────────────────
langsmithCommand
  .command('push')
  .description('Push OSSA manifest to LangSmith Prompt Hub as a versioned prompt')
  .argument('<manifestFile>', 'Path to OSSA manifest file (.ossa.yaml)')
  .option('--project <name>', 'LangSmith project name', 'ossa-agents')
  .option('--tag <tag>', 'Prompt tag/version label', 'latest')
  .option('--dry-run', 'Preview payload without pushing')
  .action(
    async (
      manifestFile: string,
      options: { project: string; tag: string; dryRun?: boolean }
    ) => {
      console.log(chalk.blue('📤 Pushing OSSA manifest to LangSmith'));
      console.log(chalk.gray('─'.repeat(42) + '\n'));

      if (!existsSync(manifestFile)) {
        console.error(chalk.red(`❌ File not found: ${manifestFile}`));
        process.exit(1);
      }

      const apiKey = getLangSmithKey();

      try {
        const content = readFileSync(manifestFile, 'utf-8');
        const manifest = parse(content);
        const agentName: string = manifest.metadata?.name || 'ossa-agent';
        const agentRole: string = manifest.spec?.role || 'You are a helpful AI assistant.';
        const langchainExport = LangChainAdapter.toLangChain(manifest);

        // Build the LangSmith prompt payload
        const promptPayload = {
          repo_handle: `${agentName}`,
          description:
            manifest.metadata?.description || `OSSA agent: ${agentName}`,
          readme: `# ${agentName}\n\nExported from OSSA manifest v${manifest.apiVersion || '0.5.x'}`,
          tags: ['ossa', options.tag, manifest.apiVersion || 'v0.5'],
          is_public: false,
          manifest: {
            lc: 1,
            type: 'constructor',
            id: ['langchain', 'schema', 'prompt_template', 'ChatPromptTemplate'],
            kwargs: {
              input_variables: ['input'],
              messages: [
                {
                  lc: 1,
                  type: 'constructor',
                  id: [
                    'langchain',
                    'schema',
                    'messages',
                    'SystemMessagePromptTemplate',
                  ],
                  kwargs: {
                    prompt: {
                      lc: 1,
                      type: 'constructor',
                      id: [
                        'langchain',
                        'schema',
                        'prompt_template',
                        'PromptTemplate',
                      ],
                      kwargs: {
                        template: agentRole,
                        input_variables: [],
                        template_format: 'f-string',
                      },
                    },
                  },
                },
                {
                  lc: 1,
                  type: 'constructor',
                  id: [
                    'langchain',
                    'schema',
                    'messages',
                    'HumanMessagePromptTemplate',
                  ],
                  kwargs: {
                    prompt: {
                      lc: 1,
                      type: 'constructor',
                      id: [
                        'langchain',
                        'schema',
                        'prompt_template',
                        'PromptTemplate',
                      ],
                      kwargs: {
                        template: '{input}',
                        input_variables: ['input'],
                        template_format: 'f-string',
                      },
                    },
                  },
                },
              ],
            },
          },
        };

        console.log(chalk.gray(`Agent:   ${agentName}`));
        console.log(chalk.gray(`Project: ${options.project}`));
        console.log(chalk.gray(`Tag:     ${options.tag}`));
        console.log(chalk.gray(`Model:   ${langchainExport.llm.model_name}`));
        console.log(chalk.gray(`Tools:   ${langchainExport.tools.length}`));
        console.log('');

        if (options.dryRun) {
          console.log(chalk.yellow('⚠️  DRY RUN — Payload preview:'));
          console.log(chalk.gray(JSON.stringify(promptPayload, null, 2)));
          return;
        }

        // POST to LangSmith Prompt Hub
        const response = await fetch(
          `${LANGSMITH_API_BASE}/commits/${encodeURIComponent(agentName)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
            },
            body: JSON.stringify(promptPayload),
          }
        );

        if (!response.ok) {
          const errorText = await response.text();
          // If repo doesn't exist yet, create it first
          if (response.status === 404) {
            console.log(chalk.gray('Creating prompt repo...'));
            const createRes = await fetch(
              `${LANGSMITH_API_BASE}/repos/`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-api-key': apiKey,
                },
                body: JSON.stringify({
                  repo_handle: agentName,
                  description: promptPayload.description,
                  readme: promptPayload.readme,
                  tags: promptPayload.tags,
                  is_public: false,
                }),
              }
            );
            if (!createRes.ok) {
              throw new Error(
                `Failed to create prompt repo: ${await createRes.text()}`
              );
            }
            console.log(chalk.green(`✓ Created prompt repo: ${agentName}`));

            // Retry commit
            const retryRes = await fetch(
              `${LANGSMITH_API_BASE}/commits/${encodeURIComponent(agentName)}`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-api-key': apiKey,
                },
                body: JSON.stringify(promptPayload),
              }
            );

            if (!retryRes.ok) {
              throw new Error(
                `Failed to push prompt: ${await retryRes.text()}`
              );
            }
          } else {
            throw new Error(
              `LangSmith API error (${response.status}): ${errorText}`
            );
          }
        }

        console.log(chalk.green(`✅ Pushed to LangSmith Prompt Hub`));
        console.log(
          chalk.cyan(
            `   🔗 https://smith.langchain.com/o/${LANGSMITH_ORG}/hub/${agentName}`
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

// ─── langsmith:status ────────────────────────────────────────────────────────
langsmithCommand
  .command('status')
  .description('Check LangSmith project runs and agent status')
  .option('--project <name>', 'LangSmith project name', 'ossa-agents')
  .option('--limit <n>', 'Number of recent runs to show', '5')
  .action(async (options: { project: string; limit: string }) => {
    console.log(chalk.blue('📊 LangSmith Status'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));

    const apiKey = getLangSmithKey();

    try {
      // Fetch recent runs for the project
      const runsRes = await fetch(
        `${LANGSMITH_API_BASE}/runs?project_name=${encodeURIComponent(
          options.project
        )}&limit=${options.limit}&run_type=chain`,
        {
          headers: { 'x-api-key': apiKey },
        }
      );

      if (!runsRes.ok) {
        const msg = await runsRes.text();
        throw new Error(`LangSmith API (${runsRes.status}): ${msg}`);
      }

      const runs = (await runsRes.json()) as Array<{
        id: string;
        name: string;
        status: string;
        start_time: string;
        end_time?: string;
        error?: string;
      }>;

      if (!runs.length) {
        console.log(chalk.yellow(`⚠️  No runs found in project: ${options.project}`));
        return;
      }

      console.log(chalk.gray(`Project: ${options.project}  |  Last ${options.limit} runs\n`));

      runs.forEach((run) => {
        const icon =
          run.status === 'success'
            ? chalk.green('✓')
            : run.status === 'error'
            ? chalk.red('✗')
            : chalk.yellow('⏳');
        const duration = run.end_time
          ? `${Math.round(
              (new Date(run.end_time).getTime() -
                new Date(run.start_time).getTime()) /
                1000
            )}s`
          : 'running';
        console.log(
          `${icon} ${chalk.white(run.name.padEnd(32))} ${chalk.gray(run.status.padEnd(10))} ${chalk.gray(duration)}`
        );
        if (run.error) {
          console.log(chalk.red(`   ${run.error.substring(0, 80)}`));
        }
      });

      console.log('');
      console.log(
        chalk.cyan(
          `🔗 https://smith.langchain.com/o/${LANGSMITH_ORG}/projects/p/${options.project}`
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

// ─── langsmith:trace ─────────────────────────────────────────────────────────
langsmithCommand
  .command('trace')
  .description('Print shell env vars to enable LangSmith tracing for a run')
  .option('--project <name>', 'LangSmith project name', 'ossa-agents')
  .option('--shell <shell>', 'Shell format: bash | fish | zsh', 'bash')
  .action((options: { project: string; shell: string }) => {
    const apiKey = getLangSmithKey();

    const envVars = {
      LANGCHAIN_TRACING_V2: 'true',
      LANGCHAIN_ENDPOINT: 'https://api.smith.langchain.com',
      LANGCHAIN_API_KEY: apiKey,
      LANGCHAIN_PROJECT: options.project,
    };

    console.log(chalk.blue('🔧 LangSmith Trace Environment'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));
    console.log(chalk.gray('Paste into your shell or prepend to your command:\n'));

    if (options.shell === 'fish') {
      Object.entries(envVars).forEach(([k, v]) => {
        if (k !== 'LANGCHAIN_API_KEY') {
          console.log(chalk.cyan(`set -x ${k} ${v}`));
        } else {
          console.log(chalk.cyan(`set -x ${k} <from ~/.tokens/langsmith.token>`));
        }
      });
    } else {
      Object.entries(envVars).forEach(([k, v]) => {
        if (k !== 'LANGCHAIN_API_KEY') {
          console.log(chalk.cyan(`export ${k}="${v}"`));
        } else {
          console.log(
            chalk.cyan(`export ${k}=$(cat ~/.tokens/langsmith.token)`)
          );
        }
      });
    }

    console.log('');
    console.log(
      chalk.cyan(
        `🔗 https://smith.langchain.com/o/${LANGSMITH_ORG}/projects`
      )
    );
  });
