import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Command } from 'commander';
import { describe, expect, it } from 'vitest';
import { registerValidateCommand } from '../../packages/cli/src/validate-command.ts';

// Contract consumed by ossa-deploy (`ossa validate <path> --json`): stdout is exactly one JSON document,
// human diagnostics go to stderr, exit code 0 = valid, non-zero = invalid.
const repoRoot = join(import.meta.dirname, '../..');
const validManifest = join(repoRoot, 'examples/duadp/minimal-duadp-protocol.ossa.yaml');
const invalidManifest = join(repoRoot, 'tests/fixtures/cli/invalid-agent.ossa.yaml');
const missingManifest = join(repoRoot, 'tests/fixtures/cli/does-not-exist.ossa.yaml');
const builtCli = join(repoRoot, 'packages/cli/dist/cli.js');

type JsonResult = {
  path: string;
  valid: boolean;
  errors: Array<{ path: string; message: string }>;
};

async function runInProcess(args: string[]) {
  let stdout = '';
  let stderr = '';
  let exitCode = 0;
  const program = new Command().name('ossa').exitOverride();
  program.configureOutput({
    writeOut: (s) => {
      stdout += s;
    },
    writeErr: (s) => {
      stderr += s;
    },
  });
  registerValidateCommand(program, {
    stdout: (s) => {
      stdout += s;
    },
    stderr: (s) => {
      stderr += s;
    },
    setExitCode: (c) => {
      exitCode = c;
    },
  });
  try {
    await program.parseAsync(['node', 'ossa', ...args]);
  } catch (err) {
    stderr += String(err);
    exitCode = 1;
  }
  return { stdout, stderr, exitCode };
}

describe('ossa validate --json (in-process)', () => {
  it('valid manifest: stdout is one JSON document with valid=true, exit 0', async () => {
    const { stdout, stderr, exitCode } = await runInProcess(['validate', validManifest, '--json']);
    expect(stderr).toBe('');
    expect(exitCode).toBe(0);
    const doc = JSON.parse(stdout) as JsonResult;
    expect(doc).toEqual({ path: validManifest, valid: true, errors: [] });
  });

  it('invalid manifest: stdout is one JSON document with errors, exit non-zero', async () => {
    const { stdout, exitCode } = await runInProcess(['validate', invalidManifest, '--json']);
    expect(exitCode).not.toBe(0);
    const doc = JSON.parse(stdout) as JsonResult;
    expect(doc.valid).toBe(false);
    expect(doc.path).toBe(invalidManifest);
    expect(doc.errors.length).toBeGreaterThan(0);
    expect(doc.errors.some((e) => e.message.includes("'name'"))).toBe(true);
  });

  it('unreadable manifest: still one JSON document on stdout, exit non-zero', async () => {
    const { stdout, exitCode } = await runInProcess(['validate', missingManifest, '--json']);
    expect(exitCode).not.toBe(0);
    const doc = JSON.parse(stdout) as JsonResult;
    expect(doc.valid).toBe(false);
    expect(doc.errors[0]?.message).toMatch(/ENOENT/);
  });

  it('--glob --json: stdout is the batch report as one JSON document', async () => {
    const { stdout, exitCode } = await runInProcess([
      'validate',
      '--glob',
      '{examples/duadp/*.ossa.yaml,tests/fixtures/cli/*.ossa.yaml}',
      '--cwd',
      repoRoot,
      '--json',
    ]);
    expect(exitCode).toBe(1);
    const doc = JSON.parse(stdout) as { summary: { total: number; passed: number; failed: number } };
    expect(doc.summary).toEqual({ total: 2, passed: 1, failed: 1 });
  });

  it('without --json, human output is unchanged', async () => {
    const ok = await runInProcess(['validate', validManifest]);
    expect(ok).toMatchObject({ stdout: 'valid\n', exitCode: 0 });
    const bad = await runInProcess(['validate', invalidManifest]);
    expect(bad.stdout).toBe('');
    expect(bad.exitCode).toBe(1);
    expect(bad.stderr).toContain("must have required property 'name'");
  });
});

// End-to-end against the bundled bin (what npm users and ossa-deploy execute). Requires `pnpm build`.
describe.skipIf(!existsSync(builtCli))('ossa validate --json (built bin, subprocess)', () => {
  const run = (manifest: string) =>
    spawnSync(process.execPath, [builtCli, 'validate', manifest, '--json'], { encoding: 'utf8' });

  it('valid manifest: JSON-only stdout, exit 0', () => {
    const r = run(validManifest);
    expect(r.status, r.stderr).toBe(0);
    expect((JSON.parse(r.stdout) as JsonResult).valid).toBe(true);
  });

  it('invalid manifest: JSON-only stdout, exit 1', () => {
    const r = run(invalidManifest);
    expect(r.status).toBe(1);
    expect((JSON.parse(r.stdout) as JsonResult).valid).toBe(false);
  });
});
