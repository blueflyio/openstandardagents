#!/usr/bin/env npx tsx
/**
 * OpenAPI validate-all: API-first validation pipeline
 * 1. Parse and structurally validate OpenAPI 3.x documents
 * 2. Validate internal/local $ref pointers
 * 3. Validate OSSA extensions via validate-openapi-extensions
 *
 * Reads openapi/registry.yaml as single source of truth; falls back to glob.
 * Exit 1 if any spec fails. No stubs; production validation.
 */

import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { execSync } from 'child_process';
import { parse as parseYaml } from 'yaml';
import chalk from 'chalk';

const CWD = process.cwd();
const REGISTRY_PATH = resolve(CWD, 'openapi/registry.yaml');
const OSSA_VALIDATOR = resolve(
  CWD,
  'src/tools/validation/validate-openapi-extensions.ts'
);

interface RegistrySpec {
  path: string;
}

interface Registry {
  specs?: RegistrySpec[];
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function escapeJsonPointer(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

function resolveJsonPointer(root: unknown, pointer: string): unknown {
  if (pointer === '') {
    return root;
  }

  const segments = pointer
    .replace(/^\//, '')
    .split('/')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));

  let current: unknown = root;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return undefined;
      }
      current = current[index];
      continue;
    }

    if (!isObject(current) || !(segment in current)) {
      return undefined;
    }

    current = current[segment];
  }

  return current;
}

function collectRefs(
  value: unknown,
  pointer = '',
  refs: Array<{ source: string; ref: string }> = []
): Array<{ source: string; ref: string }> {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectRefs(item, `${pointer}/${index}`, refs)
    );
    return refs;
  }

  if (!isObject(value)) {
    return refs;
  }

  if (typeof value.$ref === 'string') {
    refs.push({ source: pointer || '/', ref: value.$ref });
  }

  for (const [key, child] of Object.entries(value)) {
    if (key === '$ref') {
      continue;
    }
    collectRefs(child, `${pointer}/${escapeJsonPointer(key)}`, refs);
  }

  return refs;
}

function getSpecPaths(): string[] {
  if (existsSync(REGISTRY_PATH)) {
    const content = readFileSync(REGISTRY_PATH, 'utf-8');
    const doc = parseYaml(content) as Registry;
    if (Array.isArray(doc?.specs)) {
      const paths = doc.specs
        .map((s) => (typeof s.path === 'string' ? s.path : ''))
        .filter(Boolean)
        .map((p) => resolve(CWD, p));
      const existing = paths.filter((p) => existsSync(p));
      if (existing.length === 0) {
        console.error(chalk.red('Registry has no existing spec paths'));
        process.exit(2);
      }
      return existing;
    }
  }
  const out: string[] = [];
  function walk(dir: string): void {
    let entries: { name: string; isFile: () => boolean }[];
    try {
      entries = readdirSync(dir, { withFileTypes: true }) as {
        name: string;
        isFile: () => boolean;
      }[];
    } catch {
      return;
    }
    for (const e of entries) {
      const full = resolve(dir, e.name);
      if (e.name === 'node_modules') continue;
      if (e.isFile() && /\.(yaml|yml)$/i.test(e.name)) {
        out.push(full);
      } else if (!e.isFile()) {
        walk(full);
      }
    }
  }
  walk(resolve(CWD, 'openapi'));
  return out.sort();
}

function parseSpec(filePath: string): JsonObject {
  const content = readFileSync(filePath, 'utf-8');
  const parsed = parseYaml(content);

  if (!isObject(parsed)) {
    throw new Error('Expected a YAML object at document root');
  }

  return parsed;
}

