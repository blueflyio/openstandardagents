import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateManifestFile } from '../../packages/validator/src/index.ts';

const agentsRoot =
  process.env.OSSA_AGENTS_ROOT ??
  join(import.meta.dirname, '../../../agents');

const candidateManifests = [
  'agents/@blu/agent.ossa.yaml',
  '.agents/agents/@blu/agent.ossa.yaml',
];

const canonicalManifests = candidateManifests.filter((rel) =>
  existsSync(join(agentsRoot, rel)),
);

const agentsRootExists = existsSync(agentsRoot);

describe.skipIf(!agentsRootExists)('WORKING_DEMOs/agents production manifests', () => {
  it('agents root exists', () => {
    expect(agentsRootExists).toBe(true);
  });

  for (const rel of canonicalManifests) {
    it(`validates ${rel}`, async () => {
      const path = join(agentsRoot, rel);
      expect(existsSync(path), `missing ${path}`).toBe(true);
      const result = await validateManifestFile(path);
      expect(result.valid, JSON.stringify(result.errors, null, 2)).toBe(true);
    });
  }
});
