#!/usr/bin/env node
/**
 * sync-registry.mjs
 *
 * Scans all worktrees for *.ossa.yaml manifests and syncs them to
 * cc.drupl.ai via JSON:API (node--agent_memory, field_agent_manifest).
 *
 * Usage:
 *   node .agents-workspace/sync-registry.mjs
 *   node .agents-workspace/sync-registry.mjs --json
 *   node .agents-workspace/sync-registry.mjs --dry-run
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

const ROOT        = resolve(import.meta.dirname, '..');
const WORKTREES   = join(ROOT, 'worktrees');
const CC_URL      = 'https://cc.drupl.ai/jsonapi/ai_context_item/agent_memory';
const TOKEN_PATH  = join(homedir(), '.tokens', 'cc-drupl-ai');

const jsonMode = process.argv.includes('--json');
const dryRun   = process.argv.includes('--dry-run');

function log(msg) { if (!jsonMode) console.log(msg); }
function readToken() {
  try { return existsSync(TOKEN_PATH) ? readFileSync(TOKEN_PATH, 'utf8').trim() : null; }
  catch { return null; }
}

function findOssaYamls(dir) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.git') || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findOssaYamls(full));
    else if (entry.isFile() && entry.name.endsWith('.ossa.yaml')) results.push(full);
  }
  return results;
}

function extractField(yaml, field) {
  const m = yaml.match(new RegExp(`^\\s*${field}\\s*:\\s*['"]?([^\\s'"#\\n]+)['"]?`, 'm'));
  return m ? m[1].trim() : '';
}

async function syncManifest(manifestPath, token) {
  const content = readFileSync(manifestPath, 'utf8');
  const gaid    = extractField(content, 'gaid');
  const name    = extractField(content, 'name');
  const title   = [gaid, name].filter(Boolean).join(' — ') || manifestPath.replace(ROOT + '/', '');

  const body = JSON.stringify({
    data: {
      type: 'ai_context_item--agent_memory',
      attributes: {
        title,
        field_kb_gaid:                    gaid,
        field_kb_agent_id:                name || gaid,
        field_kb_agent_memory_content:    content,
        field_kb_agent_memory_type:       'observation',
        field_kb_context_domain:          'registry-sync',
        field_kb_agent_memory_confidence: 1.0,
      },
    },
  });

  const headers = {
    'Content-Type': 'application/vnd.api+json',
    'Accept':       'application/vnd.api+json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(CC_URL, { method: 'POST', headers, body })
    .catch(err => ({ ok: false, status: 0, _err: err.message }));

  if (res.ok) return { status: 'ok', httpStatus: res.status };

  let detail = '';
  try { detail = (await res.text()).slice(0, 200); } catch {}
  return { status: 'fail', httpStatus: res.status ?? 0, error: res._err ?? detail };
}

async function main() {
  log('🗂️  Sync OSSA Manifests → cc.drupl.ai');
  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  log(`   Endpoint: ${CC_URL}`);
  if (dryRun) log('   [DRY RUN — no requests sent]');
  log('');

  const manifests = findOssaYamls(WORKTREES);
  if (!manifests.length) {
    log('No *.ossa.yaml files found under worktrees/. Nothing to sync.');
    if (jsonMode) console.log(JSON.stringify({ ok: true, synced: 0 }, null, 2));
    process.exit(0);
  }

  log(`Found ${manifests.length} manifest(s)\n`);

  const token = readToken();
  if (!token) log('  [WARN] No token at ~/.tokens/cc-drupl-ai — posting without auth\n');

  const results = [];
  for (const manifestPath of manifests) {
    const rel = manifestPath.replace(ROOT + '/', '');
    if (dryRun) {
      log(`  [DRY]  ${rel}`);
      results.push({ manifest: rel, status: 'dry-run' });
      continue;
    }
    const r = await syncManifest(manifestPath, token);
    results.push({ manifest: rel, ...r });
    log(r.status === 'ok' ? `  [ OK ]  ${rel}` : `  [FAIL]  ${rel}  (HTTP ${r.httpStatus}) ${r.error ?? ''}`);
  }

  const okCount   = results.filter(r => r.status === 'ok').length;
  const failCount = results.filter(r => r.status === 'fail').length;
  const dryCount  = results.filter(r => r.status === 'dry-run').length;

  if (jsonMode) {
    console.log(JSON.stringify({ ok: failCount === 0, results, okCount, failCount, dryCount }, null, 2));
  } else {
    log(`\nsync-registry: ${okCount} ok, ${failCount} fail, ${dryCount} dry-run`);
  }

  process.exit(failCount > 0 ? 1 : 0);
}

main().catch(err => {
  if (!jsonMode) console.error('sync-registry fatal:', err.message);
  process.exit(1);
});