function validateOpenApiStructure(filePath: string, doc: JsonObject): string[] {
  const errors: string[] = [];

  if (typeof doc.openapi !== 'string' || !doc.openapi.startsWith('3.')) {
    errors.push('missing or invalid `openapi` version (expected 3.x)');
  }

  if (!isObject(doc.info)) {
    errors.push('missing `info` object');
  } else {
    if (typeof doc.info.title !== 'string' || doc.info.title.trim() === '') {
      errors.push('missing `info.title`');
    }
    if (
      typeof doc.info.version !== 'string' ||
      doc.info.version.trim() === ''
    ) {
      errors.push('missing `info.version`');
    }
  }

  if ('paths' in doc && !isObject(doc.paths)) {
    errors.push('`paths` must be an object when present');
  }

  const methods = new Set([
    'get',
    'put',
    'post',
    'delete',
    'options',
    'head',
    'patch',
    'trace',
  ]);

  const pathItems = isObject(doc.paths)
    ? (doc.paths as Record<string, unknown>)
    : {};

  for (const [pathKey, pathValue] of Object.entries(pathItems)) {
    if (!pathKey.startsWith('/')) {
      errors.push(`path key \`${pathKey}\` must start with /`);
      continue;
    }

    if (!isObject(pathValue)) {
      errors.push(`path item \`${pathKey}\` must be an object`);
      continue;
    }

    for (const [method, operation] of Object.entries(pathValue)) {
      if (!methods.has(method.toLowerCase())) {
        continue;
      }

      if (!isObject(operation)) {
        errors.push(
          `operation \`${method.toUpperCase()} ${pathKey}\` must be an object`
        );
        continue;
      }

      if (
        !isObject(operation.responses) ||
        Object.keys(operation.responses).length === 0
      ) {
        errors.push(
          `operation \`${method.toUpperCase()} ${pathKey}\` must define at least one response`
        );
      }
    }
  }

  const refs = collectRefs(doc);
  for (const { source, ref } of refs) {
    if (!ref.startsWith('#')) {
      continue;
    }
    const target = resolveJsonPointer(doc, ref.slice(1));
    if (typeof target === 'undefined') {
      errors.push(
        `unresolved local $ref \`${ref}\` at ${source} in ${filePath}`
      );
    }
  }

  return errors;
}

function runStructuralValidation(specPaths: string[]): boolean {
  console.log(chalk.cyan('OpenAPI structural validation...'));

  let hasErrors = false;
  for (const specPath of specPaths) {
    try {
      const doc = parseSpec(specPath);
      const errors = validateOpenApiStructure(specPath, doc);
      if (errors.length > 0) {
        hasErrors = true;
        console.error(chalk.red(`\n${specPath}`));
        errors.forEach((error) => console.error(chalk.red(`  - ${error}`)));
      }
    } catch (error) {
      hasErrors = true;
      const message = error instanceof Error ? error.message : String(error);
      console.error(chalk.red(`\n${specPath}`));
      console.error(chalk.red(`  - failed to parse: ${message}`));
    }
  }

  return !hasErrors;
}

function runOssaExtensions(specPaths: string[]): boolean {
  if (!existsSync(OSSA_VALIDATOR)) {
    console.warn(
      chalk.yellow('OSSA validator not found, skipping OSSA extensions')
    );
    return true;
  }
  console.log(chalk.cyan('OSSA OpenAPI extensions validation...'));
  try {
    const relPaths = specPaths.map((p) =>
      p.replace(CWD + '/', '').replace(CWD + '\\', '')
    );
    execSync(
      `npx tsx "${OSSA_VALIDATOR}" ${relPaths.map((p) => `"${p}"`).join(' ')}`,
      { stdio: 'inherit', cwd: CWD, shell: true }
    );
    return true;
  } catch {
    return false;
  }
}

function main(): void {
  console.log(chalk.bold('OpenAPI validate-all (API-first, all specs)\n'));
  const specPaths = getSpecPaths();
  console.log(chalk.gray(`Specs: ${specPaths.length}\n`));

  const structuralOk = runStructuralValidation(specPaths);
  console.log('');
  const ossaOk = runOssaExtensions(specPaths);

  if (!structuralOk) {
    console.error(chalk.red('\nOpenAPI structural validation failed'));
  }
  if (!ossaOk) {
    console.error(chalk.red('\nOpenAPI validation failed (OSSA extensions)'));
  }
  if (!structuralOk || !ossaOk) {
    process.exit(1);
  }

  console.log(chalk.green('\nAll OpenAPI specs valid'));
}

main();
