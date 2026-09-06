#!/usr/bin/env node
import { Command } from 'commander';
import { fetchWellKnown, loadWellKnownFromRepo } from '@bluefly/ossa-discovery';
import { resolveDid } from '@bluefly/ossa-identity';
import { validateManifestFile, validateRepo, auditRepo } from '@bluefly/ossa-validator';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePerfectAgentBundle } from './perfect-agent-export.js';
import { parse as parseYaml } from 'yaml';
import { OpenClawConverter, type OssaAgentManifest } from './openclaw-converter.js';

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'spec/v0.5/agent.schema.json'))) {
      return dir;
    }
    dir = join(dir, '..');
  }
  return join(startDir, '../../..');
}

const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)));

// Single version authority: the published @bluefly/openstandardagents root
// package.json, not a second hardcoded literal here or in packages/cli's own
// (private, unpublished) package.json.
function resolveCliVersion(): string {
  try {
    const raw = readFileSync(join(repoRoot, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? '0.0.0-unknown';
  } catch {
    return '0.0.0-unknown';
  }
}

const program = new Command();
program.name('ossa').description('OSSA v0.5 standards CLI').version(resolveCliVersion());

type ValidateBatchRow = {
  path: string;
  valid: boolean;
  errors?: Array<{ path: string; message: string }>;
};

program
  .command('validate')
  .argument('[manifest]', 'Path to .ossa.yaml manifest (omit when using --glob)')
  .description('Validate manifest against spec/v0.5 schemas')
  .option('-g, --glob <pattern>', 'Validate all manifests matching glob under --cwd')
  .option('--cwd <dir>', 'Base directory for --glob', process.cwd())
  .option('-r, --report <path>', 'Write JSON report (batch mode)')
  .action(
    async (
      manifest: string | undefined,
      opts: { glob?: string; cwd?: string; report?: string },
    ) => {
      if (opts.glob && manifest) {
        throw new Error('use either [manifest] or --glob, not both');
      }
      if (!opts.glob && !manifest) {
        program.error('required: [manifest] path or --glob <pattern>');
      }

      if (opts.glob) {
        const cwd = resolve(opts.cwd ?? process.cwd());
        const matched: string[] = [];
        for await (const rel of glob(opts.glob, { cwd })) {
          matched.push(resolve(cwd, rel));
        }
        matched.sort();

        const rows: ValidateBatchRow[] = [];
        let hadFailure = false;
        for (const path of matched) {
          const result = await validateManifestFile(path);
          if (!result.valid) {
            hadFailure = true;
            rows.push({
              path,
              valid: false,
              errors: result.errors.map((e) => ({
                path: e.path,
                message: e.message,
              })),
            });
            for (const err of result.errors) {
              process.stderr.write(`${path}: ${err.path}: ${err.message}\n`);
            }
          } else {
            rows.push({ path, valid: true });
          }
        }

        const summary = {
          total: rows.length,
          passed: rows.filter((r) => r.valid).length,
          failed: rows.filter((r) => !r.valid).length,
        };

        const report = {
          summary,
          results: rows,
        };

        if (opts.report) {
          await writeFile(opts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
        }

        if (hadFailure) {
          process.exit(1);
        }
        process.stdout.write(`validated ${summary.total} manifest(s)\n`);
        return;
      }

      const result = await validateManifestFile(manifest!);
      if (!result.valid) {
        for (const err of result.errors) {
          process.stderr.write(`${err.path}: ${err.message}\n`);
        }
        process.exit(1);
      }
      process.stdout.write('valid\n');
    },
  );

const SUPPORTED_EXPORT_PLATFORMS = ['openclaw'] as const;

program
  .command('export')
  .argument('<manifest>', 'Path to .ossa.yaml manifest')
  .description('Export an OSSA manifest to a target platform projection')
  .requiredOption(
    '--platform <name>',
    `Target platform (supported: ${SUPPORTED_EXPORT_PLATFORMS.join(', ')})`,
  )
  .option('-o, --output <path>', 'Write projection JSON to this path instead of stdout')
  .action(async (manifest: string, opts: { platform: string; output?: string }) => {
    if (!SUPPORTED_EXPORT_PLATFORMS.includes(opts.platform as (typeof SUPPORTED_EXPORT_PLATFORMS)[number])) {
      program.error(
        `unsupported platform "${opts.platform}" (supported: ${SUPPORTED_EXPORT_PLATFORMS.join(', ')})`,
      );
    }

    const result = await validateManifestFile(manifest);
    if (!result.valid) {
      for (const err of result.errors) {
        process.stderr.write(`${err.path}: ${err.message}\n`);
      }
      program.error('manifest failed validation - export refused (fail closed)');
    }

    const raw = await readFile(manifest, 'utf8');
    const parsed = parseYaml(raw) as OssaAgentManifest;

    const converter = new OpenClawConverter();
    const json = converter.generateJSON(parsed);

    if (opts.output) {
      await writeFile(opts.output, `${json}\n`, 'utf8');
      process.stdout.write(`wrote ${opts.output}\n`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  });

program
  .command('export-bundle')
  .argument('<manifest>', 'Path to .ossa.yaml manifest')
  .description('Export perfect-agent bundle (AGENTS.md, SKILL.md, agent-card.json, MCP stub, evals, governance)')
  .option('-o, --output <dir>', 'Output directory', 'dist/perfect-agent')
  .action(async (manifest: string, opts: { output: string }) => {
    const manifestPath = resolve(manifest);
    const result = await validateManifestFile(manifestPath);
    if (!result.valid) {
      for (const err of result.errors) {
        process.stderr.write(`${err.path}: ${err.message}\n`);
      }
      process.exit(1);
    }
    const outputDir = resolve(opts.output);
    const written = await writePerfectAgentBundle(manifestPath, outputDir);
    process.stdout.write(`${JSON.stringify({ output: outputDir, files: written }, null, 2)}\n`);
  });

program
  .command('validate-spec')
  .description('Print well-known OSSA spec pointers from this repo')
  .action(async () => {
    const doc = await loadWellKnownFromRepo(repoRoot);
    process.stdout.write(`${JSON.stringify(doc, null, 2)}\n`);
  });

program
  .command('discover')
  .argument('<origin>', 'HTTPS origin (e.g. https://openstandardagents.org)')
  .description('Fetch /.well-known/ossa.json from an origin')
  .action(async (origin: string) => {
    const doc = await fetchWellKnown(origin);
    process.stdout.write(`${JSON.stringify(doc, null, 2)}\n`);
  });

program
  .command('lint-openapi')
  .description('Lint spec/v0.5/invocation.openapi.yaml with Spectral')
  .action(() => {
    const specPath = join(repoRoot, 'spec/v0.5/invocation.openapi.yaml');
    const ruleset = join(repoRoot, '.spectral.yml');
    if (!existsSync(specPath)) {
      throw new Error(`missing ${specPath}`);
    }
    if (!existsSync(ruleset)) {
      throw new Error(`missing ${ruleset}`);
    }
    execSync('pnpm validate:openapi', {
      cwd: repoRoot,
      stdio: 'inherit',
      env: process.env,
    });
  });

program
  .command('resolve-did')
  .argument('<did>', 'did:web:... identifier')
  .description('Resolve a DID document')
  .action(async (did: string) => {
    const doc = await resolveDid(did);
    process.stdout.write(`${JSON.stringify(doc, null, 2)}\n`);
  });

program
  .command('evaluate-repo')
  .argument('[repo]', 'Path to the repository root', process.cwd())
  .description('Evaluates the repository against governance policies')
  .option('--json', 'Output results in JSON format')
  .action((repo: string, opts: { json?: boolean }) => {
    const result = validateRepo(resolve(repo));
    const audit = auditRepo(resolve(repo));

    if (opts.json) {
      process.stdout.write(JSON.stringify({
        metadata: result.metadata,
        inventory: result.inventory,
        findings: result.findings,
        gitState: result.gitState,
        ledger: result.ledger,
        auditResult: audit,
        recommendedAction: result.recommendedAction
      }, null, 2) + '\n');
    } else {
      process.stdout.write('==========================================\n');
      process.stdout.write('OSSA REPOSITORY EVALUATION REPORT\n');
      process.stdout.write('==========================================\n\n');
      
      process.stdout.write(`Validator:       ${result.metadata.validatorVersion}\n`);
      process.stdout.write(`Policy:          ${result.metadata.policyIdentity}\n`);
      process.stdout.write(`Ruleset Hash:    ${result.metadata.rulesetHash}\n\n`);

      process.stdout.write('DIRECTORY INVENTORY:\n');
      result.inventory.forEach(inv => {
        process.stdout.write(`  [${inv.classification}] ${inv.name} (${inv.trackedState})\n`);
      });
      
      process.stdout.write('\nFINDINGS:\n');
      if (result.findings.length === 0) {
        process.stdout.write('  No violations found. Repository is compliant.\n');
      } else {
        result.findings.forEach(f => {
          const catName = f.category && f.name ? `[${f.category}::${f.name}] ` : '';
          const repairInfo = `(Repairable: ${f.repairable ? 'Y' : 'N'}, Review: ${f.requiresOwnerReview ? 'Y' : 'N'})`;
          process.stdout.write(`  [${f.rule}] ${catName}[${f.severity}] ${f.directory ? f.directory + ': ' : ''}${f.message} ${repairInfo}\n`);
        });
      }

      process.stdout.write('\nGIT STATE:\n');
      process.stdout.write(`  Recovery Risk:       ${result.gitState?.recoveryRisk || 'UNKNOWN'}\n`);
      process.stdout.write(`  Decision Risk:       ${result.gitState?.decisionRisk || 'UNKNOWN'}\n`);
      if (result.gitState && result.gitState.protectedBranches.length > 0) {
        process.stdout.write(`  Protected Branches:  ${result.gitState.protectedBranches.join(', ')}\n`);
      }
      process.stdout.write(`  Local-only branches: ${result.gitState?.localOnlyBranches || 0}\n`);
      process.stdout.write(`  Local-only commits:  ${result.gitState?.localOnlyCommits || 0}\n`);
      process.stdout.write(`  Stashes:             ${result.gitState?.stashes || 0}\n`);

      process.stdout.write('\nAUDIT SCORES:\n');
      process.stdout.write(`  Repository Score:    ${audit.repositoryScore}\n`);
      process.stdout.write(`  Contract Compliance: ${audit.contractComplianceScore}\n`);
      process.stdout.write(`  Slop Risk Score:     ${audit.slopRiskScore}\n`);
      process.stdout.write(`  Mutation Risk Score: ${audit.mutationRiskScore}\n`);
      
      process.stdout.write('\nRECOMMENDED ACTION:\n');
      process.stdout.write(`  ${result.recommendedAction}\n\n`);
    }
    
    const hasFatals = result.findings.some(f => f.severity === 'FATAL');
    const hasErrors = result.findings.some(f => f.severity === 'ERROR');
    const hasCriticals = result.findings.some(f => f.severity === 'CRITICAL');
    if (hasFatals || hasErrors || hasCriticals) {
      process.exit(1);
    }
  });

program
  .command('emit-receipt')
  .argument('[repo]', 'Path to the repository root', process.cwd())
  .description('Generate an engineering receipt from the evaluated repository ledger')
  .action(async (repo: string) => {
    const result = validateRepo(resolve(repo));
    const audit = auditRepo(resolve(repo));
    
    // Receipt logic: Summarize the ledger into a standard receipt artifact
    const receiptLines = [
      `# Engineering Receipt: ${resolve(repo)}`,
      `**Date:** ${new Date().toISOString()}`,
      `**Engine:** ${result.metadata.validatorVersion}`,
      `**Ruleset Hash:** ${result.metadata.rulesetHash}`,
      ``,
      `## Ledger Summary`,
      `- **Target:** ${result.ledger.target}`,
      `- **Total Evidence Nodes:** ${result.ledger.evidence.length}`,
      `- **Evaluated At:** ${result.ledger.evaluation_time}`,
      ``,
      `## Health & Compliance`,
      `- **Repository Score:** ${audit.repositoryScore}`,
      `- **Contract Compliance:** ${audit.contractComplianceScore}`,
      `- **Mutation Risk:** ${audit.mutationRiskScore}`,
      ``,
      `## Findings`
    ];

    if (result.findings.length === 0) {
      receiptLines.push('No critical findings detected.');
    } else {
      result.findings.forEach(f => {
        receiptLines.push(`- **[${f.rule}] ${f.severity}:** ${f.message}`);
      });
    }

    process.stdout.write(receiptLines.join('\n') + '\n');
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  process.stderr.write(`${String(err)}\n`);
  process.exit(1);
});
