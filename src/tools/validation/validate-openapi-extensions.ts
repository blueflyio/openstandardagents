#!/usr/bin/env npx tsx
/**
 * OSSA OpenAPI Extensions Validator
 *
 * Validates OpenAPI 3.x documents for OSSA extension compliance.
 * Uses AJV to validate against the OSSA OpenAPI extensions JSON Schema.
 *
 * Usage:
 *   npx tsx src/tools/validation/validate-openapi-extensions.ts <file1.yaml> [file2.yaml] ...
 *   npx tsx src/tools/validation/validate-openapi-extensions.ts openapi/*.yaml
 *
 * Exit codes:
 *   0 - All files valid
 *   1 - Validation errors found
 *   2 - Runtime error (file not found, parse error, etc.)
 *
 * @see https://openstandardagents.org/docs/openapi-extensions
 * @license Apache-2.0
 */

import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve, dirname, extname, join } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import chalk from 'chalk';
import { validateOpenApiExtensionsDocument } from '../../services/openapi-extensions-validation.js';

// ES module __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Result types
interface ValidationResult {
  file: string;
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  ossaExtensions: {
    hasMetadata: boolean;
    hasOssa: boolean;
    hasAgent: boolean;
    operationExtensions: number;
    capabilitySchemaExtensions: number;
  };
  /** True when file is not an OpenAPI document (e.g. registry manifest); skip validation. */
  skipped?: boolean;
}

interface ValidationError {
  path: string;
  message: string;
  keyword?: string;
  params?: Record<string, unknown>;
}

interface ValidationWarning {
  path: string;
  message: string;
}

// Parse file content (YAML or JSON)
function parseFile(filePath: string): Record<string, unknown> {
  const content = readFileSync(filePath, 'utf-8');
  const ext = extname(filePath).toLowerCase();

  if (ext === '.json') {
    return JSON.parse(content);
  } else if (ext === '.yaml' || ext === '.yml') {
    return parseYaml(content) as Record<string, unknown>;
  } else {
    // Try YAML first, then JSON
    try {
      return parseYaml(content) as Record<string, unknown>;
    } catch {
      return JSON.parse(content);
    }
  }
}

// Validate a single file
function validateFile(filePath: string): ValidationResult {
  const absolutePath = resolve(filePath);

  // Check file exists
  if (!existsSync(absolutePath)) {
    return {
      file: absolutePath,
      valid: false,
      errors: [
        {
          path: '/',
          message: `File not found: ${absolutePath}`,
        },
      ],
      warnings: [],
      ossaExtensions: {
        hasMetadata: false,
        hasOssa: false,
        hasAgent: false,
        operationExtensions: 0,
        capabilitySchemaExtensions: 0,
      },
    };
  }

  // Parse file
  let doc: Record<string, unknown>;
  try {
    doc = parseFile(absolutePath);
  } catch (error) {
    return {
      file: absolutePath,
      valid: false,
      errors: [
        {
          path: '/',
          message: `Parse error: ${error}`,
        },
      ],
      warnings: [],
      ossaExtensions: {
        hasMetadata: false,
        hasOssa: false,
        hasAgent: false,
        operationExtensions: 0,
        capabilitySchemaExtensions: 0,
      },
    };
  }

  // Skip non-OpenAPI documents (e.g. registry manifests, config YAML)
  if (!doc.openapi) {
    return {
      file: absolutePath,
      valid: true,
      errors: [],
      warnings: [],
      ossaExtensions: {
        hasMetadata: false,
        hasOssa: false,
        hasAgent: false,
        operationExtensions: 0,
        capabilitySchemaExtensions: 0,
      },
      skipped: true,
    };
  }
  const result = validateOpenApiExtensionsDocument(doc);

  return {
    file: absolutePath,
    valid: result.valid,
    errors: result.errors.map((error) => ({
      path: error.instancePath || '/',
      message: error.message || 'Validation error',
      keyword: error.keyword,
      params: error.params as Record<string, unknown>,
    })),
    warnings: result.warnings,
    ossaExtensions: result.ossaExtensions,
  };
}

// Print validation result
function printResult(result: ValidationResult): void {
  console.log(chalk.blue(`\nValidating: ${result.file}`));
  console.log(chalk.gray('-'.repeat(80)));

  if (result.skipped) {
    console.log(chalk.gray('  Status: SKIPPED (not an OpenAPI document)'));
    return;
  }
  if (result.valid) {
    console.log(chalk.green('  Status: VALID'));
  } else {
    console.log(chalk.red('  Status: INVALID'));
  }

  // Print OSSA extension summary
  console.log(chalk.cyan('\n  OSSA Extensions Found:'));
  console.log(
    `    x-ossa-metadata: ${result.ossaExtensions.hasMetadata ? chalk.green('Yes') : chalk.yellow('No')}`
  );
  console.log(
    `    x-ossa: ${result.ossaExtensions.hasOssa ? chalk.green('Yes') : chalk.yellow('No')}`
  );
  console.log(
    `    x-agent: ${result.ossaExtensions.hasAgent ? chalk.green('Yes') : chalk.yellow('No')}`
  );
  console.log(
    `    Operation-level extensions: ${result.ossaExtensions.operationExtensions}`
  );
  console.log(
    `    Capability schema extensions: ${result.ossaExtensions.capabilitySchemaExtensions}`
  );

  // Print errors
  if (result.errors.length > 0) {
    console.log(chalk.red('\n  Errors:'));
    for (const error of result.errors) {
      console.log(chalk.red(`    ${error.path}: ${error.message}`));
      if (error.keyword) {
        console.log(chalk.gray(`      (keyword: ${error.keyword})`));
      }
    }
  }

  // Print warnings
  if (result.warnings.length > 0) {
    console.log(chalk.yellow('\n  Warnings:'));
    for (const warning of result.warnings) {
      console.log(chalk.yellow(`    ${warning.path}: ${warning.message}`));
    }
  }
}

