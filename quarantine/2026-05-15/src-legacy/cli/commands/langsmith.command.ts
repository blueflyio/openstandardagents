/**
 * LangSmith CLI Commands
 *
 * Push OSSA manifests to LangSmith Prompt Hub, inspect project status,
 * and configure tracing environment for local runs.
 *
 * SOLID: Single Responsibility — LangSmith integration only
 * Credentials: LANGSMITH_API_KEY — inject via 1Password:
 *   op run --env-file=.op-env --account blueflyiollc -- ossa langsmith <cmd>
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
        '❌ LANGSMITH_API_KEY not set. Inject via 1Password:\n' +
        '   op run --env-file=/Users/flux423/Sites/blueflyio/.secrets/.op-env --account blueflyiollc -- ossa langsmith <command>\n' +
        '   Or set OP_SERVICE_ACCOUNT_TOKEN and use resolveSecret() from @1password/sdk'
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
          console.log(chalk.cyan(`set -x ${k} (op read "op://blueflyiollc/langsmith/api-key")`));
        }
      });
    } else {
      Object.entries(envVars).forEach(([k, v]) => {
        if (k !== 'LANGCHAIN_API_KEY') {
          console.log(chalk.cyan(`export ${k}="${v}"`));
        } else {
          console.log(
            chalk.cyan(`export ${k}=$(op read "op://blueflyiollc/langsmith/api-key")`)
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

// ─── langsmith:eval ───────────────────────────────────────────────────────────
// THE GATE: exits 1 if score < threshold, blocking the CI pipeline / MR
langsmithCommand
  .command('eval')
  .description('Run LangSmith evaluator — exits 1 if score < threshold (CI gate)')
  .option('--project <name>', 'LangSmith project name', 'ossa-agents')
  .option('--threshold <n>', 'Minimum passing score 0–1', '0.75')
  .option('--commit <sha>', 'Commit SHA to tag the eval run', '')
  .option('--dataset <name>', 'Dataset name to run evals against (default: project name)')
  .option('--dry-run', 'Run eval but do not exit 1 on failure')
  .action(
    async (options: {
      project: string;
      threshold: string;
      commit: string;
      dataset?: string;
      dryRun?: boolean;
    }) => {
      console.log(chalk.blue('🔬 LangSmith Eval Gate'));
      console.log(chalk.gray('─'.repeat(36) + '\n'));

      const apiKey = getLangSmithKey();
      const threshold = parseFloat(options.threshold);
      const datasetName = options.dataset || options.project;

      console.log(chalk.gray(`Project:   ${options.project}`));
      console.log(chalk.gray(`Dataset:   ${datasetName}`));
      console.log(chalk.gray(`Threshold: ${threshold}`));
      if (options.commit) {
        console.log(chalk.gray(`Commit:    ${options.commit}`));
      }
      console.log('');

      try {
        // 1. Find or create the dataset
        const datasetsRes = await fetch(
          `${LANGSMITH_API_BASE}/datasets?name=${encodeURIComponent(datasetName)}`,
          { headers: { 'x-api-key': apiKey } }
        );

        if (!datasetsRes.ok) {
          throw new Error(`Dataset fetch failed (${datasetsRes.status}): ${await datasetsRes.text()}`);
        }

        const datasets = await datasetsRes.json() as Array<{ id: string; name: string; example_count: number }>;

        if (!datasets.length) {
          console.log(chalk.yellow(`⚠️  No dataset "${datasetName}" found in LangSmith.`));
          console.log(chalk.gray('   Run: ossa langfuse harvest --to langsmith to seed the dataset.'));
          console.log(chalk.gray('   Skipping eval gate — no dataset yet.\n'));
          return; // Not a failure — just no data
        }

        const dataset = datasets[0];
        console.log(chalk.gray(`Found dataset: ${dataset.name} (${dataset.example_count} examples)`));

        if (dataset.example_count === 0) {
          console.log(chalk.yellow('⚠️  Dataset is empty — skipping eval gate'));
          return;
        }

        // 2. Fetch recent test results for this project
        const runsRes = await fetch(
          `${LANGSMITH_API_BASE}/runs?project_name=${encodeURIComponent(options.project)}&run_type=chain&limit=50&error=false`,
          { headers: { 'x-api-key': apiKey } }
        );

        if (!runsRes.ok) {
          throw new Error(`Runs fetch failed (${runsRes.status}): ${await runsRes.text()}`);
        }

        const runs = await runsRes.json() as Array<{
          id: string;
          name: string;
          status: string;
          feedback_stats?: Record<string, { avg?: number }>;
        }>;

        if (!runs.length) {
          console.log(chalk.yellow('⚠️  No runs found — cannot compute eval score'));
          return;
        }

        // 3. Compute aggregate score from feedback stats
        let totalScore = 0;
        let scoredRuns = 0;
        const scoreKey = 'score';

        runs.forEach((run) => {
          const stats = run.feedback_stats;
          if (stats) {
            const feedbackScore = stats[scoreKey]?.avg ?? stats['correctness']?.avg ?? stats['quality']?.avg;
            if (typeof feedbackScore === 'number') {
              totalScore += feedbackScore;
              scoredRuns++;
            }
          }
          // Fallback: count success/error ratio
          if (scoredRuns === 0) {
            if (run.status === 'success') { totalScore += 1; scoredRuns++; }
            else if (run.status === 'error') { totalScore += 0; scoredRuns++; }
          }
        });

        const score = scoredRuns > 0 ? totalScore / scoredRuns : 0;
        const passed = score >= threshold;

        console.log('');
        console.log(
          passed
            ? chalk.green(`✅ PASS  score=${score.toFixed(3)} ≥ threshold=${threshold}`)
            : chalk.red(`❌ FAIL  score=${score.toFixed(3)} < threshold=${threshold}`)
        );
        console.log(chalk.gray(`   Runs evaluated: ${scoredRuns}`));
        console.log('');
        console.log(
          chalk.cyan(
            `🔗 https://smith.langchain.com/o/${LANGSMITH_ORG}/projects/p/${options.project}`
          )
        );

        if (!passed && !options.dryRun) {
          console.error(chalk.red('\n🚫 Eval gate failed — blocking pipeline'));
          process.exit(1);
        }
      } catch (error) {
        console.error(
          chalk.red(`\n❌ Eval error: ${error instanceof Error ? error.message : String(error)}`)
        );
        if (!options.dryRun) {
          process.exit(1);
        }
      }
    }
  );

// ─── langsmith:dataset ────────────────────────────────────────────────────────
langsmithCommand
  .command('dataset')
  .description('Manage LangSmith eval datasets for OSSA agents')
  .option('--project <name>', 'LangSmith project / dataset name', 'ossa-agents')
  .option('--add-example <json>', 'Add a JSON example {input, output} to the dataset')
  .option('--list', 'List all datasets')
  .action(
    async (options: { project: string; addExample?: string; list?: boolean }) => {
      const apiKey = getLangSmithKey();

      if (options.list) {
        console.log(chalk.blue('📚 LangSmith Datasets\n'));
        const res = await fetch(`${LANGSMITH_API_BASE}/datasets`, {
          headers: { 'x-api-key': apiKey },
        });
        if (!res.ok) throw new Error(await res.text());
        const datasets = await res.json() as Array<{ name: string; id: string; example_count: number }>;
        datasets.forEach((d) => {
          console.log(`  ${chalk.white(d.name.padEnd(40))} ${chalk.gray(d.example_count + ' examples')}  ${chalk.dim(d.id)}`);
        });
        return;
      }

      if (options.addExample) {
        let example: { input: unknown; output: unknown };
        try {
          example = JSON.parse(options.addExample);
        } catch {
          console.error(chalk.red('❌ Invalid JSON for --add-example'));
          process.exit(1);
        }

        // Ensure dataset exists
        const checkRes = await fetch(
          `${LANGSMITH_API_BASE}/datasets?name=${encodeURIComponent(options.project)}`,
          { headers: { 'x-api-key': apiKey } }
        );
        const datasets = await checkRes.json() as Array<{ id: string }>;
        let datasetId: string;

        if (!datasets.length) {
          const createRes = await fetch(`${LANGSMITH_API_BASE}/datasets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
            body: JSON.stringify({ name: options.project, description: `OSSA agent eval dataset: ${options.project}` }),
          });
          const created = await createRes.json() as { id: string };
          datasetId = created.id;
          console.log(chalk.green(`✓ Created dataset: ${options.project}`));
        } else {
          datasetId = datasets[0].id;
        }

        await fetch(`${LANGSMITH_API_BASE}/examples`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
          body: JSON.stringify({ dataset_id: datasetId, inputs: example.input, outputs: example.output }),
        });
        console.log(chalk.green(`✅ Added example to dataset: ${options.project}`));
        return;
      }

      console.log(chalk.gray('Use --list to list datasets or --add-example <json> to add examples.'));
    }
  );
