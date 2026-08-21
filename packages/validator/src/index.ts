import type { ErrorObject, ValidateFunction } from 'ajv';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const require = createRequire(import.meta.url);
type AjvInstance = {
  compile: (schema: object) => ValidateFunction;
  addSchema: (schema: object, key?: string) => AjvInstance;
};
const Ajv = require('ajv') as new (opts?: object) => AjvInstance;
const addFormats = require('ajv-formats') as (ajv: InstanceType<typeof Ajv>) => void;

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'spec/v0.5/agent.schema.json'))) {
      return dir;
    }
    dir = join(dir, '..');
  }
  return join(startDir, '../../..');
}

const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)));

export type ValidationIssue = { path: string; message: string };

export type ValidationResult = {
  valid: boolean;
  errors: ValidationIssue[];
};

const schemaCache = new Map<string, object>();

async function loadSchema(relativePath: string): Promise<object> {
  const cached = schemaCache.get(relativePath);
  if (cached) {
    return cached;
  }
  const raw = await readFile(join(repoRoot, relativePath), 'utf8');
  const schema = JSON.parse(raw) as object;
  schemaCache.set(relativePath, schema);
  return schema;
}

async function createAjvWithOssaRefs(): Promise<InstanceType<typeof Ajv>> {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const refPaths = [
    'spec/v0.5/extensions/emotion.schema.json',
    'spec/v0.5/extensions/cognition/cognition.schema.json',
    'spec/v0.5/extensions/governance/governance.schema.json',
    'spec/v0.5/extensions/identity/identity.schema.json',
    'spec/v0.5/extensions/mcp/mcp.schema.json',
    'spec/v0.5/extensions/a2a/a2a.schema.json',
  ];
  for (const p of refPaths) {
    try {
      const schema = await loadSchema(p);
      ajv.addSchema(schema);
    } catch {
      // Optional extension schemas may be absent in minimal checkouts.
    }
  }
  return ajv;
}

function formatErrors(errors: ErrorObject[] | null | undefined): ValidationIssue[] {
  if (!errors) {
    return [];
  }
  return errors.map((e) => ({
    path: e.instancePath || '/',
    message: e.message ?? 'validation error',
  }));
}

export async function validateAgentDocument(
  doc: unknown,
): Promise<ValidationResult> {
  const schema = await loadSchema('spec/v0.5/agent.schema.json');
  const ajv = await createAjvWithOssaRefs();
  const validate = ajv.compile(schema);
  const valid = validate(doc) === true;
  return { valid, errors: formatErrors(validate.errors) };
}

export async function validateWorkflowDocument(
  doc: unknown,
): Promise<ValidationResult> {
  const schema = await loadSchema('spec/v0.5/workflow.schema.json');
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  const valid = validate(doc) === true;
  return { valid, errors: formatErrors(validate.errors) };
}

export async function validateManifestFile(
  filePath: string,
): Promise<ValidationResult> {
  const raw = await readFile(filePath, 'utf8');
  const doc = parseYaml(raw) as Record<string, unknown>;
  const kind = doc.kind;
  if (kind === 'Workflow') {
    return validateWorkflowDocument(doc);
  }
  return validateAgentDocument(doc);
}

export * from './repo-validator.js';
export * from './git-governance.js';
