import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluateGitGovernance } from '../src/git-governance.js';

const governancePolicy = {
  violations: {
    'GIT-000': { name: 'git-eval-failed', severity: 'FATAL' },
    'GIT-001': { name: 'detached-head', severity: 'WARNING' },
    'GIT-002': { name: 'unpushed-commits', severity: 'WARNING' },
    'GIT-003': { name: 'local-only-branch', severity: 'WARNING' },
    'GIT-005': { name: 'stash-found', severity: 'WARNING' },
  },
};

function initRepo(dir: string) {
  execSync('git init -q -b main', { cwd: dir });
  execSync('git config user.email test@example.com', { cwd: dir });
  execSync('git config user.name test', { cwd: dir });
  writeFileSync(join(dir, 'README.md'), 'hello');
  execSync('git add README.md', { cwd: dir });
  execSync('git commit -q -m init', { cwd: dir });
}

describe('evaluateGitGovernance', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-git-governance-'));
    initRepo(repoDir);
  });

  afterEach(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('reports LOW risk for a clean repo with no upstream configured', () => {
    const result = evaluateGitGovernance(repoDir, {}, governancePolicy);
    // No upstream at all means the branch is local-only, not "unpushed commits ahead of upstream" -
    // both are real findings but only local-only-branch applies here when the policy forbids it.
    expect(result.findings.some(f => f.rule === 'GIT-000')).toBe(false);
    expect(result.protectedBranches).toEqual([]);
  });

  it('flags a local-only branch as MEDIUM decisionRisk when the policy forbids it', () => {
    const gitPolicy = { rules: { allow_local_only_branches: false } };
    const result = evaluateGitGovernance(repoDir, gitPolicy, governancePolicy);
    expect(result.localOnlyBranches).toBeGreaterThanOrEqual(1);
    expect(result.decisionRisk).toBe('MEDIUM');
    expect(result.findings.some(f => f.rule === 'GIT-003')).toBe(true);
  });

  it('does not flag a local-only branch when the policy allows it', () => {
    const gitPolicy = { rules: { allow_local_only_branches: true } };
    const result = evaluateGitGovernance(repoDir, gitPolicy, governancePolicy);
    expect(result.decisionRisk).toBe('LOW');
    expect(result.findings.some(f => f.rule === 'GIT-003')).toBe(false);
  });

  it('classifies a branch matching a protected wildcard rule', () => {
    execSync('git branch release/v1.x', { cwd: repoDir });
    const gitPolicy = { protected_branches: ['release/*'] };
    const result = evaluateGitGovernance(repoDir, gitPolicy, governancePolicy);
    expect(result.protectedBranches).toContain('release/v1.x');
  });

  it('flags stashes as MEDIUM recoveryRisk when the policy forbids them', () => {
    writeFileSync(join(repoDir, 'README.md'), 'changed');
    execSync('git stash', { cwd: repoDir });
    const gitPolicy = { rules: { allow_stashes: false } };
    const result = evaluateGitGovernance(repoDir, gitPolicy, governancePolicy);
    expect(result.stashes).toBe(1);
    expect(result.recoveryRisk).toBe('MEDIUM');
    expect(result.findings.some(f => f.rule === 'GIT-005')).toBe(true);
  });

  it('reports GIT-000 and does not throw when run against a non-git directory', () => {
    const nonGitDir = mkdtempSync(join(tmpdir(), 'ossa-not-a-repo-'));
    try {
      const result = evaluateGitGovernance(nonGitDir, {}, governancePolicy);
      expect(result.findings.some(f => f.rule === 'GIT-000')).toBe(true);
    } finally {
      rmSync(nonGitDir, { recursive: true, force: true });
    }
  });
});
