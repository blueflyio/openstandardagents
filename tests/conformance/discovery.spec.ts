import { describe, expect, it } from 'vitest';
import { loadWellKnownFromRepo } from '../../packages/discovery/src/index.ts';
import { join } from 'node:path';

describe('well-known ossa.json', () => {
  it('loads from repo', async () => {
    const repoRoot = join(import.meta.dirname, '../..');
    const doc = await loadWellKnownFromRepo(repoRoot);
    expect(doc.version).toBe('0.5.2');
    expect(doc.schemas.agent).toContain('spec/v0.5/agent.schema.json');
  });
});
