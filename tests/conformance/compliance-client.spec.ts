import { describe, expect, it } from 'vitest';
import { validateViaComplianceEngine } from '../../packages/policy/src/index.ts';

describe('compliance-engine client', () => {
  it('posts validate payload shape (mocked)', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ valid: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });

    try {
      const res = await validateViaComplianceEngine('https://compliance.example.test', {
        manifest: { apiVersion: 'ossa/v0.5.2', kind: 'Agent', metadata: { name: 'x' } },
      });
      expect(res.valid).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
