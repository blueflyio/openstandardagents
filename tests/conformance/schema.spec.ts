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
    const ajv = new Ajv({ strict: false });
    addFormats(ajv);
    const emotion = JSON.parse(
      await readFile(join(repoRoot, 'spec/v0.5/extensions/emotion.schema.json'), 'utf8'),
    );
    ajv.addSchema(emotion);
    for (const p of paths) {
      const raw = await readFile(join(repoRoot, p), 'utf8');
      const schema = JSON.parse(raw);
      expect(ajv.compile(schema)).toBeTruthy();
    }
  });
});
