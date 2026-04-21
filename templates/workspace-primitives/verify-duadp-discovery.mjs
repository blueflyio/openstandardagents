#!/usr/bin/env node
/**
 * verify-duadp-discovery.mjs
 *
 * Verifies each registered DUADP agent is discoverable via:
 *   GET https://discover.duadp.org/api/v1/agents/<gaid>
 *
 * GAIDs are sourced by scanning worktrees/ for *.ossa.yaml files and reading
 * the top-level `gaid` field from each manifest.
 *
 * Usage:
 *   node .agents-workspace/verify-duadp-discovery.mjs
 *   node .agents-workspace/verify-duadp-discovery.mjs --json
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT        = resolve(import.meta.dirname, '..');
const WORKTREES   = join(ROOT, 'worktrees');
const DISCOVER_BASE = 'https://discover.duadp.org/api/v1/agents';

const jsonMode = process.argv.includes('--json');

// ── Walk worktrees for *.ossa.yaml ────────────────────────────────────────────

function findOssaYamls(dir) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.git') || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findOssaYamls(full));
    } else if (entry.isFile() && entry.name.endsWith('.ossa.yaml')) {
      results.push(full);
    }
  }
  return results;
}

// ── Extract gaid from manifest ────────────────────────────────────────────────
// Reads the raw YAML as text and extracts `gaid:` with a simple regex
// (avoids pulling in a YAML parser dependency).

function extractGaid(manifestPath) {
  try {
    const content = readFileSync(manifestPath, 'utf8');
    const match = content.match(/^\s*gaid\s*:\s*['"]?([^\s'"#\n]+)['"]?/m);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

// ── Check discoverability for one GAID ───────────────────────────────────────

async function checkDiscovery(gaid) {
  const url = `${DISCOVER_BASE}/${encodeURIComponent(gaid)}`;
  const res = await fetch(url, { method: 'GET' }).catch(err => ({
    ok: false,
    status: 0,
    _err: err.message,
  }));

  if (res.ok) {
    return { status: 'found', httpStatus: res.status };
  }

  return {
    status: res.status === 404 ? 'not-found' : 'error',
    httpStatus: res.status ?? 0,
    error: res._err ?? undefined,
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (!jsonMode) {
    console.log('🔍 DUADP Agent Discovery Verification');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Endpoint base: ${DISCOVER_BASE}/<gaid>`);
    console.log('');
  }

  const manifests = findOssaYamls(WORKTREES);

  if (!manifests.length) {
    if (!jsonMode) console.log('No *.ossa.yaml files found under worktrees/. Nothing to verify.');
    if (jsonMode) console.log(JSON.stringify({ ok: true, results: [] }, null, 2));
    process.exit(0);
  }

  // Collect manifests that carry a gaid field
  const entries = manifests.map(p => ({
    manifest: p.replace(ROOT + '/', ''),
    gaid: extractGaid(p),
    path: p,
  }));

  const withGaid    = entries.filter(e => e.gaid);
  const withoutGaid = entries.filter(e => !e.gaid);

  if (!jsonMode) {
    console.log(`Found ${manifests.length} manifest(s): ${withGaid.length} with gaid, ${withoutGaid.length} without gaid.\n`);
    if (withoutGaid.length) {
      for (const e of withoutGaid) {
        console.log(`  [SKIP]  ${e.manifest}  (no gaid field)`);
      }
      console.log('');
    }
  }

  if (!withGaid.length) {
    if (!jsonMode) console.log('No GAIDs found — nothing to verify with discover endpoint.');
    if (jsonMode) console.log(JSON.stringify({ ok: true, results: [], skipped: withoutGaid.length }, null, 2));
    process.exit(0);
  }

  const results = [];
  let failed = false;

  for (const entry of withGaid) {
    const check = await checkDiscovery(entry.gaid);
    const row = { manifest: entry.manifest, gaid: entry.gaid, ...check };
    results.push(row);

    if (!jsonMode) {
      if (check.status === 'found') {
        console.log(`  [ OK ]  ${entry.gaid}  →  ${entry.manifest}`);
      } else if (check.status === 'not-found') {
        console.log(`  [MISS]  ${entry.gaid}  →  ${entry.manifest}  (HTTP 404 — not yet registered?)`);
        failed = true;
      } else {
        console.log(`  [ERR ]  ${entry.gaid}  →  ${entry.manifest}  (HTTP ${check.httpStatus}) ${check.error ?? ''}`);
        failed = true;
      }
    }
  }

  const foundCount    = results.filter(r => r.status === 'found').length;
  const notFoundCount = results.filter(r => r.status === 'not-found').length;
  const errorCount    = results.filter(r => r.status === 'error').length;

  if (jsonMode) {
    console.log(JSON.stringify(
      { ok: !failed, results, foundCount, notFoundCount, errorCount, skipped: withoutGaid.length },
      null, 2,
    ));
  } else {
    console.log('');
    console.log(`verify-duadp-discovery: ${foundCount} found, ${notFoundCount} not-found, ${errorCount} error, ${withoutGaid.length} skipped`);
  }

  process.exit(failed ? 1 : 0);
}

main().catch(err => {
  console.error('verify-duadp-discovery fatal:', err.message);
  process.exit(1);
});
