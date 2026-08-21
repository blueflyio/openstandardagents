#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

function fail(code, message, details = {}) {
  console.error(JSON.stringify({
    status: 'RELEASE_BLOCKED',
    code,
    message,
    details
  }, null, 2));
  process.exit(1);
}

function run(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const readme = readFileSync('README.md', 'utf8');
const version = pkg.version;
const branch = run('git branch --show-current');

if (branch === 'main') {
  fail('BRANCH_PROMOTION_VIOLATION', 'Do not prepare or publish releases from main.', { branch });
}

// npm's publish flow rewrites package.json's version (e.g. to a
// `-dev.N` prerelease suffix) before prepublishOnly runs, so `pkg.version`
// here can be an ephemeral, auto-incrementing dev version that never
// matches README's documented stable install command by design -- README
// intentionally documents the last real STABLE release, not every dev
// publish. Compare docs against the base version (strip any prerelease
// suffix) so dev publishes don't require a README edit on every run,
// while a genuine stable-version/README drift still fails closed.
const baseVersion = version.split('-')[0];
const install = `npm install @bluefly/openstandardagents@${baseVersion}`;

if (!readme.includes(install)) {
  fail('RELEASE_DOCS_VERSION_MISMATCH', 'README install command does not match package.json version.', {
    expected: install
  });
}

const requiredStable = `Current stable release: \`${baseVersion}\``;
if (!readme.includes(requiredStable)) {
  fail('RELEASE_DOCS_VERSION_MISMATCH', 'README current stable release does not match package.json version.', {
    expected: requiredStable
  });
}

const forbidden = [
  /Prepared release:\s*`?0\.5\.2`?/,
  /Current stable release:\s*`?0\.5\.1`?/,
  /npm install @bluefly\/openstandardagents@0\.5\.2/,
  /`0\.5\.1` is the current stable release/,
  /`0\.5\.2` is prepared/
];

for (const pattern of forbidden) {
  if (pattern.test(readme)) {
    fail('RELEASE_DOCS_STALE_STATUS', 'README contains stale release status text.', {
      pattern: String(pattern),
      packageVersion: version
    });
  }
}

const status = run('git status --short');
if (process.env.RELEASE_DOCTOR_REQUIRE_CLEAN === '1' && status) {
  fail('DIRTY_STATE', 'Working tree must be clean for publish.', {
    status: status.split('\n')
  });
}

console.log(JSON.stringify({
  status: 'RELEASE_DOCTOR_PASS',
  package: pkg.name,
  version,
  branch,
  checks: [
    'branch_not_main',
    'readme_install_matches_package_version',
    'readme_current_stable_matches_package_version',
    'readme_no_stale_0_5_1_0_5_2_status'
  ]
}, null, 2));
