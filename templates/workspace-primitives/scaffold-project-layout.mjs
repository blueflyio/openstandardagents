#!/usr/bin/env node
/**
 * Scaffold canonical project layout in a given directory.
 * Creates only: .agents/, docs/, and .gitkeep (or docs/README.md) if missing.
 * Does NOT overwrite existing files. Does NOT create LICENSE, AGENTS.md, etc.
 *
 * Usage: node .agents-workspace/scaffold-project-layout.mjs <path-to-project-root>
 */

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const target = process.argv[2];
if (!target) {
  console.error('Usage: node .agents-workspace/scaffold-project-layout.mjs <path-to-project-root>');
  process.exit(1);
}

const dir = resolve(ROOT, target);
if (!existsSync(dir)) {
  console.error('Directory does not exist:', dir);
  process.exit(1);
}

const created = [];
for (const name of ['.agents', 'docs']) {
  const path = join(dir, name);
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true });
    created.push(path);
  }
}
const gitkeep = join(dir, '.agents', '.gitkeep');
if (existsSync(join(dir, '.agents')) && !existsSync(gitkeep)) {
  writeFileSync(gitkeep, '');
  created.push(gitkeep);
}
const docsReadme = join(dir, 'docs', 'README.md');
if (existsSync(join(dir, 'docs')) && !existsSync(docsReadme)) {
  writeFileSync(docsReadme, '# Docs\n\nProject documentation. See OWNERSHIP.md (workspace root) for canonical layout.\n');
  created.push(docsReadme);
}

if (created.length) {
  console.log('Created:', created.join('\n         '));
} else {
  console.log('Nothing to create; .agents/ and docs/ already present.');
}
