/**
 * Version Constants - Single Source of Truth
 *
 * NEVER hardcode versions in tests/examples/code.
 * ALWAYS import from this file.
 *
 * This file reads from .version.json at runtime.
 *
 * NOTE: Designed to work with both ESM (production) and CommonJS (Jest).
 * `import.meta.url` is hidden behind `eval()` so the TypeScript→CJS transform
 * does not synthesize a top-level `__dirname` constant that collides with
 * Jest's CJS module wrapper.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

/**
 * Resolve the directory of this module across ESM and CJS contexts.
 * - ESM (production): use `import.meta.url`.
 * - CJS / Jest: `eval` throws or returns undefined → fall back to cwd.
 */
function resolveModuleDir(): string {
  try {
    // eslint-disable-next-line no-eval
    const metaUrl: string | undefined = eval('import.meta && import.meta.url');
    if (metaUrl) {
      return dirname(fileURLToPath(metaUrl));
    }
  } catch {
    // CJS path — `import.meta` is not parseable in CJS output
  }
  return process.cwd();
}

const moduleDir = resolveModuleDir();

function findVersionJson(): string | null {
  // Option 1: same directory as this script (standard for dist/)
  const sameDir = resolve(moduleDir, '.version.json');
  if (existsSync(sameDir)) return sameDir;

  // Option 2: parent directory (standard for src/ during tests)
  const parentDir = resolve(moduleDir, '..', '.version.json');
  if (existsSync(parentDir)) return parentDir;

  // Option 3: process.cwd() (legacy / Jest project root)
  const cwdDir = resolve(process.cwd(), '.version.json');
  if (existsSync(cwdDir)) return cwdDir;

  return null;
}

const versionJsonPath = findVersionJson();

if (!versionJsonPath) {
  throw new Error(
    `.version.json not found relative to ${moduleDir} or ${process.cwd()}. ` +
      `Ensure the file exists in the project/package root.`
  );
}

const versionData = JSON.parse(readFileSync(versionJsonPath, 'utf-8'));

/**
 * Current package version (e.g., "0.4.6")
 */
export const VERSION = versionData.current as string;

/**
 * Current spec version (e.g., "0.4.6")
 */
export const SPEC_VERSION = versionData.spec_version as string;

/**
 * API version string for manifests (e.g., "ossa/v0.4.6")
 */
export const API_VERSION = `ossa/v${SPEC_VERSION}`;

/**
 * Spec path (e.g., "spec/v0.4")
 */
export const SPEC_PATH = versionData.spec_path as string;

/**
 * Schema filename (e.g., "agent.schema.json")
 */
export const SCHEMA_FILE = versionData.schema_file as string;

/**
 * Full schema path
 */
export const SCHEMA_PATH = `${SPEC_PATH}/${SCHEMA_FILE}`;

/**
 * Get version data object
 */
export function getVersionData() {
  return {
    version: VERSION,
    specVersion: SPEC_VERSION,
    apiVersion: API_VERSION,
    specPath: SPEC_PATH,
    schemaFile: SCHEMA_FILE,
    schemaPath: SCHEMA_PATH,
  };
}

/**
 * Validate that a manifest uses the correct apiVersion
 */
export function validateApiVersion(apiVersion: string): boolean {
  return apiVersion === API_VERSION;
}

/**
 * For CommonJS compatibility
 */
export default {
  VERSION,
  SPEC_VERSION,
  API_VERSION,
  SPEC_PATH,
  SCHEMA_FILE,
  SCHEMA_PATH,
  getVersionData,
  validateApiVersion,
};
