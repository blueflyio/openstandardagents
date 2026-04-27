/**
 * OSSA Structure Validator
 *
 * Validates .agents/ and .agents-workspace/ directory structures
 * against the OSSA specification. Returns machine-readable results
 * suitable for CI enforcement.
 *
 * SOLID: Single Responsibility - directory structure validation only
 * DRY: Reuses config/defaults for required directories
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import {
  getRequiredAgentsDirs,
  getRequiredWorkspaceDirs,
  getWorkspaceRegistryPath,
  getWorkspacePolicyPath,
  getDefaultWorkspaceDir,
} from '../config/defaults.js';
import {
  AGENTS_DIR,
  MANIFEST_NAME,
  LEGACY_MANIFEST_NAME,
} from '../utils/constants.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StructureCheckResult {
  name: string;
  path: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
}

export interface StructureValidationResult {
  target: '.agents' | '.agents-workspace' | 'both';
  checks: StructureCheckResult[];
  overall: 'pass' | 'fail';
  timestamp: string;
  summary: {
    total: number;
    passed: number;
    failed: number;
    warnings: number;
  };
}

export interface StructureValidateOptions {
  cwd?: string;
  target?: '.agents' | '.agents-workspace' | 'both';
  /** Validate manifest YAML files parse correctly */
  validateManifests?: boolean;
  /** Check for potential secrets in files */
  scanSecrets?: boolean;
  /** Check registry matches filesystem */
  checkRegistrySync?: boolean;
}

// ---------------------------------------------------------------------------
// Secret patterns (conservative, low false-positive)
// ---------------------------------------------------------------------------

const SECRET_FILE_PATTERNS = [
  /\.env$/,
  /\.env\..+$/,
  /\.key$/,
  /\.pem$/,
  /\.p12$/,
  /\.pfx$/,
  /credentials\.json$/,
  /secrets\.ya?ml$/,
  /\.secret$/,
];

// ---------------------------------------------------------------------------
// Validation functions
// ---------------------------------------------------------------------------

function checkDirectoryExists(
  basePath: string,
  dirName: string,
  required: boolean
): StructureCheckResult {
  const fullPath = path.join(basePath, dirName);
  const exists = fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory();

  if (exists) {
    return {
      name: `dir:${dirName}`,
      path: fullPath,
      status: 'pass',
      message: `${dirName}/ exists`,
    };
  }

  return {
    name: `dir:${dirName}`,
    path: fullPath,
    status: required ? 'fail' : 'warn',
    message: `${dirName}/ ${required ? 'MISSING (required)' : 'missing (optional)'}`,
  };
}

function checkFileExists(
  basePath: string,
  fileName: string,
  required: boolean
): StructureCheckResult {
  const fullPath = path.join(basePath, fileName);
  const exists = fs.existsSync(fullPath) && fs.statSync(fullPath).isFile();

  if (exists) {
    return {
      name: `file:${fileName}`,
      path: fullPath,
      status: 'pass',
      message: `${fileName} exists`,
    };
  }

  return {
    name: `file:${fileName}`,
    path: fullPath,
    status: required ? 'fail' : 'warn',
    message: `${fileName} ${required ? 'MISSING (required)' : 'missing (optional)'}`,
  };
}

function checkYamlParseable(filePath: string): StructureCheckResult {
  const relativeName = path.basename(filePath);

  if (!fs.existsSync(filePath)) {
    return {
      name: `yaml:${relativeName}`,
      path: filePath,
      status: 'fail',
      message: `${relativeName} does not exist`,
    };
  }

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = yaml.parse(content);
    if (!parsed || typeof parsed !== 'object') {
      return {
        name: `yaml:${relativeName}`,
        path: filePath,
        status: 'fail',
        message: `${relativeName} is empty or not a valid YAML object`,
      };
    }
    return {
      name: `yaml:${relativeName}`,
      path: filePath,
      status: 'pass',
      message: `${relativeName} parses correctly`,
    };
  } catch (err) {
    return {
      name: `yaml:${relativeName}`,
      path: filePath,
      status: 'fail',
      message: `${relativeName} has invalid YAML: ${(err as Error).message}`,
    };
  }
}

