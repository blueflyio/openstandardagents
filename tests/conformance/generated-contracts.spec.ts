import { describe, expect, it } from 'vitest';
import type { operations } from '../../packages/validator/codegen/invocation.openapi';
import { AgentManifestJsonSchema } from '../../packages/validator/codegen/agent.schema.zod';

describe('generated contracts', () => {
  it('types cover validateManifest operation', () => {
    type Op = operations['validateManifest'];
    const _check: Op extends { requestBody: unknown } ? true : never = true;
    expect(_check).toBe(true);
  });

  it('agent zod rejects empty manifest', () => {
    const r = AgentManifestJsonSchema.safeParse({});
    expect(r.success).toBe(false);
  });
});
