/**
 * Langfuse CLI Commands
 *
 * Connect OSSA agents to Langfuse LLM observability.
 * Ping dashboard, emit test traces, configure trace env vars.
 *
 * SOLID: Single Responsibility — Langfuse integration only
 * Credentials:
 *   LANGFUSE_PUBLIC_KEY  (source ~/.tokens/langfuse_public.token)
 *   LANGFUSE_SECRET_KEY  (source ~/.tokens/langfuse_secret.token)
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
        '❌ Langfuse keys not set. Run:\n' +
          '   export LANGFUSE_PUBLIC_KEY=$(cat ~/.tokens/langfuse_public.token)\n' +
          '   export LANGFUSE_SECRET_KEY=$(cat ~/.tokens/langfuse_secret.token)'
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
      console.log(chalk.cyan(`set -x LANGFUSE_PUBLIC_KEY (cat ~/.tokens/langfuse_public.token)`));
      console.log(chalk.cyan(`set -x LANGFUSE_SECRET_KEY (cat ~/.tokens/langfuse_secret.token)`));
      console.log(chalk.cyan(`set -x LANGFUSE_RELEASE "ossa-$(date +%Y%m%d)"`));
    } else {
      console.log(chalk.cyan(`export LANGFUSE_HOST="${LANGFUSE_HOST}"`));
      console.log(chalk.cyan(`export LANGFUSE_PUBLIC_KEY=$(cat ~/.tokens/langfuse_public.token)`));
      console.log(chalk.cyan(`export LANGFUSE_SECRET_KEY=$(cat ~/.tokens/langfuse_secret.token)`));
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
