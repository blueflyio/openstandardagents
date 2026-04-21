import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const TARGET_DIR    = path.resolve('__RESTRICTED/platform-agents');
const TARGET_SCRIPT = 'run-primitives.mjs';

if (!fs.existsSync(TARGET_DIR)) {
  console.warn(`⚠️  platform-agents not found at ${TARGET_DIR} — skipping`);
  process.exit(0);
}

// Derive OSSA version dynamically from @bluefly/openstandardagents — TARGET_DIR first, then workspace root.
function resolveOssaVersion() {
  const candidates = [
    path.join(TARGET_DIR, 'node_modules', '@bluefly', 'openstandardagents', 'dist', 'utils', 'version.js'),
    path.resolve('node_modules', '@bluefly', 'openstandardagents', 'dist', 'utils', 'version.js'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const req = createRequire(candidate);
      const mod = req(candidate);
      return typeof mod.getApiVersion === 'function' ? mod.getApiVersion() : null;
    } catch {
      // try next candidate
    }
  }
  return null;
}

const ossaVersion = resolveOssaVersion();
const extraEnv    = ossaVersion ? { OSSA_VERSION: ossaVersion } : {};
const childEnv    = { ...process.env, ...extraEnv };

const passedArgs = process.argv.slice(2);

if (fs.existsSync(path.join(TARGET_DIR, TARGET_SCRIPT))) {
  const label = ossaVersion ? ` (OSSA_VERSION=${ossaVersion})` : '';
  console.log(`Executing ${TARGET_SCRIPT} in ${TARGET_DIR}${label}...`);
  const result = spawnSync(process.execPath, [TARGET_SCRIPT, ...passedArgs], {
    cwd: TARGET_DIR,
    stdio: 'inherit',
    env: { ...childEnv, PATH: `${path.dirname(process.execPath)}:${process.env.PATH || ''}` },
  });
  process.exit(result.status ?? 0);
} else if (fs.existsSync(path.join(TARGET_DIR, 'package.json'))) {
  const label = ossaVersion ? ` (OSSA_VERSION=${ossaVersion})` : '';
  console.log(`Executing npm run primitives in ${TARGET_DIR}${label}...`);
  const result = spawnSync('npm', ['run', 'primitives', '--', ...passedArgs], {
    cwd: TARGET_DIR,
    stdio: 'inherit',
    env: { ...childEnv, PATH: `${process.env.PATH || ''}:/opt/homebrew/bin:/usr/local/bin` },
  });
  process.exit(result.status ?? 0);
} else {
  console.log(`No primitives execution found in ${TARGET_DIR}. Skipping.`);
}
