import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const cliPackageDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(cliPackageDir, '../..');
const cliPath = join(cliPackageDir, 'dist/cli.js');

// CI's test stage runs before build, so dist/cli.js may not exist yet here —
// build it ourselves rather than depending on job ordering. The "..." suffix
// is required: cli depends on workspace:* siblings (discovery/identity/
// validator) whose own dist/ must exist first, or esbuild fails to resolve
// them with "Could not resolve '@bluefly/ossa-discovery'" even though the
// workspace symlinks themselves are present and correct.
beforeAll(() => {
  if (!existsSync(cliPath)) {
    execFileSync('pnpm', ['--filter', '@bluefly/ossa-cli...', 'run', 'build'], {
      cwd: repoRoot,
      stdio: 'pipe',
    });
  }
}, 60_000);

// Regression: two independently-added commands were both registered as `export`
// (OpenClaw platform export vs. perfect-agent bundle export), which crashes
// commander at startup with "cannot add command 'export' as already have
// command 'export'" — before any command even runs. --help/--version alone
// were enough to crash the CLI entirely.
describe('CLI startup', () => {
  it('does not crash on --version', () => {
    const out = execFileSync('node', [cliPath, '--version'], { encoding: 'utf-8' });
    expect(out.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('does not crash on --help and lists no duplicate command names', () => {
    const out = execFileSync('node', [cliPath, '--help'], { encoding: 'utf-8' });
    const commandNames = [...out.matchAll(/^  (\S+)/gm)].map(m => m[1]);
    const duplicates = commandNames.filter((name, i) => commandNames.indexOf(name) !== i);
    expect(duplicates).toEqual([]);
  });
});
