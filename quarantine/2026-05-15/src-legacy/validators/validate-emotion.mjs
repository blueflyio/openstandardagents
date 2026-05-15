#!/usr/bin/env node
/**
 * validate-emotion.mjs
 * OSSA Emotion Protocol (OEP) compliance validator.
 *
 * Checks that all agent manifests in the workspace that:
 *   1. Declare autonomy.level >= 3 → MUST have cognition.emotion configured
 *   2. Have cognition.emotion enabled → MUST have at least one threshold
 *   3. Declare transparency → allowSuppression MUST be false
 *   4. Have action: escalate thresholds → MUST have gateRef set
 *   5. Threshold vectors → MUST be declared in monitoring.vectors
 *
 * Usage:
 *   node .agents-workspace/validate-emotion.mjs
 *   node .agents-workspace/validate-emotion.mjs --json
 *   node .agents-workspace/validate-emotion.mjs --fix-report
 *
 * Part of: OSSA control_primitives run_order
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve, relative } from 'path';
import { parseArgs } from 'util';
import { load as yamlLoad } from 'js-yaml';

const { values: flags } = parseArgs({
  options: {
    json: { type: 'boolean', default: false },
    'fix-report': { type: 'boolean', default: false },
  },
  strict: false,
});

const WORKSPACE_ROOT = process.env.BLUEFLY_WORKSPACE_ROOT
  ? resolve(process.env.BLUEFLY_WORKSPACE_ROOT)
  : resolve(new URL('.', import.meta.url).pathname, '..');

const WORKTREES_DIR = join(WORKSPACE_ROOT, 'worktrees');
const CANONICAL_VECTORS = [
  'desperate', 'calm', 'anxious', 'confident',
  'frustrated', 'curious', 'overwhelmed', 'focused',
];

/** Recursively find all *.ossa.yaml files under a directory */
function findManifests(dir, found = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      findManifests(full, found);
    } else if (entry.name.endsWith('.ossa.yaml') || entry.name.endsWith('.ossa.yml')) {
      found.push(full);
    }
  }
  return found;
}

function parseManifest(filePath) {
  try {
    const raw = readFileSync(filePath, 'utf-8');
    return yamlLoad(raw);
  } catch (err) {
    return null;
  }
}

function getAutonomyLevel(manifest) {
  return manifest?.spec?.autonomy?.level ?? manifest?.cognition?.hypothesis?.confidenceThreshold != null ? 2 : null;
}

