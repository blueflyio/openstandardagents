import { describe, it, expect } from '@jest/globals';
import * as fs from 'fs';
import * as path from 'path';
import Ajv from 'ajv';

describe('OSSA Schema Extensions', () => {
  let schema: any;
  let ajv: Ajv;

  beforeAll(() => {
    const schemaPath = path.resolve(__dirname, '../../spec/v0.5/agent.schema.json');
    schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    ajv = new Ajv({ strict: false });
  });

  it('should support optional extensions.cli and extensions.exports without breaking backwards compatibility', () => {
    const validate = ajv.compile(schema);
    
    // Existing valid v0.5 manifest
    const existingManifest = {
      apiVersion: 'ossa/v0.5',
      kind: 'Agent',
      metadata: {
        name: 'test-agent',
        version: '1.0.0'
      },
      spec: {
        role: 'Test agent',
        tools: []
      }
    };

    expect(validate(existingManifest)).toBe(true);

    // Manifest with new optional extensions
    const newManifest = {
      ...existingManifest,
      extensions: {
        cli: {
          wizard: true,
          scaffoldedAt: '2026-04-30T10:00:00Z'
        },
        exports: {
          targets: ['openai', 'langgraph']
        }
      }
    };

    // The new extensions block should be allowed and correctly validated by the updated schema
    expect(validate(newManifest)).toBe(true);
    
    // Check that extensions schema actually defines cli and exports
    const extensionsDef = schema.properties?.extensions?.properties || schema.definitions?.extensions?.properties;
    expect(extensionsDef?.cli).toBeDefined();
    expect(extensionsDef?.exports).toBeDefined();
  });
});
