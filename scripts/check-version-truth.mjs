#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const failures = [];
function expectEqual(label, actual, expected) {
  if (actual !== expected) {
    failures.push(`${label}: ${actual} !== ${expected}`);
  }
}

const pkg = readJson('package.json');
const version = readJson('.version.json');
const release = readJson('release-state.json');
const ai = readJson('ai.json');

expectEqual('package.json version', pkg.version, version.current);
expectEqual('.version.json latest_stable', version.latest_stable, version.current);
expectEqual('release-state.json current', release.current, version.current);
expectEqual('release-state.json latestDistTag', release.latestDistTag, version.latest_published_dist);
expectEqual('ai.json metadata.version', ai.metadata?.version, version.current);
expectEqual('.version.json package', version.package, pkg.name);

const specMajorMinor = version.spec_path.split('/').pop()?.replace(/^v/, '');
if (!version.spec_version.startsWith(`${specMajorMinor}.`)) {
  failures.push(`.version.json spec_version ${version.spec_version} is outside ${version.spec_path}`);
}

for (const entry of readdirSync('packages', { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const path = join('packages', entry.name, 'package.json');
  if (!existsSync(path)) continue;
  const child = readJson(path);
  expectEqual(`${path} version`, child.version, version.current);
}

if (failures.length) {
  console.error(JSON.stringify({
    status: 'VERSION_TRUTH_FAIL',
    authority: '.version.json',
    current: version.current,
    spec_version: version.spec_version,
    failures,
  }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: 'VERSION_TRUTH_PASS',
  package: version.package,
  current: version.current,
  spec_version: version.spec_version,
  spec_path: version.spec_path,
  latest_published_dist: version.latest_published_dist,
}, null, 2));
