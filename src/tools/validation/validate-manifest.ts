#!/usr/bin/env npx tsx
/**
 * Validate one or more OSSA manifests against the current release schema.
 *
 * Usage:
 *   npm run validate:manifest -- path/to/agent.yaml
 *   tsx src/tools/validation/validate-manifest.ts examples/*.yaml
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, extname } from 'path';
import { parse as parseYaml } from 'yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

type JsonObject = Record<string, unknown>;

const ROOT = process.cwd();
const VERSION_PATH = resolve(ROOT, '.version.json');

const EXTENSION_SCHEMA_PATHS = [
  'extensions/kagent/kagent.schema.json',
  'extensions/mcp/mcp.schema.json',
  'extensions/a2a/a2a.schema.json',
  'extensions/langchain/langchain.schema.json',
  'extensions/langgraph/langgraph.schema.json',
  'extensions/ag2/ag2.schema.json',
  'extensions/crewai/crewai.schema.json',
];

function loadVersionConfig(): {
  spec_path: string;
  schema_file: string;
} {
  if (!existsSync(VERSION_PATH)) {
    throw new Error(`Missing .version.json at ${VERSION_PATH}`);
  }

  const parsed = JSON.parse(readFileSync(VERSION_PATH, 'utf8')) as {
    spec_path?: string;
    schema_file?: string;
  };

  if (!parsed.spec_path || !parsed.schema_file) {
    throw new Error('.version.json is missing spec_path or schema_file');
  }

  return {
    spec_path: parsed.spec_path,
    schema_file: parsed.schema_file,
  };
}

function loadJson(filePath: string): JsonObject {
  return JSON.parse(readFileSync(filePath, 'utf8')) as JsonObject;
}

function parseDocument(filePath: string): unknown {
  const content = readFileSync(filePath, 'utf8');
  const extension = extname(filePath).toLowerCase();

  if (extension === '.json') {
    return JSON.parse(content);
  }

  return parseYaml(content);
}

function formatInstancePath(
  pathname: string,
  missingProperty?: string
): string {
  if (!pathname && !missingProperty) {
    return '/';
  }

  const base = pathname || '/';
  return missingProperty ? `${base}/${missingProperty}` : base;
}

function main(): void {
  const targets = process.argv.slice(2);
  if (targets.length === 0) {
    console.error(
      'Usage: npm run validate:manifest -- <manifest-path> [...more]'
    );
    process.exit(2);
  }

  const { spec_path, schema_file } = loadVersionConfig();
  const schemaPath = resolve(ROOT, spec_path, schema_file);
  if (!existsSync(schemaPath)) {
    throw new Error(`Schema file not found: ${schemaPath}`);
  }

  const ajv = new Ajv({
    allErrors: true,
    strict: false,
    allowUnionTypes: true,
    validateFormats: true,
  });
  addFormats(ajv);

  for (const relativePath of EXTENSION_SCHEMA_PATHS) {
    const extensionPath = resolve(ROOT, 'spec', relativePath);
    if (existsSync(extensionPath)) {
      ajv.addSchema(loadJson(extensionPath));
    }
  }

  const schema = loadJson(schemaPath);
  const validate = ajv.compile(schema);

  let hasErrors = false;
  for (const target of targets) {
    const absolutePath = resolve(ROOT, target);
    if (!existsSync(absolutePath)) {
      console.error(`Manifest not found: ${target}`);
      hasErrors = true;
      continue;
    }

    let manifest: unknown;
    try {
      manifest = parseDocument(absolutePath);
    } catch (error) {
      console.error(
        `Failed to parse ${target}: ${error instanceof Error ? error.message : String(error)}`
      );
      hasErrors = true;
      continue;
    }

    const valid = validate(manifest);
    if (!valid) {
      hasErrors = true;
      console.error(`Invalid manifest: ${target}`);
      for (const error of validate.errors ?? []) {
        console.error(
          `  - ${formatInstancePath(error.instancePath, (error.params as { missingProperty?: string }).missingProperty)}: ${error.message}`
        );
      }
      continue;
    }

    console.log(`Valid manifest: ${target}`);
  }

  if (hasErrors) {
    process.exit(1);
  }
}

main();
