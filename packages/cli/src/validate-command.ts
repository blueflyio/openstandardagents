import type { Command } from 'commander';
import { validateManifestFile } from '@bluefly/ossa-validator';
import { glob, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/** Output sinks for the validate command (injectable so tests can capture stdout/stderr in-process). */
export type CliIO = {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
  /** Record the process exit code without terminating (lets buffered stdout flush). */
  setExitCode: (code: number) => void;
};

export const processIO: CliIO = {
  stdout: (chunk) => {
    process.stdout.write(chunk);
  },
  stderr: (chunk) => {
    process.stderr.write(chunk);
  },
  setExitCode: (code) => {
    process.exitCode = code;
  },
};

type ValidateBatchRow = {
  path: string;
  valid: boolean;
  errors?: Array<{ path: string; message: string }>;
};

export function registerValidateCommand(program: Command, io: CliIO = processIO): Command {
  return program
    .command('validate')
    .argument('[manifest]', 'Path to .ossa.yaml manifest (omit when using --glob)')
    .description('Validate manifest against spec/v0.5 schemas')
    .option('-g, --glob <pattern>', 'Validate all manifests matching glob under --cwd')
    .option('--cwd <dir>', 'Base directory for --glob', process.cwd())
    .option('-r, --report <path>', 'Write JSON report (batch mode)')
    .option(
      '--json',
      'Write exactly one JSON document to stdout (diagnostics go to stderr); exit 0 if valid, 1 if not',
    )
    .action(
      async (
        manifest: string | undefined,
        opts: { glob?: string; cwd?: string; report?: string; json?: boolean },
      ) => {
        const json = opts.json === true;
        // In --json mode every failure (usage, unreadable file, YAML parse error) must still yield a single
        // JSON document on stdout and a non-zero exit, so machine consumers (e.g. ossa-deploy) never see
        // empty or non-JSON stdout.
        const failJson = (path: string | null, message: string) => {
          io.stderr(`${message}\n`);
          io.stdout(
            `${JSON.stringify({ path, valid: false, errors: [{ path: '', message }] }, null, 2)}\n`,
          );
          io.setExitCode(1);
        };

        if (opts.glob && manifest) {
          if (json) return failJson(null, 'use either [manifest] or --glob, not both');
          throw new Error('use either [manifest] or --glob, not both');
        }
        if (!opts.glob && !manifest) {
          if (json) return failJson(null, 'required: [manifest] path or --glob <pattern>');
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
                io.stderr(`${path}: ${err.path}: ${err.message}\n`);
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

          if (json) {
            io.stdout(`${JSON.stringify(report, null, 2)}\n`);
            io.setExitCode(hadFailure ? 1 : 0);
            return;
          }
          if (hadFailure) {
            io.setExitCode(1);
            return;
          }
          io.stdout(`validated ${summary.total} manifest(s)\n`);
          return;
        }

        if (json) {
          const path = resolve(manifest!);
          let result: Awaited<ReturnType<typeof validateManifestFile>>;
          try {
            result = await validateManifestFile(path);
          } catch (err) {
            return failJson(path, err instanceof Error ? err.message : String(err));
          }
          const errors = result.valid
            ? []
            : result.errors.map((e) => ({ path: e.path, message: e.message }));
          for (const err of errors) {
            io.stderr(`${err.path}: ${err.message}\n`);
          }
          io.stdout(`${JSON.stringify({ path, valid: result.valid, errors }, null, 2)}\n`);
          io.setExitCode(result.valid ? 0 : 1);
          return;
        }

        const result = await validateManifestFile(manifest!);
        if (!result.valid) {
          for (const err of result.errors) {
            io.stderr(`${err.path}: ${err.message}\n`);
          }
          io.setExitCode(1);
          return;
        }
        io.stdout('valid\n');
      },
    );
}
