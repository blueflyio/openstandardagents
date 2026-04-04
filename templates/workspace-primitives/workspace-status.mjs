#!/usr/bin/env node
/**
 * Workspace status from ai.json. Read-only; no validation. Use for dashboards,
 * agents, and single source of truth. Canonical list: ai.json control_primitives.
 *
 * Usage:
 *   node .agents-workspace/workspace-status.mjs
 *   node .agents-workspace/workspace-status.mjs --json
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const aiPath = join(ROOT, 'ai.json');

let platform;
try {
  platform = JSON.parse(readFileSync(aiPath, 'utf8'));
} catch (e) {
  console.error('workspace-status: could not read ai.json:', e.message);
  process.exit(2);
}

const meta = platform.metadata || {};
const services = platform.services || {};
const deployed = platform.deployed_sites || {};
const depStandards = platform.dependency_standards || {};
const primitives = platform.control_primitives || {};
const executionEconomics = platform.execution_economics || platform.execution_semantics?.economics || {};
const workspaceSemantics = platform.workspace_semantics || {};

const primitiveKeys = Object.keys(primitives).filter(
  (k) => !k.startsWith('_') && k !== 'ossa_workspace_and_agents' && k !== 'run_order'
);

const siteCount = Object.values(deployed).reduce(
  (acc, domain) => acc + Object.keys(domain).length,
  0
);

const status = {
  platform: meta.name || 'bluefly-agent-platform',
  version: meta.version,
  catalog_updated: meta.updated,
  services_count: Object.keys(services).length,
  deployed_domains: Object.keys(deployed).length,
  deployed_sites_count: siteCount,
  dependency_standards_updated: depStandards.updated,
  execution_default_profile: executionEconomics.default_profile,
  three_layer_spec_ref: workspaceSemantics.spec_ref,
  control_primitives: primitiveKeys,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(status, null, 2));
  process.exit(0);
}

console.log('Platform:', status.platform, status.version || '');
console.log('Catalog updated:', status.catalog_updated);
console.log('Services:', status.services_count);
console.log('Deployed domains:', status.deployed_domains, '| Sites:', status.deployed_sites_count);
console.log('Dependency standards updated:', status.dependency_standards_updated);
console.log('Control primitives:', status.control_primitives.join(', '));
