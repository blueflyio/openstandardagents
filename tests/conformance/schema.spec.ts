import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const repoRoot = join(import.meta.dirname, '../..');

describe('spec/v0.5 schemas compile', () => {
  it('compiles core schemas with ajv', async () => {
    const paths = [
      'spec/v0.5/agent.schema.json',
      'spec/v0.5/workflow.schema.json',
      'spec/v0.5/registry.schema.json',
      'spec/v0.5/policy-binding.schema.json',
    ];
    const extensionRefs = [
      'spec/v0.5/extensions/emotion.schema.json',
      'spec/v0.5/extensions/cognition/cognition.schema.json',
      'spec/v0.5/extensions/governance/governance.schema.json',
      'spec/v0.5/extensions/identity/identity.schema.json',
      'spec/v0.5/extensions/mcp/mcp.schema.json',
      'spec/v0.5/extensions/a2a/a2a.schema.json',
      'spec/v0.5/extensions/memory/governed-memory.schema.json',
    ];
    const ajv = new Ajv({ strict: false });
    addFormats(ajv);
    for (const ext of extensionRefs) {
      const schema = JSON.parse(await readFile(join(repoRoot, ext), 'utf8'));
      ajv.addSchema(schema);
    }
    for (const p of paths) {
      const raw = await readFile(join(repoRoot, p), 'utf8');
      const schema = JSON.parse(raw);
      expect(ajv.compile(schema)).toBeTruthy();
    }
  });
});
