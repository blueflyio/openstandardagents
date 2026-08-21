import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parse as parseYaml } from 'yaml';

export function findOssaRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'spec/contracts/repository.yaml'))) {
      return dir;
    }
    dir = join(dir, '..');
  }
  return join(dirname(fileURLToPath(import.meta.url)), '../../..');
}

export function loadYaml(filePath: string): any {
  if (!existsSync(filePath)) return {};
  try {
    return parseYaml(readFileSync(filePath, 'utf8'));
  } catch {
    return {};
  }
}

export function loadPolicies(repoPath: string) {
  const ossaRoot = findOssaRoot();
  const repoGlobalRaw = readFileSync(join(ossaRoot, 'spec/contracts/repository.yaml'), 'utf8');
  const gitGlobalRaw = readFileSync(join(ossaRoot, 'spec/contracts/git.yaml'), 'utf8');
  const receiptsGlobalRaw = readFileSync(join(ossaRoot, 'spec/contracts/receipts.yaml'), 'utf8');
  const governanceGlobalRaw = readFileSync(join(ossaRoot, 'spec/contracts/governance.yaml'), 'utf8');

  const repoGlobal = parseYaml(repoGlobalRaw) || {};
  const gitGlobal = parseYaml(gitGlobalRaw) || {};
  const receiptsGlobal = parseYaml(receiptsGlobalRaw) || {};
  const governanceGlobal = parseYaml(governanceGlobalRaw) || {};

  let localRepoOverride = loadYaml(join(repoPath, '.repository.yml'));
  if (Object.keys(localRepoOverride).length === 0) {
    localRepoOverride = loadYaml(join(repoPath, '.agents', 'repository.yml'));
  }

  const mergedRepoPolicy = {
    SOURCE: [...(repoGlobal.source || []), ...(localRepoOverride.source || [])],
    CONTRACT: [...(repoGlobal.contract || []), ...(localRepoOverride.contract || [])],
    GENERATED: [...(repoGlobal.generated || []), ...(localRepoOverride.generated || [])],
    RUNTIME: [...(repoGlobal.runtime || []), ...(localRepoOverride.runtime || [])],
    RECOVERY: [...(repoGlobal.recovery || []), ...(localRepoOverride.recovery || [])],
  };

  const hash = createHash('sha256')
    .update(repoGlobalRaw)
    .update(gitGlobalRaw)
    .update(receiptsGlobalRaw)
    .update(governanceGlobalRaw)
    .update(JSON.stringify(localRepoOverride))
    .digest('hex');

  return { repoPolicy: mergedRepoPolicy, gitPolicy: gitGlobal, receiptsPolicy: receiptsGlobal, governancePolicy: governanceGlobal, rulesetHash: hash };
}

export function classifyDirectory(name: string, policy: any): string {
  for (const [cls, list] of Object.entries(policy)) {
    if ((list as string[]).includes(name)) {
      return cls;
    }
  }
  return 'UNKNOWN';
}

export function getTrackedState(repoPath: string, name: string): 'TRACKED' | 'UNTRACKED' | 'IGNORED' {
  try {
    try {
      execSync(`git check-ignore -q "${name}"`, { cwd: repoPath, stdio: 'ignore' });
      return 'IGNORED';
    } catch {
      // Not ignored
    }
    const lsFiles = execSync(`git ls-files "${name}"`, { cwd: repoPath, encoding: 'utf-8' }).trim();
    if (lsFiles.length > 0) return 'TRACKED';
    return 'UNTRACKED';
  } catch (e) {
    return 'UNTRACKED';
  }
}