// Print summary
function printSummary(results: ValidationResult[]): void {
  console.log(chalk.gray('\n' + '='.repeat(80)));
  console.log(chalk.blue('\nValidation Summary'));
  console.log(chalk.gray('-'.repeat(80)));

  const openapiResults = results.filter((r) => !r.skipped);
  const skippedCount = results.length - openapiResults.length;
  const validCount = openapiResults.filter((r) => r.valid).length;
  const invalidCount = openapiResults.length - validCount;
  const totalWarnings = openapiResults.reduce(
    (acc, r) => acc + r.warnings.length,
    0
  );
  const totalOssaExtensions = openapiResults.reduce(
    (acc, r) =>
      acc +
      (r.ossaExtensions.hasMetadata ? 1 : 0) +
      (r.ossaExtensions.hasOssa ? 1 : 0) +
      (r.ossaExtensions.hasAgent ? 1 : 0) +
      r.ossaExtensions.operationExtensions +
      r.ossaExtensions.capabilitySchemaExtensions,
    0
  );

  console.log(`  Files checked: ${results.length}`);
  if (skippedCount > 0) {
    console.log(chalk.gray(`  Skipped (not OpenAPI): ${skippedCount}`));
  }
  console.log(`  OpenAPI specs validated: ${openapiResults.length}`);
  console.log(chalk.green(`  Valid: ${validCount}`));
  if (invalidCount > 0) {
    console.log(chalk.red(`  Invalid: ${invalidCount}`));
  }
  console.log(chalk.yellow(`  Warnings: ${totalWarnings}`));
  console.log(chalk.cyan(`  Total OSSA extensions: ${totalOssaExtensions}`));

  if (invalidCount === 0) {
    console.log(chalk.green('\n  All OpenAPI specs are valid!'));
  } else {
    console.log(
      chalk.red('\n  Some specs failed validation. See errors above.')
    );
  }
}

/** Repo root (source: src/tools/validation -> ../../..). */
const REPO_ROOT = resolve(__dirname, '../../../');

/** Discover all OpenAPI YAML/JSON files under openapi/ for API-first validation. */
function discoverOpenApiFiles(rootDir: string): string[] {
  const out: string[] = [];
  const openapiDir = join(rootDir, 'openapi');
  if (!existsSync(openapiDir)) return out;

  function walk(dir: string): void {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (
        e.isFile() &&
        (e.name.endsWith('.yaml') || e.name.endsWith('.yml'))
      ) {
        out.push(full);
      }
    }
  }
  walk(openapiDir);
  return out.sort();
}

// Main function
function main(): void {
  const args = process.argv.slice(2);

  // Help message only when explicitly requested
  if (args.includes('--help') || args.includes('-h')) {
    console.log(chalk.blue('OSSA OpenAPI Extensions Validator\n'));
    console.log('Usage:');
    console.log(
      '  npx tsx src/tools/validation/validate-openapi-extensions.ts [file1.yaml ...]'
    );
    console.log(
      '  npm run validate:openapi   # validates all openapi/**/*.{yaml,yml,json}\n'
    );
    console.log('Options:');
    console.log('  --help, -h     Show this help message');
    console.log('  --quiet, -q    Only show errors (no warnings)');
    console.log('  --json         Output results as JSON\n');
    console.log('Exit codes:');
    console.log('  0 - All files valid');
    console.log('  1 - Validation errors found');
    console.log('  2 - Runtime error\n');
    process.exit(0);
  }

  // Parse options
  const quiet = args.includes('--quiet') || args.includes('-q');
  const jsonOutput = args.includes('--json');
  let files = args.filter(
    (arg) => !arg.startsWith('-') && !arg.startsWith('--')
  );

  // API-first: when no files given, validate all OpenAPI specs under openapi/
  if (files.length === 0) {
    files = discoverOpenApiFiles(REPO_ROOT);
    if (files.length === 0) {
      console.error(chalk.red('No OpenAPI files found under openapi/'));
      process.exit(2);
    }
    if (!jsonOutput) {
      console.log(
        chalk.blue(`Validating ${files.length} OpenAPI spec(s) (openapi/)\n`)
      );
    }
  }

  // Validate files
  const results: ValidationResult[] = [];
  for (const file of files) {
    const result = validateFile(file);
    results.push(result);

    if (!jsonOutput) {
      if (!quiet || !result.valid || result.errors.length > 0) {
        printResult(result);
      }
    }
  }

  // Output
  if (jsonOutput) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    printSummary(results);
  }

  // Exit with appropriate code (only fail on OpenAPI docs that are invalid)
  const hasErrors = results.some((r) => !r.skipped && !r.valid);
  process.exit(hasErrors ? 1 : 0);
}

// Run
main();

export { validateFile, ValidationResult, ValidationError, ValidationWarning };