function validateManifest(filePath, manifest) {
  const issues = [];
  const warnings = [];
  const rel = relative(WORKSPACE_ROOT, filePath);

  if (!manifest || manifest.kind !== 'Agent') return { rel, issues, warnings };

  const autonomyLevel = manifest?.spec?.autonomy?.level;
  const emotion = manifest?.cognition?.emotion ?? manifest?.emotion;

  // Rule 1: autonomy.level >= 3 requires cognition.emotion
  if (autonomyLevel >= 3 && !emotion) {
    issues.push({
      rule: 'OEP-001',
      severity: 'error',
      message: `Agent has spec.autonomy.level=${autonomyLevel} (>= 3) but does not declare cognition.emotion. OEP requires emotion monitoring for high-autonomy agents.`,
      fix: 'Add cognition.emotion.monitoring.enabled: true and at least one threshold.',
    });
  }

  if (!emotion) return { rel, issues, warnings };

  // Rule 2: monitoring enabled → at least one threshold
  if (emotion.monitoring?.enabled === true) {
    const thresholds = emotion.thresholds ?? [];
    if (thresholds.length === 0) {
      issues.push({
        rule: 'OEP-002',
        severity: 'error',
        message: 'cognition.emotion.monitoring.enabled is true but no thresholds are defined. At least one threshold is required for effective safety gate integration.',
        fix: 'Add at least one entry to cognition.emotion.thresholds.',
      });
    }
  }

  // Rule 3: allowSuppression must not be true
  if (emotion.transparency?.allowSuppression === true) {
    issues.push({
      rule: 'OEP-003',
      severity: 'error',
      message: 'cognition.emotion.transparency.allowSuppression is true. This violates the OEP No-Suppression Principle. Training agents to mask emotion signals produces learned deception.',
      fix: 'Set cognition.emotion.transparency.allowSuppression: false (default). Remove any fine-tuning objectives that reward emotional masking.',
    });
  }

  // Rule 4: escalate action requires gateRef
  const thresholds = emotion.thresholds ?? [];
  for (const t of thresholds) {
    if (t.action === 'escalate' && !t.gateRef) {
      issues.push({
        rule: 'OEP-004',
        severity: 'error',
        message: `Threshold on vector '${t.vector}' has action: escalate but no gateRef. Escalation requires a named alignmentGate reference.`,
        fix: `Add gateRef: <gate-name> to the threshold and ensure cognition.alignmentGate is configured.`,
      });
    }
  }

  // Rule 5: threshold vectors must be in monitoring.vectors
  const declaredVectors = new Set(emotion.monitoring?.vectors ?? CANONICAL_VECTORS);
  for (const t of thresholds) {
    if (t.vector && !declaredVectors.has(t.vector)) {
      issues.push({
        rule: 'OEP-005',
        severity: 'error',
        message: `Threshold references vector '${t.vector}' which is not declared in cognition.emotion.monitoring.vectors.`,
        fix: `Add '${t.vector}' to cognition.emotion.monitoring.vectors.`,
      });
    }
  }

  // Warning: monitoring enabled but provider is not self-reported (v2 feature)
  if (emotion.monitoring?.enabled && emotion.monitoring?.provider !== 'self-reported') {
    warnings.push({
      rule: 'OEP-W001',
      message: `monitoring.provider='${emotion.monitoring.provider}' is not yet supported in OEP v0.1.0. Only 'self-reported' is operational.`,
    });
  }

  // Warning: no desperate threshold despite it being the highest-risk vector
  const hasDesperateThreshold = thresholds.some(t => t.vector === 'desperate');
  if (emotion.monitoring?.enabled && !hasDesperateThreshold) {
    warnings.push({
      rule: 'OEP-W002',
      message: "No threshold defined for 'desperate' vector. Anthropic research identifies this as the highest-risk vector for misaligned behavior.",
    });
  }

  return { rel, issues, warnings };
}

// ─── Main ────────────────────────────────────────────────────────────────────

const manifests = findManifests(WORKTREES_DIR);
const results = [];
let totalErrors = 0;
let totalWarnings = 0;

for (const filePath of manifests) {
  const manifest = parseManifest(filePath);
  if (!manifest) continue;

  const result = validateManifest(filePath, manifest);
  totalErrors += result.issues.length;
  totalWarnings += result.warnings.length;

  if (result.issues.length > 0 || result.warnings.length > 0) {
    results.push(result);
  }
}

// ─── Output ──────────────────────────────────────────────────────────────────

if (flags.json) {
  process.stdout.write(JSON.stringify({
    summary: {
      manifests_checked: manifests.length,
      total_errors: totalErrors,
      total_warnings: totalWarnings,
      pass: totalErrors === 0,
    },
    results,
  }, null, 2) + '\n');
} else {
  const badge = totalErrors === 0 ? '✅' : '❌';
  console.log(`\n${badge} OEP Emotion Protocol Validation\n`);
  console.log(`   Manifests checked: ${manifests.length}`);
  console.log(`   Errors: ${totalErrors} | Warnings: ${totalWarnings}\n`);

  for (const { rel, issues, warnings } of results) {
    if (issues.length === 0 && warnings.length === 0) continue;
    console.log(`📄 ${rel}`);
    for (const issue of issues) {
      console.log(`   ❌ [${issue.rule}] ${issue.message}`);
      if (flags['fix-report'] && issue.fix) {
        console.log(`      → Fix: ${issue.fix}`);
      }
    }
    for (const warn of warnings) {
      console.log(`   ⚠️  [${warn.rule}] ${warn.message}`);
    }
    console.log('');
  }

  if (totalErrors > 0) {
    console.log(`Run with --fix-report for remediation guidance.\n`);
    process.exit(1);
  } else {
    console.log('All emotion protocol checks passed.\n');
  }
}
