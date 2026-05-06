#!/usr/bin/env node
/**
 * validate-metadata-alignment.mjs
 *
 * Keeps the root control-plane metadata honest by checking that ai.json,
 * AGENTS.md, CLAUDE.md, llms.txt, and README.md agree on critical references.
 *
 * Usage:
 *   node .agents-workspace/validate-metadata-alignment.mjs
 *   node .agents-workspace/validate-metadata-alignment.mjs --json
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadWorkspaceAi } from './load-workspace-ai.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const jsonOutput = process.argv.includes('--json');

const results = { pass: [], warn: [], fail: [] };

function pass(message) { results.pass.push(message); }
function warn(message) { results.warn.push(message); }
function fail(message) { results.fail.push(message); }

function readText(file) {
  return readFileSync(join(ROOT, file), 'utf8');
}

function localLinks(text) {
  const links = [];
  const regex = /\]\((\.?\.?\/[^)#]+)\)/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    links.push(match[1]);
  }
  return [...new Set(links)];
}

function extractHosts(text, prefix) {
  const regex = new RegExp(`${prefix.replace('.', '\\.')}[A-Za-z0-9.-]*`, 'g');
  return [...new Set(text.match(regex) || [])];
}

function outputAndExit() {
  if (jsonOutput) {
    console.log(JSON.stringify({
      ...results,
      ok: results.fail.length === 0,
    }, null, 2));
  } else {
    console.log('\nMetadata Alignment');
    console.log('='.repeat(26));
    if (results.fail.length) {
      console.log('\nFAIL');
      for (const message of results.fail) console.log(`  - ${message}`);
    }
    if (results.warn.length) {
      console.log('\nWARN');
      for (const message of results.warn) console.log(`  - ${message}`);
    }
    if (results.pass.length) {
      console.log('\nPASS');
      for (const message of results.pass) console.log(`  - ${message}`);
    }
    console.log(`\nSummary: ${results.pass.length} pass | ${results.warn.length} warn | ${results.fail.length} fail\n`);
  }

  process.exit(results.fail.length ? 1 : 0);
}

const requiredFiles = ['AGENTS.md', 'CLAUDE.md', 'llms.txt', 'README.md', 'ai.json'];
for (const file of requiredFiles) {
  if (existsSync(join(ROOT, file))) {
    pass(`${file} exists`);
  } else {
    fail(`${file} missing from workspace root`);
  }
}

let ai;
try {
  ai = loadWorkspaceAi(ROOT);
  pass('ai.json parsed (merged with context_authority_path when present)');
} catch (error) {
  fail(`ai.json invalid: ${error.message}`);
  outputAndExit();
}

const docs = {
  'AGENTS.md': readText('AGENTS.md'),
  'CLAUDE.md': readText('CLAUDE.md'),
  'llms.txt': readText('llms.txt'),
  'README.md': readText('README.md'),
};

for (const [name, text] of Object.entries(docs)) {
  for (const link of localLinks(text)) {
    const targetPath = join(ROOT, link);
    if (existsSync(targetPath)) {
      pass(`${name}: linked asset exists (${link})`);
    } else {
      fail(`${name}: linked asset missing (${link})`);
    }
  }
}

if (!existsSync('/Volumes/AgentPlatform')) {
  warn('/Volumes/AgentPlatform is not mounted; NAS-backed references cannot be verified locally');
} else {
  pass('/Volumes/AgentPlatform mount detected');
}

for (const [label, ref] of Object.entries({
  'workspace_semantics.spec_ref': ai.workspace_semantics?.spec_ref,
  'project_agent_semantics.spec_ref': ai.project_agent_semantics?.spec_ref,
  'capability_objects.spec_ref': ai.capability_objects?.spec_ref,
})) {
  if (!ref) continue;
  if (existsSync(join(ROOT, ref))) {
    pass(`ai.json ${label} exists (${ref})`);
  } else {
    warn(`ai.json ${label} missing (${ref})`);
  }
}

const expectedGkgHost = (() => {
  try {
    return new URL(ai.services?.gkg?.url || '').host;
  } catch {
    return null;
  }
})();

if (!expectedGkgHost) {
  fail('ai.json services.gkg.url missing or invalid');
} else {
  pass(`ai.json GKG host is ${expectedGkgHost}`);
  for (const [name, text] of Object.entries({
    'AGENTS.md': docs['AGENTS.md'],
    'CLAUDE.md': docs['CLAUDE.md'],
    'llms.txt': docs['llms.txt'],
  })) {
    const hosts = extractHosts(text, 'gkg.');
    if (!hosts.length) {
      fail(`${name}: no GKG host referenced`);
      continue;
    }
    if (hosts.includes(expectedGkgHost)) {
      pass(`${name}: GKG host aligned (${expectedGkgHost})`);
    } else {
      fail(`${name}: GKG host drift (${hosts.join(', ')} != ${expectedGkgHost})`);
    }
  }
}

for (const host of ['discover.duadp.org', 'register.duadp.org', 'marketplace.blueflyagents.com']) {
  const missingIn = [];
  for (const [name, text] of Object.entries({
    'AGENTS.md': docs['AGENTS.md'],
    'llms.txt': docs['llms.txt'],
  })) {
      if (!text.includes(host)) missingIn.push(name);
  }

  if (missingIn.length) {
    warn(`${host}: not referenced in ${missingIn.join(', ')}`);
  } else {
    pass(`${host}: referenced in root operating docs`);
  }
}

for (const primitive of [
  'run-validations.mjs',
  'validate-control-primitives.mjs',
  'validate-metadata-alignment.mjs',
  'validate-economics.mjs',
  'verify-market.mjs',
  'check-dry.mjs',
]) {
  if (docs['README.md'].includes(primitive)) {
    pass(`README.md documents ${primitive}`);
  } else {
    fail(`README.md missing ${primitive}`);
  }
}

// ─── Per-project: OSSA manifest ↔ AI enforcement file alignment ─────────────
//
// For each worktree project that has .agents/agents/*.ossa.yaml files, verify
// that CLAUDE.md, AGENTS.md, .cursor/rules/agent-context.md, and GEMINI.md
// each reference the manifest name. GEMINI.md absence is noted as a gap (warn),
// not a hard failure.

const WORKTREES = join(ROOT, 'worktrees');

function getProjectRoots() {
  if (!existsSync(WORKTREES)) return [];
  const out = [];
  for (const project of readdirSync(WORKTREES)) {
    if (project.startsWith('.')) continue;
    const projectDir = join(WORKTREES, project);
    if (!statSync(projectDir).isDirectory()) continue;
    for (const branch of readdirSync(projectDir)) {
      if (branch.startsWith('.')) continue;
      const wtDir = join(projectDir, branch);
      if (!statSync(wtDir).isDirectory()) continue;
      if (!existsSync(join(wtDir, '.git'))) continue;
      out.push(wtDir);
    }
  }
  return out;
}

function getOssaManifests(projectRoot) {
  const agentsDir = join(projectRoot, '.agents', 'agents');
  if (!existsSync(agentsDir)) return [];
  const manifests = [];
  for (const entry of readdirSync(agentsDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.ossa.yaml')) {
      // Flat layout: .agents/agents/<name>.ossa.yaml
      manifests.push(entry.name);
    } else if (entry.isDirectory()) {
      // Nested layout: .agents/agents/<agent-name>/<name>.ossa.yaml
      const sub = join(agentsDir, entry.name);
      for (const f of readdirSync(sub, { withFileTypes: true })) {
        if (f.isFile() && f.name.endsWith('.ossa.yaml')) {
          manifests.push(f.name);
        }
      }
    }
  }
  return manifests;
}

function checkEnforcementFileRef(filePath, manifestName) {
  if (!existsSync(filePath)) return null; // missing
  const text = readFileSync(filePath, 'utf8');
  // Check for direct manifest filename reference or ossa.yaml reference patterns
  const hasRef =
    text.includes(manifestName) ||
    (text.includes('ossa.yaml') && /§Active Session Agent|§Session Agent|ossa\.yaml/.test(text));
  return hasRef ? 'ok' : 'missing-ref';
}

const projectRoots = getProjectRoots();
let projectsChecked = 0;

for (const projectRoot of projectRoots) {
  const manifests = getOssaManifests(projectRoot);
  if (manifests.length === 0) continue;

  projectsChecked++;
  const relProject = projectRoot.replace(ROOT + '/', '');

  for (const manifest of manifests) {
    const enforcementFiles = [
      { label: 'CLAUDE.md', path: join(projectRoot, 'CLAUDE.md'), required: true },
      { label: 'AGENTS.md', path: join(projectRoot, 'AGENTS.md'), required: true },
      { label: '.cursor/rules/agent-context.md', path: join(projectRoot, '.cursor', 'rules', 'agent-context.md'), required: true },
      { label: 'GEMINI.md', path: join(projectRoot, 'GEMINI.md'), required: false },
    ];

    const missing = [];
    const noRef = [];
    const present = [];

    for (const ef of enforcementFiles) {
      const status = checkEnforcementFileRef(ef.path, manifest);
      if (status === null) {
        if (ef.required) {
          missing.push(ef.label);
        } else {
          // GEMINI.md expected to be missing everywhere — note as gap, not failure
          warn(`${relProject} [${manifest}]: ${ef.label} absent (expected gap — template at .agents-workspace/templates/GEMINI.md)`);
        }
      } else if (status === 'missing-ref') {
        noRef.push(ef.label);
        present.push(ef.label);
      } else {
        present.push(ef.label);
      }
    }

    const prefix = `${relProject} [${manifest}]`;

    if (missing.length > 0) {
      warn(`${prefix}: enforcement files missing — ${missing.join(', ')}`);
    }

    if (noRef.length > 0) {
      warn(`${prefix}: present but no manifest reference in — ${noRef.join(', ')}`);
    }

    const requiredPresent = present.filter(l => l !== 'GEMINI.md');
    if (missing.length === 0 && noRef.length === 0 && requiredPresent.length >= 3) {
      pass(`${prefix}: enforcement files aligned`);
    }
  }
}

if (projectsChecked === 0) {
  warn('ossa-manifest-alignment: no projects with .agents/agents/*.ossa.yaml found');
}

outputAndExit();
