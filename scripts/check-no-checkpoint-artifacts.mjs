#!/usr/bin/env node
// Fails if tracked files match the accidental agent-checkpoint artifact
// pattern (hash-prefixed root dirs carrying full.jsonl / content_hash.txt /
// prompt.txt / metadata.json). See .gitignore for the proven pattern and
// the 2026-08 incident that introduced 99/7f5e5ddecb, e4/0bdff736c5,
// fb/f1448249bd.
import { execSync } from 'node:child_process';

const PATTERN = /^[0-9a-f]{2}\/[0-9a-f]+\/.*(full\.jsonl|content_hash\.txt|prompt\.txt|metadata\.json)$/;

const tracked = execSync('git ls-tree -r --name-only HEAD', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

const hits = tracked.filter((p) => PATTERN.test(p));

if (hits.length > 0) {
  console.error('validate:no-checkpoint-artifacts: FAILED');
  console.error('Tracked files match the agent-checkpoint artifact pattern:');
  for (const h of hits) console.error(`  ${h}`);
  console.error('These must never be committed. See .gitignore.');
  process.exit(1);
}

console.log('validate:no-checkpoint-artifacts: OK (0 matches)');