function scanForSecretFiles(basePath: string): StructureCheckResult[] {
  const results: StructureCheckResult[] = [];

  function scanDir(dir: string): void {
    if (!fs.existsSync(dir)) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;

      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else {
        for (const pattern of SECRET_FILE_PATTERNS) {
          if (pattern.test(entry.name)) {
            results.push({
              name: `secret:${entry.name}`,
              path: fullPath,
              status: 'warn',
              message: `Potential secret file detected: ${path.relative(basePath, fullPath)}`,
            });
            break;
          }
        }
      }
    }
  }

  scanDir(basePath);

  if (results.length === 0) {
    results.push({
      name: 'secret:scan',
      path: basePath,
      status: 'pass',
      message: 'No potential secret files detected',
    });
  }

  return results;
}

function validateAgentManifests(agentsDir: string): StructureCheckResult[] {
  const results: StructureCheckResult[] = [];
  const agentsSubdir = path.join(agentsDir, 'agents');

  if (!fs.existsSync(agentsSubdir)) {
    return results;
  }

  const entries = fs.readdirSync(agentsSubdir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) {
      continue;
    }

    const agentDir = path.join(agentsSubdir, entry.name);
    const manifestPath = path.join(agentDir, MANIFEST_NAME);
    const legacyPath = path.join(agentDir, LEGACY_MANIFEST_NAME);
    const resolvedPath = fs.existsSync(manifestPath)
      ? manifestPath
      : fs.existsSync(legacyPath)
        ? legacyPath
        : null;

    if (!resolvedPath) {
      results.push({
        name: `manifest:${entry.name}`,
        path: agentDir,
        status: 'warn',
        message: `Agent ${entry.name}/ has no manifest file`,
      });
      continue;
    }

    const parseResult = checkYamlParseable(resolvedPath);
    parseResult.name = `manifest:${entry.name}`;
    results.push(parseResult);

    // Additional: check manifest has required fields
    if (parseResult.status === 'pass') {
      try {
        const content = fs.readFileSync(resolvedPath, 'utf-8');
        const manifest = yaml.parse(content);
        if (!manifest?.metadata?.name) {
          results.push({
            name: `manifest:${entry.name}:metadata`,
            path: resolvedPath,
            status: 'warn',
            message: `Agent ${entry.name} manifest missing metadata.name`,
          });
        }
        if (!manifest?.apiVersion) {
          results.push({
            name: `manifest:${entry.name}:apiVersion`,
            path: resolvedPath,
            status: 'warn',
            message: `Agent ${entry.name} manifest missing apiVersion`,
          });
        }
      } catch {
        // Already reported by parse check
      }
    }
  }

  if (results.length === 0) {
    results.push({
      name: 'manifests:none',
      path: agentsSubdir,
      status: 'pass',
      message: 'No agent manifests to validate (agents/ is empty)',
    });
  }

  return results;
}

