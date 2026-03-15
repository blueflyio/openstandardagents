#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

interface VersionConfig {
  spec_path: string;
  schema_file: string;
}

function loadJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function requireFile(filePath: string): void {
  if (!existsSync(filePath)) {
    throw new Error(`Required file not found: ${filePath}`);
  }
}

function main(): void {
  const rootDir = process.cwd();
  const versionConfig = loadJson<VersionConfig>(
    resolve(rootDir, '.version.json')
  );
  const specDir = resolve(rootDir, versionConfig.spec_path);
  const schemaPath = resolve(specDir, versionConfig.schema_file);
  const referencedSchemas = [
    'extensions/kagent/kagent.schema.json',
    'extensions/mcp/mcp.schema.json',
    'extensions/a2a/a2a.schema.json',
    'extensions/langchain/langchain.schema.json',
    'extensions/langgraph/langgraph.schema.json',
    'extensions/ag2/ag2.schema.json',
    'extensions/crewai/crewai.schema.json',
  ].map((relativePath) => resolve(specDir, relativePath));

  requireFile(schemaPath);
  referencedSchemas.forEach(requireFile);

  const ajv = new Ajv({
    allErrors: true,
    strict: false,
    validateFormats: true,
    allowUnionTypes: true,
  });
  addFormats(ajv);

  for (const refPath of referencedSchemas) {
    ajv.addSchema(loadJson<Record<string, unknown>>(refPath));
  }

  ajv.compile(loadJson<Record<string, unknown>>(schemaPath));

  console.log(`✅ Schema validation passed: ${schemaPath}`);
}

try {
  main();
} catch (error) {
  console.error(
    '❌ Error:',
    error instanceof Error ? error.message : String(error)
  );
  process.exit(1);
}
