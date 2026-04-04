#!/usr/bin/env node
/**
 * Ownership Boundary Checker
 *
 * Given a service name and a file being modified, validates the change
 * doesn't violate OWNERSHIP.md boundaries using ai.json as source of truth.
 *
 * Usage:
 *   node .agents-workspace/check-ownership.mjs <service> <concern>
 *   node .agents-workspace/check-ownership.mjs agent-buildkit "vastai"
 *   node .agents-workspace/check-ownership.mjs agent-mesh "mcp"
 *
 * Exit 0 = OK, Exit 1 = VIOLATION
 */

// Ownership rules derived from OWNERSHIP.md decision tree
// "Does NOT Own" column encoded here
const BOUNDARY_VIOLATIONS = {
  'agent-buildkit': ['mcp protocol', 'routing', 'vastai', 'vast.ai', 'token parsing', 'flow semantics'],
  'agent-protocol': ['agent execution', 'routing', 'registry'],
  'agent-router': ['mcp protocol', 'agent execution', 'manifests'],
  'agent-mesh': ['routing', 'execution', 'policy', 'mcp protocol', 'mcp server'],
  'agent-brain': ['execution', 'routing', 'orchestration'],
  'agent-tracer': ['business logic', 'routing'],
  'compliance-engine': ['cedar policy bodies', 'manifests', 'policy pack bodies'],
  'workflow-engine': ['flow definitions', 'agent runtime'],
  'agentic-flows': ['flow execution', 'agent runtime'],
  'foundation-bridge': ['routing', 'execution', 'model storage'],
  'studio-ui': ['business logic', 'api', 'state management'],
  'dragonfly': ['phpcs', 'phpstan', 'ci pipelines', 'production monitoring'],
};

// What each service DOES own (for positive guidance)
const OWNS = {
  'agent-buildkit': ['cli', 'agent execution', 'deployment', 'lifecycle'],
  'agent-protocol': ['mcp server', 'mcp protocol', 'tool registration', 'resource registration', 'gitlab mcp'],
  'agent-router': ['llm routing', 'vastai', 'vast.ai deploy', 'cost', 'scale'],
  'agent-mesh': ['a2a transport', 'discovery api', 'service accounts', 'duo gateway'],
  'agent-brain': ['knowledge graph', 'vector search', 'rag'],
  'agent-tracer': ['otel tracing', 'phoenix', 'metrics', 'dashboards'],
  'compliance-engine': ['cedar pdp', 'enforcement', 'audit trail'],
  'workflow-engine': ['dag execution', 'state', 'retries'],
  'agentic-flows': ['flow semantics', 'templates', 'sequential thinking'],
  'foundation-bridge': ['provider integration', 'apple fm', 'multi-provider'],
  'studio-ui': ['react ui library', 'components'],
  'dragonfly': ['ai test generation', 'test execution', 'drupal testing'],
};

const service = process.argv[2]?.toLowerCase();
const concern = process.argv[3]?.toLowerCase();

if (!service || !concern) {
  console.error('Usage: check-ownership.mjs <service> <concern>');
  console.error('Example: check-ownership.mjs agent-buildkit "vastai"');
  process.exit(2);
}

const violations = BOUNDARY_VIOLATIONS[service] || [];
const ownership = OWNS[service] || [];

// Check if concern matches any violation pattern
const violated = violations.find(v => concern.includes(v) || v.includes(concern));
if (violated) {
  // Find who DOES own this
  let owner = 'unknown';
  for (const [svc, owns] of Object.entries(OWNS)) {
    if (owns.some(o => concern.includes(o) || o.includes(concern))) {
      owner = svc;
      break;
    }
  }

  console.error(`\n  OWNERSHIP VIOLATION`);
  console.error(`  ${service} does NOT own "${violated}"`);
  console.error(`  Canonical owner: ${owner}`);
  console.error(`  Rule: OWNERSHIP.md — single writer per concern\n`);
  process.exit(1);
}

// Check if concern matches what service owns
const owned = ownership.find(o => concern.includes(o) || o.includes(concern));
if (owned) {
  console.log(`  OK: "${concern}" is owned by ${service}`);
  process.exit(0);
}

console.log(`  UNKNOWN: "${concern}" not in ${service}'s ownership or violation list`);
console.log(`  Check OWNERSHIP.md decision tree manually`);
process.exit(0);
