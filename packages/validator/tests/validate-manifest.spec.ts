/**
 * Regression coverage for the OSSA schema gate. These are the exact
 * fail-closed behaviors the CLI's `validate`/`export` commands depend on
 * (packages/cli/src/cli.ts calls validateManifestFile and refuses to
 * proceed on !result.valid).
 */
import { describe, it, expect } from 'vitest';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateManifestFile } from '../src/index.js';

async function withTempManifest(yaml: string, fn: (path: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'ossa-validator-test-'));
  const path = join(dir, 'manifest.ossa.yaml');
  await writeFile(path, yaml, 'utf8');
  try {
    await fn(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const VALID_MINIMAL = `
apiVersion: ossa/v0.5
kind: Agent
metadata:
  name: agent-minimal
  version: 1.0.0
spec:
  llm:
    provider: openai
    model: gpt-4o
`;

describe('validateManifestFile — fail-closed contract', () => {
  it('accepts a valid minimal manifest', async () => {
    await withTempManifest(VALID_MINIMAL, async (path) => {
      const result = await validateManifestFile(path);
      expect(result.valid).toBe(true);
    });
  });

  it('rejects an unsupported apiVersion', async () => {
    const yaml = VALID_MINIMAL.replace('ossa/v0.5', 'ossa/v99.99');
    await withTempManifest(yaml, async (path) => {
      const result = await validateManifestFile(path);
      expect(result.valid).toBe(false);
    });
  });

  it('rejects an invalid kind', async () => {
    const yaml = VALID_MINIMAL.replace('kind: Agent', 'kind: NotARealKind');
    await withTempManifest(yaml, async (path) => {
      const result = await validateManifestFile(path);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.path.includes('kind'))).toBe(true);
    });
  });

  it('rejects a manifest missing canonical identity (metadata.name)', async () => {
    const yaml = `
apiVersion: ossa/v0.5
kind: Agent
metadata:
  version: 1.0.0
spec:
  llm:
    provider: openai
    model: gpt-4o
`;
    await withTempManifest(yaml, async (path) => {
      const result = await validateManifestFile(path);
      expect(result.valid).toBe(false);
    });
  });
});
