/**
 * OSSA v0.5 Zod: advisor_pattern + LLM block contract tests.
 */

import 'reflect-metadata';
import { describe, it, expect } from '@jest/globals';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { OssaAgentSchema } from '../../../src/types/generated/ossa-0.5.1.zod.js';
import { ValidationZodService } from '../../../src/services/validation-zod.service.js';
import { SchemaRepository } from '../../../src/repositories/schema.repository.js';

describe('OSSA v0.5 Zod (advisor_pattern)', () => {
  const examplePath = path.join(
    __dirname,
    '../../../spec/reference/reference-agents/advisor-pattern-example/manifest.ossa.yaml'
  );

  it('accepts advisor-pattern-example manifest', () => {
    const raw = fs.readFileSync(examplePath, 'utf8');
    const doc = yaml.load(raw) as unknown;
    const result = OssaAgentSchema.safeParse(doc);
    expect(result.success).toBe(true);
  });

  it('accepts minimal v0.5 Agent without advisor_pattern', () => {
    const doc = {
      apiVersion: 'ossa/v0.5',
      kind: 'Agent',
      metadata: { name: 'minimal' },
      spec: {
        role: 'Do nothing.',
        llm: { provider: 'anthropic', model: 'claude-haiku-4' },
      },
    };
    const result = OssaAgentSchema.safeParse(doc);
    expect(result.success).toBe(true);
  });

  it('accepts routing cascade without advisor_pattern', () => {
    const doc = {
      apiVersion: 'ossa/v0.5.2',
      kind: 'Agent',
      metadata: { name: 'route-only' },
      spec: {
        llm: { provider: 'anthropic', model: 'claude-sonnet-4-20250514' },
        token_efficiency: {
          routing: {
            strategy: 'cost_optimized',
            cascade: ['haiku', 'sonnet', 'opus'],
            complexity_threshold: [0.3, 0.7],
          },
        },
      },
    };
    const result = OssaAgentSchema.safeParse(doc);
    expect(result.success).toBe(true);
  });

  it('ValidationZodService validates advisor example via 0.5.2 apiVersion fallback', async () => {
    const raw = fs.readFileSync(examplePath, 'utf8');
    const doc = yaml.load(raw) as Record<string, unknown>;
    doc.apiVersion = 'ossa/v0.5.2';
    const repo = new SchemaRepository();
    const svc = new ValidationZodService(repo);
    const result = await svc.validate(doc);
    expect(result.valid).toBe(true);
  });

  it('rejects advisor_pattern.enabled without advisor provider/model', () => {
    const doc = {
      apiVersion: 'ossa/v0.5',
      kind: 'Agent',
      metadata: { name: 'bad-advisor' },
      spec: {
        llm: {
          provider: 'anthropic',
          model: 'claude-sonnet-4-20250514',
          advisor_pattern: {
            enabled: true,
          },
        },
      },
    };
    const result = OssaAgentSchema.safeParse(doc);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths.some((p) => p.includes('advisor'))).toBe(true);
    }
  });
});
