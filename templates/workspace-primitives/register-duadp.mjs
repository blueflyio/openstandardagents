#!/usr/bin/env node
/**
 * register-duadp.mjs
 *
 * POSTs each *.ossa.yaml found under worktrees/ to the DUADP registration
 * endpoint: https://register.duadp.org/api/v1/agents
 *
 * Auth: DUADP_TOKEN env var — inject via op run --env-file=.op-env
 *
 * Usage:
 *   node .agents-workspace/register-duadp.mjs
 *   node .agents-workspace/register-duadp.mjs --json
 *   node .agents-workspace/register-duadp.mjs --dry-run
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { load as yamlLoad } from 'js-yaml';

const ROOT       = resolve(import.meta.dirname, '..');
const WORKTREES  = join(ROOT, 'worktrees');
const REGISTER_URL = 'https://register.duadp.org/api/v1/agents';

const jsonMode = process.argv.includes('--json');
const dryRun   = process.argv.includes('--dry-run');

// ── Auth token ────────────────────────────────────────────────────────────────
// Inject via: op run --env-file=/Users/flux423/Sites/blueflyio/.secrets/.op-env --account blueflyiollc -- node register-duadp.mjs

function authToken() {
  const token = process.env.DUADP_TOKEN?.trim();
  if (!token) {
    console.warn('  [WARN] DUADP_TOKEN not set — inject via op run --env-file=.op-env');
    return null;
  }
  return token;
}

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

// ── Register one manifest ─────────────────────────────────────────────────────

async function registerManifest(manifestPath, token) {
  const content = readFileSync(manifestPath, 'utf8');
  let parsed = null;
  try {
    parsed = yamlLoad(content);
  } catch (err) {
    return { status: 'fail', httpStatus: 0, error: 'Invalid YAML: ' + err.message };
  }

  // Inject emotion risk profile (Phase 5 of OEP Integration)
  if (parsed.kind === 'Agent') {
    const emotionConfig = parsed?.cognition?.emotion ?? {};
    
    // Defaulting to compliant/no alerts statically here for the script scope.
    // In production, this might be fetched from a local metrics endpoint.
    parsed.emotion_risk_profile = {
      recent_alert_rate: 0,
      risk_band: 'low',
      transparency_compliant: emotionConfig?.transparency?.allowSuppression === false,
      alert_history: []
    };
  }

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(REGISTER_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(parsed),
  }).catch(err => ({ ok: false, status: 0, _err: err.message }));

  if (res.ok) {
    let gaid = null;
    try {
      const body = await res.json();
      gaid = body?.gaid ?? body?.data?.gaid ?? null;
    } catch {
      // non-JSON body — ignore
    }
    return { status: 'ok', gaid, httpStatus: res.status };
  }

  let errDetail = '';
  try { errDetail = await res.text(); } catch {}
  return {
    status: 'fail',
    httpStatus: res.status ?? 0,
    error: res._err ?? errDetail.slice(0, 200),
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (!jsonMode) {
    console.log('📡 DUADP Agent Registration');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Endpoint: ${REGISTER_URL}`);
    if (dryRun) console.log('   [DRY RUN — no requests sent]');
    console.log('');
  }

  const manifests = findOssaYamls(WORKTREES);

  if (!manifests.length) {
    if (!jsonMode) console.log('No *.ossa.yaml files found under worktrees/. Nothing to register.');
    if (jsonMode) console.log(JSON.stringify({ ok: true, registered: [], skipped: 0 }, null, 2));
    process.exit(0);
  }

  if (!jsonMode) console.log(`Found ${manifests.length} manifest(s):\n`);

  const token = authToken();
  if (!token && !jsonMode) {
    console.warn('  [WARN] DUADP_TOKEN not set — inject via op run --env-file=.op-env');
  }

  const results = [];

  for (const manifestPath of manifests) {
    const rel = manifestPath.replace(ROOT + '/', '');

    if (dryRun) {
      if (!jsonMode) console.log(`  [DRY]  ${rel}`);
      results.push({ manifest: rel, status: 'dry-run' });
      continue;
    }

    const result = await registerManifest(manifestPath, token);
    const entry = { manifest: rel, ...result };
    results.push(entry);

    if (!jsonMode) {
      if (result.status === 'ok') {
        const gaidStr = result.gaid ? `  gaid=${result.gaid}` : '';
        console.log(`  [ OK ]  ${rel}${gaidStr}`);
      } else {
        console.log(`  [FAIL]  ${rel}  (HTTP ${result.httpStatus}) ${result.error ?? ''}`);
      }
    }
  }

  const okCount   = results.filter(r => r.status === 'ok').length;
  const failCount = results.filter(r => r.status === 'fail').length;
  const dryCount  = results.filter(r => r.status === 'dry-run').length;
  const failed    = failCount > 0;

  if (jsonMode) {
    console.log(JSON.stringify({ ok: !failed, results, okCount, failCount, dryCount }, null, 2));
  } else {
    console.log('');
    console.log(`register-duadp: ${okCount} ok, ${failCount} fail, ${dryCount} dry-run`);
  }

  process.exit(failed ? 1 : 0);
}

main().catch(err => {
  console.error('register-duadp fatal:', err.message);
  process.exit(1);
});
