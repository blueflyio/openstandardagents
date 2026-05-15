import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateManifestFile } from '../../packages/validator/src/index.ts';

const agentsRoot =
  process.env.OSSA_AGENTS_ROOT ??
  join(import.meta.dirname, '../../../../agents');

describe('WORKING_DEMOs/agents conformance', () => {
  it('validates a sample @blu manifest when agents root exists', async () => {
    const sample = join(agentsRoot, 'agents/@blu/operator.ossa.yaml');
    if (!existsSync(sample)) {
      return;
    }
    const result = await validateManifestFile(sample);
    expect(result.valid, JSON.stringify(result.errors)).toBe(true);
  });
});
