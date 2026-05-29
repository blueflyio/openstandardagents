/**
 * Langfuse CLI Commands
 *
 * Connect OSSA agents to Langfuse LLM observability.
 * Ping dashboard, emit test traces, configure trace env vars.
 *
 * SOLID: Single Responsibility — Langfuse integration only
 * Credentials: LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY
 *   Inject via 1Password: op run --env-file=.op-env --account blueflyiollc -- ossa langfuse <cmd>
 *   Or: resolveSecret('op://blueflyiollc/langfuse/public-key') via @1password/sdk
 *   LANGFUSE_HOST        https://us.cloud.langfuse.com
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync, existsSync } from 'fs';
import { parse } from 'yaml';

const LANGFUSE_HOST = process.env.LANGFUSE_HOST || 'https://us.cloud.langfuse.com';

interface LangfuseCreds {
  publicKey: string;
  secretKey: string;
}

function getLangfuseCreds(): LangfuseCreds {
  const publicKey =
    process.env.LANGFUSE_PUBLIC_KEY;
  const secretKey =
    process.env.LANGFUSE_SECRET_KEY;

  if (!publicKey || !secretKey) {
    console.error(
      chalk.red(
        '❌ Langfuse keys not set. Inject via 1Password:\n' +
          '   op run --env-file=/Users/flux423/Sites/blueflyio/.secrets/.op-env --account blueflyiollc -- ossa langfuse <command>\n' +
          '   Or set OP_SERVICE_ACCOUNT_TOKEN and use resolveSecret() from @1password/sdk'
      )
    );
    process.exit(1);
  }
  return { publicKey: publicKey.trim(), secretKey: secretKey.trim() };
}

export const langfuseCommand = new Command('langfuse')
  .alias('lfu')
  .description('Langfuse observability — trace, status, and dashboard for OSSA agents');

// ─── langfuse:status ─────────────────────────────────────────────────────────
langfuseCommand
  .command('status')
  .description('Ping Langfuse and show project health')
  .action(async () => {
    console.log(chalk.blue('📊 Langfuse Status'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));

    const { publicKey, secretKey } = getLangfuseCreds();
    const basicAuth = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');

    try {
      // Hit the Langfuse health endpoint
      const healthRes = await fetch(`${LANGFUSE_HOST}/api/public/health`, {
        headers: {
          Authorization: `Basic ${basicAuth}`,
        },
      });

      if (!healthRes.ok) {
        throw new Error(`Health check failed (${healthRes.status}): ${await healthRes.text()}`);
      }

      const health = await healthRes.json() as { status?: string; version?: string };

      console.log(chalk.green('✅ Langfuse is reachable'));
      console.log(chalk.gray(`   Host:    ${LANGFUSE_HOST}`));
      console.log(chalk.gray(`   Status:  ${health.status || 'ok'}`));
      if (health.version) {
        console.log(chalk.gray(`   Version: ${health.version}`));
      }

      // Fetch project info
      const projectsRes = await fetch(
        `${LANGFUSE_HOST}/api/public/projects`,
        {
          headers: {
            Authorization: `Basic ${basicAuth}`,
          },
        }
      );

      if (projectsRes.ok) {
        const projects = await projectsRes.json() as { data?: Array<{ name: string; id: string }> };
        const list = projects.data || [];
        if (list.length) {
          console.log(chalk.gray(`\n   Projects (${list.length}):`));
          list.slice(0, 5).forEach((p) => {
            console.log(chalk.gray(`     • ${p.name}  ${chalk.dim(p.id)}`));
          });
        }
      }

      console.log('');
      console.log(chalk.cyan(`🔗 ${LANGFUSE_HOST}`));
    } catch (error) {
      console.error(
        chalk.red(
          `\n❌ ${error instanceof Error ? error.message : String(error)}`
        )
      );
      process.exit(1);
    }
  });

// ─── langfuse:trace ──────────────────────────────────────────────────────────
langfuseCommand
  .command('trace')
  .description('Print shell env vars to enable Langfuse tracing for a run')
  .option('--project <name>', 'Langfuse project name', 'ossa-agents')
  .option('--shell <shell>', 'Shell format: bash | fish | zsh', 'bash')
  .action((options: { project: string; shell: string }) => {
    // Validate creds exist (prints error if not)
    getLangfuseCreds();

    console.log(chalk.blue('🔧 Langfuse Trace Environment'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));
    console.log(chalk.gray('Paste into your shell or prepend to your command:\n'));

    if (options.shell === 'fish') {
      console.log(chalk.cyan(`set -x LANGFUSE_HOST "${LANGFUSE_HOST}"`));
      console.log(chalk.cyan(`set -x LANGFUSE_PUBLIC_KEY (op read "op://blueflyiollc/langfuse/public-key")`));
      console.log(chalk.cyan(`set -x LANGFUSE_SECRET_KEY (op read "op://blueflyiollc/langfuse/secret-key")`));
      console.log(chalk.cyan(`set -x LANGFUSE_RELEASE "ossa-$(date +%Y%m%d)"`));
    } else {
      console.log(chalk.cyan(`export LANGFUSE_HOST="${LANGFUSE_HOST}"`));
      console.log(chalk.cyan(`export LANGFUSE_PUBLIC_KEY=$(op read "op://blueflyiollc/langfuse/public-key")`));
      console.log(chalk.cyan(`export LANGFUSE_SECRET_KEY=$(op read "op://blueflyiollc/langfuse/secret-key")`));
      console.log(chalk.cyan(`export LANGFUSE_RELEASE="ossa-$(date +%Y%m%d)"`));
    }

    console.log('');
    console.log(chalk.gray('For Python (langfuse SDK):'));
    console.log(chalk.gray('  from langfuse import Langfuse'));
    console.log(chalk.gray('  lf = Langfuse()  # reads env vars automatically'));
    console.log('');
    console.log(chalk.gray('For LangChain (langfuse callback):'));
    console.log(chalk.gray('  from langfuse.callback import CallbackHandler'));
    console.log(chalk.gray('  handler = CallbackHandler()'));
    console.log('');
    console.log(chalk.cyan(`🔗 ${LANGFUSE_HOST}`));
  });

// ─── langfuse:ingest ─────────────────────────────────────────────────────────
langfuseCommand
  .command('ingest')
  .description('Emit a test trace to Langfuse to verify connectivity')
  .argument('[manifestFile]', 'Optional OSSA manifest to use as trace metadata')
  .option('--project <name>', 'Langfuse project name', 'ossa-agents')
  .action(async (manifestFile: string | undefined, options: { project: string }) => {
    console.log(chalk.blue('🔬 Langfuse Ingest Test'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));

    const { publicKey, secretKey } = getLangfuseCreds();
    const basicAuth = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');

    let agentName = 'ossa-test-agent';
    let agentVersion = '0.5.x';

    if (manifestFile && existsSync(manifestFile)) {
      try {
        const content = readFileSync(manifestFile, 'utf-8');
        const manifest = parse(content);
        agentName = manifest.metadata?.name || agentName;
        agentVersion = manifest.metadata?.version || agentVersion;
      } catch {
        // non-fatal
      }
    }

    const traceId = crypto.randomUUID();
    const now = new Date().toISOString();

    const batch = [
      {
        id: traceId,
        type: 'trace-create',
        timestamp: now,
        body: {
          id: traceId,
          name: agentName,
          timestamp: now,
          input: { message: 'OSSA CLI ingest test' },
          metadata: {
            ossa_version: agentVersion,
            source: 'ossa-cli',
            project: options.project,
          },
          tags: ['ossa', 'cli-test'],
          public: false,
        },
      },
    ];

    try {
      const res = await fetch(`${LANGFUSE_HOST}/api/public/ingestion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${basicAuth}`,
        },
        body: JSON.stringify({ batch }),
      });

      if (!res.ok) {
        throw new Error(`Ingest failed (${res.status}): ${await res.text()}`);
      }

      const result = await res.json() as { successes?: unknown[]; errors?: unknown[] };
      const successes = result.successes?.length ?? 0;
      const errors = result.errors?.length ?? 0;

      if (errors > 0) {
        console.log(chalk.yellow(`⚠️  ${errors} error(s) in batch response`));
      }

      console.log(chalk.green(`✅ Trace ingested (${successes} success)`));
      console.log(chalk.gray(`   Trace ID: ${traceId}`));
      console.log(chalk.gray(`   Agent:    ${agentName} @ ${agentVersion}`));
      console.log('');
      console.log(
        chalk.cyan(
          `🔗 ${LANGFUSE_HOST}/trace/${traceId}`
        )
      );
    } catch (error) {
      console.error(
        chalk.red(
          `\n❌ ${error instanceof Error ? error.message : String(error)}`
        )
      );
      process.exit(1);
    }
  });

// ─── langfuse:link ───────────────────────────────────────────────────────────
langfuseCommand
  .command('link')
  .description('Print Langfuse dashboard URLs')
  .action(() => {
    console.log(chalk.blue('🔗 Langfuse Dashboard Links'));
    console.log(chalk.gray('─'.repeat(36) + '\n'));
    console.log(chalk.cyan(`Dashboard: ${LANGFUSE_HOST}`));
    console.log(chalk.cyan(`Traces:    ${LANGFUSE_HOST}/traces`));
    console.log(chalk.cyan(`Evals:     ${LANGFUSE_HOST}/evals`));
    console.log(chalk.cyan(`Prompts:   ${LANGFUSE_HOST}/prompts`));
    console.log(chalk.cyan(`Datasets:  ${LANGFUSE_HOST}/datasets`));
  });

// ─── langfuse:harvest ────────────────────────────────────────────────────────
// THE FLYWHEEL: pull high-quality production traces → seed LangSmith dataset
// Run nightly via GitLab scheduled pipeline: ossa langfuse harvest --to langsmith
langfuseCommand
  .command('harvest')
  .description('Harvest high-quality Langfuse traces and seed LangSmith eval dataset')
  .option('--days <n>', 'Look back N days for traces', '1')
  .option('--project <name>', 'Langfuse project / agent filter', 'ossa-agents')
  .option('--min-quality <n>', 'Min quality threshold 0–1 (filter low-latency successes)', '0.8')
  .option('--to <dest>', 'Destination: langsmith | file', 'langsmith')
  .option('--output <path>', 'Output file path (when --to file)', './harvested-examples.json')
  .option('--limit <n>', 'Max traces to harvest', '50')
  .option('--dry-run', 'Preview what would be harvested without pushing')
  .action(
    async (options: {
      days: string;
      project: string;
      minQuality: string;
      to: string;
      output: string;
      limit: string;
      dryRun?: boolean;
    }) => {
      console.log(chalk.blue('🌾 Langfuse Trace Harvest'));
      console.log(chalk.gray('─'.repeat(36) + '\n'));

      const { publicKey, secretKey } = getLangfuseCreds();
      const basicAuth = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');
      const days = parseInt(options.days);
      const limit = parseInt(options.limit);
      const minQuality = parseFloat(options.minQuality);
      const fromDate = new Date(Date.now() - days * 86400000).toISOString();

      console.log(chalk.gray(`Lookback: ${days} day(s) since ${fromDate}`));
      console.log(chalk.gray(`Filter:   success-only, max ${limit} traces`));
      console.log(chalk.gray(`Quality:  ≥ ${minQuality}`));
      console.log(chalk.gray(`Dest:     ${options.to}\n`));

      try {
        // 1. Fetch recent successful traces from Langfuse
        const tracesUrl = new URL(`${LANGFUSE_HOST}/api/public/traces`);
        tracesUrl.searchParams.set('limit', String(limit));
        tracesUrl.searchParams.set('fromTimestamp', fromDate);
        tracesUrl.searchParams.set('tags', 'ossa');

        const tracesRes = await fetch(tracesUrl.toString(), {
          headers: { Authorization: `Basic ${basicAuth}` },
        });

        if (!tracesRes.ok) {
          throw new Error(`Langfuse traces fetch failed (${tracesRes.status}): ${await tracesRes.text()}`);
        }

        const body = await tracesRes.json() as {
          data: Array<{
            id: string;
            name: string;
            input: unknown;
            output: unknown;
            scores?: Array<{ name: string; value: number }>;
            tags?: string[];
            metadata?: Record<string, unknown>;
            latency?: number;
          }>;
        };

        const traces = body.data || [];
        console.log(chalk.gray(`Retrieved ${traces.length} traces from Langfuse`));

        // 2. Filter for quality: non-null output, no error tags
        const quality = traces.filter((t) => {
          if (!t.output || !t.input) return false;
          if (t.tags?.includes('error')) return false;

          // Use score if available
          const scoreObj = t.scores?.find((s) => s.name === 'quality' || s.name === 'score' || s.name === 'correctness');
          if (scoreObj && scoreObj.value < minQuality) return false;

          return true;
        });

        console.log(chalk.gray(`Quality filter: ${quality.length} traces passed`));

        if (!quality.length) {
          console.log(chalk.yellow('⚠️  No high-quality traces found — nothing to harvest'));
          return;
        }

        // 3. Shape into LangSmith-compatible examples
        const examples = quality.map((t) => ({
          input: { input: t.input, agent: t.name },
          output: { output: t.output },
          metadata: {
            source: 'langfuse',
            trace_id: t.id,
            agent: t.name,
            harvested_at: new Date().toISOString(),
          },
        }));

        if (options.dryRun) {
          console.log(chalk.yellow(`\n⚠️  DRY RUN — would push ${examples.length} examples`));
          console.log(chalk.gray(JSON.stringify(examples[0], null, 2)));
          return;
        }

        if (options.to === 'file') {
          const { writeFileSync } = await import('fs');
          writeFileSync(options.output, JSON.stringify(examples, null, 2));
          console.log(chalk.green(`✅ Saved ${examples.length} examples to ${options.output}`));
          return;
        }

        if (options.to === 'langsmith') {
          const langsmithKey = process.env.LANGSMITH_API_KEY || process.env.LANGCHAIN_API_KEY;
          if (!langsmithKey) {
            console.error(chalk.red('❌ LANGSMITH_API_KEY not set'));
            process.exit(1);
          }

          const LANGSMITH_API_BASE = 'https://api.smith.langchain.com';
          const datasetName = options.project;

          // Ensure dataset exists
          const checkRes = await fetch(
            `${LANGSMITH_API_BASE}/datasets?name=${encodeURIComponent(datasetName)}`,
            { headers: { 'x-api-key': langsmithKey } }
          );
          const datasets = await checkRes.json() as Array<{ id: string }>;
          let datasetId: string;

          if (!datasets.length) {
            const createRes = await fetch(`${LANGSMITH_API_BASE}/datasets`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-api-key': langsmithKey },
              body: JSON.stringify({
                name: datasetName,
                description: `Auto-harvested OSSA production traces from Langfuse`,
              }),
            });
            const created = await createRes.json() as { id: string };
            datasetId = created.id;
            console.log(chalk.green(`✓ Created LangSmith dataset: ${datasetName}`));
          } else {
            datasetId = datasets[0].id;
          }

          // Bulk-add examples
          let added = 0;
          for (const example of examples) {
            const res = await fetch(`${LANGSMITH_API_BASE}/examples`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-api-key': langsmithKey },
              body: JSON.stringify({
                dataset_id: datasetId,
                inputs: example.input,
                outputs: example.output,
                metadata: example.metadata,
              }),
            });
            if (res.ok) added++;
          }

          console.log(chalk.green(`\n✅ Harvested ${added} traces → LangSmith dataset "${datasetName}"`));
          console.log(chalk.cyan(`🔗 https://smith.langchain.com`));
          console.log(chalk.gray('\nNext eval run will use these production examples as test cases.'));
        }
      } catch (error) {
        console.error(
          chalk.red(`\n❌ ${error instanceof Error ? error.message : String(error)}`)
        );
        process.exit(1);
      }
    }
  );
