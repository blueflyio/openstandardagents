#!/usr/bin/env node
import { Command } from 'commander';
import { fetchWellKnown, loadWellKnownFromRepo } from '@bluefly/ossa-discovery';
import { resolveDid } from '@bluefly/ossa-identity';
import { validateManifestFile } from '@bluefly/ossa-validator';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const program = new Command();
program.name('ossa').description('OSSA v0.5 standards CLI').version('0.5.2');

program
  .command('validate')
  .argument('<manifest>', 'Path to .ossa.yaml manifest')
  .description('Validate manifest against spec/v0.5 schemas')
  .action(async (manifest: string) => {
    const result = await validateManifestFile(manifest);
    if (!result.valid) {
      for (const err of result.errors) {
        process.stderr.write(`${err.path}: ${err.message}\n`);
      }
      process.exit(1);
    }
    process.stdout.write('valid\n');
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

program.parseAsync(process.argv).catch((err: unknown) => {
  process.stderr.write(`${String(err)}\n`);
  process.exit(1);
});
