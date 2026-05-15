import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateManifestFile } from '../../packages/validator/src/index.ts';

const repoRoot = join(import.meta.dirname, '../..');
const exampleDirs = [
  'minimal-agent',
  'workflow-example',
  'did-web-agent',
  'policy-bound-agent',
];

describe('canonical conformance examples', () => {
  for (const dir of exampleDirs) {
    it(`validates examples/${dir}`, async () => {
      const base = join(repoRoot, 'examples', dir);
      const files = await readdir(base);
      const manifest = files.find((f) => f.endsWith('.ossa.yaml') || f.endsWith('.ossa.yml'));
      expect(manifest).toBeTruthy();
      const result = await validateManifestFile(join(base, manifest!));
      expect(result.valid, JSON.stringify(result.errors)).toBe(true);
    });
  }
});