function checkRegistryInSync(agentsDir: string): StructureCheckResult {
  const registryPath = path.join(agentsDir, 'registry.yaml');

  if (!fs.existsSync(registryPath)) {
    return {
      name: 'registry:sync',
      path: registryPath,
      status: 'warn',
      message: 'No registry.yaml — run `ossa sync` to generate',
    };
  }

  try {
    const content = fs.readFileSync(registryPath, 'utf-8');
    const registry = yaml.parse(content);
    const registeredAgents = new Set<string>(
      (registry?.agents || []).map((a: { name: string }) => a.name as string)
    );

    // Scan filesystem for actual agents
    const agentsSubdir = path.join(agentsDir, 'agents');
    const fsAgents = new Set<string>();

    if (fs.existsSync(agentsSubdir)) {
      const entries = fs.readdirSync(agentsSubdir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) {
          continue;
        }
        const manifestPath = path.join(agentsSubdir, entry.name, MANIFEST_NAME);
        const legacyPath = path.join(agentsSubdir, entry.name, LEGACY_MANIFEST_NAME);
        if (fs.existsSync(manifestPath) || fs.existsSync(legacyPath)) {
          fsAgents.add(entry.name);
        }
      }
    }

    const inRegistryNotFs = [...registeredAgents].filter((a) => !fsAgents.has(a));
    const inFsNotRegistry = [...fsAgents].filter((a) => !registeredAgents.has(a));

    if (inRegistryNotFs.length === 0 && inFsNotRegistry.length === 0) {
      return {
        name: 'registry:sync',
        path: registryPath,
        status: 'pass',
        message: 'Registry matches filesystem',
      };
    }

    const parts: string[] = [];
    if (inFsNotRegistry.length > 0) {
      parts.push(`${inFsNotRegistry.length} agent(s) on disk not in registry: ${inFsNotRegistry.join(', ')}`);
    }
    if (inRegistryNotFs.length > 0) {
      parts.push(`${inRegistryNotFs.length} agent(s) in registry not on disk: ${inRegistryNotFs.join(', ')}`);
    }

    return {
      name: 'registry:sync',
      path: registryPath,
      status: 'warn',
      message: `Registry out of sync — ${parts.join('; ')}. Run \`ossa sync\``,
    };
  } catch (err) {
    return {
      name: 'registry:sync',
      path: registryPath,
      status: 'fail',
      message: `Cannot parse registry.yaml: ${(err as Error).message}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Main validation entry points
// ---------------------------------------------------------------------------

/**
 * Validate .agents/ directory structure
 */
export function validateAgentsStructure(options: StructureValidateOptions = {}): StructureValidationResult {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const agentsDir = path.join(cwd, AGENTS_DIR);
  const checks: StructureCheckResult[] = [];

  // Check .agents/ root exists
  const rootCheck = checkDirectoryExists(cwd, AGENTS_DIR, true);
  checks.push(rootCheck);

  if (rootCheck.status === 'fail') {
    // Can't check subdirs if root doesn't exist
    return buildResult('.agents', checks);
  }

  // Check required subdirectories
  const requiredDirs = getRequiredAgentsDirs();
  for (const dir of requiredDirs) {
    checks.push(checkDirectoryExists(agentsDir, dir, true));
  }

  // Check registry.yaml exists and parses
  checks.push(checkFileExists(agentsDir, 'registry.yaml', true));
  const registryPath = path.join(agentsDir, 'registry.yaml');
  if (fs.existsSync(registryPath)) {
    checks.push(checkYamlParseable(registryPath));
  }

  // Validate agent manifests
  if (options.validateManifests !== false) {
    checks.push(...validateAgentManifests(agentsDir));
  }

  // Check registry in sync
  if (options.checkRegistrySync !== false) {
    checks.push(checkRegistryInSync(agentsDir));
  }

  // Scan for secrets
  if (options.scanSecrets !== false) {
    checks.push(...scanForSecretFiles(agentsDir));
  }

  return buildResult('.agents', checks);
}

/**
 * Validate .agents-workspace/ directory structure
 */
export function validateWorkspaceStructure(options: StructureValidateOptions = {}): StructureValidationResult {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const workspaceDir = path.join(cwd, getDefaultWorkspaceDir());
  const checks: StructureCheckResult[] = [];

  // Check .agents-workspace/ root exists
  const rootCheck = checkDirectoryExists(cwd, getDefaultWorkspaceDir(), true);
  checks.push(rootCheck);

  if (rootCheck.status === 'fail') {
    return buildResult('.agents-workspace', checks);
  }

  // Check required subdirectories
  const requiredDirs = getRequiredWorkspaceDirs();
  for (const dir of requiredDirs) {
    // registry, policies, templates, workflows are required; rest are optional
    const isRequired = ['registry', 'policies', 'templates', 'workflows'].includes(dir);
    checks.push(checkDirectoryExists(workspaceDir, dir, isRequired));
  }

  // Check registry file
  const registryPath = path.join(workspaceDir, getWorkspaceRegistryPath());
  checks.push(checkFileExists(workspaceDir, getWorkspaceRegistryPath(), true));
  if (fs.existsSync(registryPath)) {
    checks.push(checkYamlParseable(registryPath));
  }

  // Check policy file
  const policyPath = path.join(workspaceDir, getWorkspacePolicyPath());
  checks.push(checkFileExists(workspaceDir, getWorkspacePolicyPath(), true));
  if (fs.existsSync(policyPath)) {
    checks.push(checkYamlParseable(policyPath));
  }

  // Scan for secrets
  if (options.scanSecrets !== false) {
    checks.push(...scanForSecretFiles(workspaceDir));
  }

  return buildResult('.agents-workspace', checks);
}

/**
 * Validate both .agents/ and .agents-workspace/ structures
 */
export function validateFullStructure(options: StructureValidateOptions = {}): StructureValidationResult {
  const agentsResult = validateAgentsStructure(options);
  const workspaceResult = validateWorkspaceStructure(options);

  const checks = [...agentsResult.checks, ...workspaceResult.checks];
  return buildResult('both', checks);
}

// ---------------------------------------------------------------------------
// Dry-run support — compute what `ossa init` or `ossa sync` would create
// ---------------------------------------------------------------------------

export interface DryRunChange {
  path: string;
  action: 'create' | 'skip' | 'merge';
  reason: string;
}

/**
 * Compute what `ossa init` would do without writing anything
 */
export function dryRunInit(cwd: string): DryRunChange[] {
  const changes: DryRunChange[] = [];
  const agentsDir = path.join(cwd, AGENTS_DIR);

  // Root dir
  if (fs.existsSync(agentsDir)) {
    changes.push({ path: `${AGENTS_DIR}/`, action: 'skip', reason: 'already exists' });
  } else {
    changes.push({ path: `${AGENTS_DIR}/`, action: 'create', reason: 'required directory' });
  }

  // Required subdirs
  const requiredDirs = getRequiredAgentsDirs();
  for (const dir of requiredDirs) {
    const fullPath = path.join(agentsDir, dir);
    if (fs.existsSync(fullPath)) {
      changes.push({ path: `${AGENTS_DIR}/${dir}/`, action: 'skip', reason: 'already exists' });
    } else {
      changes.push({ path: `${AGENTS_DIR}/${dir}/`, action: 'create', reason: 'required directory' });
    }
  }

  // Registry file
  const registryPath = path.join(agentsDir, 'registry.yaml');
  if (fs.existsSync(registryPath)) {
    changes.push({ path: `${AGENTS_DIR}/registry.yaml`, action: 'skip', reason: 'already exists' });
  } else {
    changes.push({ path: `${AGENTS_DIR}/registry.yaml`, action: 'create', reason: 'required file' });
  }

  // README
  const readmePath = path.join(agentsDir, 'README.md');
  if (fs.existsSync(readmePath)) {
    changes.push({ path: `${AGENTS_DIR}/README.md`, action: 'skip', reason: 'already exists' });
  } else {
    changes.push({ path: `${AGENTS_DIR}/README.md`, action: 'create', reason: 'documentation' });
  }

  return changes;
}

/**
 * Compute what `ossa sync` would do without writing anything
 */
export function dryRunSync(cwd: string): DryRunChange[] {
  const changes: DryRunChange[] = [];
  const agentsDir = path.join(cwd, AGENTS_DIR);

  if (!fs.existsSync(agentsDir)) {
    // sync requires existing .agents/ — tell user to run init first
    changes.push({
      path: `${AGENTS_DIR}/`,
      action: 'create',
      reason: 'does not exist — will run init first',
    });
  }

  // Check missing required dirs
  const requiredDirs = getRequiredAgentsDirs();
  for (const dir of requiredDirs) {
    const fullPath = path.join(agentsDir, dir);
    if (!fs.existsSync(fullPath)) {
      changes.push({ path: `${AGENTS_DIR}/${dir}/`, action: 'create', reason: 'missing required directory' });
    }
  }

  // Check registry rebuild
  const registryPath = path.join(agentsDir, 'registry.yaml');
  changes.push({
    path: `${AGENTS_DIR}/registry.yaml`,
    action: fs.existsSync(registryPath) ? 'merge' : 'create',
    reason: fs.existsSync(registryPath) ? 'rebuild from filesystem scan' : 'required file',
  });

  return changes;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildResult(
  target: '.agents' | '.agents-workspace' | 'both',
  checks: StructureCheckResult[]
): StructureValidationResult {
  const failed = checks.filter((c) => c.status === 'fail').length;
  const warnings = checks.filter((c) => c.status === 'warn').length;
  const passed = checks.filter((c) => c.status === 'pass').length;

  return {
    target,
    checks,
    overall: failed > 0 ? 'fail' : 'pass',
    timestamp: new Date().toISOString(),
    summary: {
      total: checks.length,
      passed,
      failed,
      warnings,
    },
  };
}
