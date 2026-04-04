#!/usr/bin/env node
/**
 * skills-browser-pipeline-status.mjs
 *
 * Verifies the latest GitLab pipeline for drupal/skills_browser on release/v0.1.x.
 * Uses GITLAB_TOKEN env or ~/.tokens/gitlab (no token => skip with exit 0).
 *
 * Invoke: node .agents-workspace/skills-browser-pipeline-status.mjs [--json]
 */

import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const jsonMode = process.argv.includes('--json');

const PROJECT = 'blueflyio%2Fagent-platform%2Fdrupal%2Fskills_browser';
const REF = 'release/v0.1.x';

function loadToken() {
  const env = process.env.GITLAB_TOKEN?.trim();
  if (env) return env;
  const p = join(homedir(), '.tokens', 'gitlab');
  if (existsSync(p)) {
    try {
      return readFileSync(p, 'utf8').trim().replace(/\r?\n/g, '');
    } catch {
      return '';
    }
  }
  return '';
}

const token = loadToken();
const results = { pass: [], warn: [], fail: [], ok: true };

function pass(m) {
  results.pass.push(m);
}
function warn(m) {
  results.warn.push(m);
}
function fail(m) {
  results.fail.push(m);
  results.ok = false;
}

if (!token) {
  warn('GITLAB_TOKEN / ~/.tokens/gitlab missing — skip pipeline check');
  if (jsonMode) console.log(JSON.stringify(results, null, 2));
  else {
    console.log('\nskills_browser pipeline status');
    for (const m of results.warn) console.log(`  [WARN] ${m}`);
    console.log('');
  }
  process.exit(0);
}

try {
  const url = `https://gitlab.com/api/v4/projects/${PROJECT}/pipelines?ref=${encodeURIComponent(REF)}&per_page=1`;
  const res = await fetch(url, {
    headers: { 'PRIVATE-TOKEN': token },
  });
  if (!res.ok) {
    fail(`GitLab API ${res.status} for pipelines ref=${REF}`);
  } else {
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      warn(`no pipelines found for ref ${REF}`);
    } else {
      const p = data[0];
      const status = p.status || '';
      const web = p.web_url || '';
      if (status === 'success') {
        pass(`latest pipeline success: ${web} (${p.sha?.slice(0, 8) || '?'})`);
      } else {
        fail(`latest pipeline status "${status}" (expected success): ${web}`);
      }
    }
  }
} catch (e) {
  fail(`request failed: ${e.message}`);
}

if (jsonMode) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log('\nskills_browser pipeline status');
  for (const m of results.fail) console.log(`  [FAIL] ${m}`);
  for (const m of results.warn) console.log(`  [WARN] ${m}`);
  for (const m of results.pass) console.log(`  [ OK ] ${m}`);
  console.log('');
}

process.exit(results.ok ? 0 : 1);
