import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Guard for the 0.5.6 defect: every bare module specifier in the shipped JS must be a runtime
// dependency (dependencies/peerDependencies) of the published root package, or a Node builtin.
// Runs only after `pnpm build` (release:check / prepublishOnly build first).
const repoRoot = join(import.meta.dirname, '../..');
const builtCli = join(repoRoot, 'packages/cli/dist/cli.js');

// Optional requires wrapped in try/catch inside bundled third-party code (node-fetch's `encoding`).
const OPTIONAL = new Set(['encoding']);

function packageName(spec: string): string {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
}

describe.skipIf(!existsSync(builtCli))('published package declares every runtime import', () => {
  it('has no undeclared bare imports in shipped files', () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const declared = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ]);
    const packed = JSON.parse(
      execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
        cwd: repoRoot,
        encoding: 'utf8',
      }),
    ) as Array<{ files: Array<{ path: string }> }>;
    const jsFiles = packed[0]!.files.map((f) => f.path).filter((p) => /\.(m?js|cjs)$/.test(p));
    expect(jsFiles).toContain('packages/cli/dist/cli.js');

    const re =
      /(?:\bfrom\s*|\bimport\s*\(\s*|\b(?:__)?require\d*\s*\(\s*|^\s*import\s+)["']([^"'./][^"']*)["']/gm;
    const undeclared: string[] = [];
    for (const file of jsFiles) {
      const src = readFileSync(join(repoRoot, file), 'utf8');
      for (const m of src.matchAll(re)) {
        const spec = m[1]!;
        const name = packageName(spec.replace(/^node:/, ''));
        if (spec.startsWith('node:') || builtinModules.includes(name)) continue;
        if (OPTIONAL.has(name) || declared.has(name)) continue;
        undeclared.push(`${name} (${file})`);
      }
    }
    expect([...new Set(undeclared)]).toEqual([]);
  });
});
