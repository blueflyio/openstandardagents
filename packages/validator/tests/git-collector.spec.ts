import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GitCollector } from '../src/git-collector.js';

function initRepo(dir: string) {
  execSync('git init -q -b main', { cwd: dir });
  execSync('git config user.email test@example.com', { cwd: dir });
  execSync('git config user.name test', { cwd: dir });
  writeFileSync(join(dir, 'README.md'), 'hello');
  execSync('git add README.md', { cwd: dir });
  execSync('git commit -q -m init', { cwd: dir });
}

describe('GitCollector', () => {
  let repoDir: string;
  const collector = new GitCollector();

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-git-collector-'));
    initRepo(repoDir);
  });

  afterEach(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('reports PASS for HEAD state on a checked-out branch', () => {
    const evidence = collector.collect(repoDir, { gitPolicy: {} });
    const headEvid = evidence.find(e => e.raw && 'branchOutput' in e.raw);
    expect(headEvid?.status).toBe('PASS');
    expect(headEvid?.normalized.isDetached).toBe(false);
  });

  it('reports FAIL (GIT-001) for a detached HEAD', () => {
    const sha = execSync('git rev-parse HEAD', { cwd: repoDir, encoding: 'utf-8' }).trim();
    execSync(`git checkout -q ${sha}`, { cwd: repoDir });
    const evidence = collector.collect(repoDir, { gitPolicy: {} });
    const headEvid = evidence.find(e => e.raw && 'branchOutput' in e.raw);
    expect(headEvid?.rule).toBe('GIT-001');
    expect(headEvid?.status).toBe('FAIL');
    expect(headEvid?.normalized.isDetached).toBe(true);
  });

  it('flags a local-only branch as GIT-003 only when the policy forbids it', () => {
    const gitPolicy = { rules: { allow_local_only_branches: false } };
    const evidence = collector.collect(repoDir, { gitPolicy });
    const branchEvid = evidence.find(e => e.raw?.branchName === 'main');
    expect(branchEvid?.rule).toBe('GIT-003');
    expect(branchEvid?.status).toBe('FAIL');
  });

  it('does not flag a local-only branch when the policy allows it (default)', () => {
    const evidence = collector.collect(repoDir, { gitPolicy: {} });
    const branchEvid = evidence.find(e => e.raw?.branchName === 'main');
    expect(branchEvid?.status).toBe('PASS');
  });

  it('classifies a branch matching a protected wildcard rule', () => {
    execSync('git branch release/v1.x', { cwd: repoDir });
    const gitPolicy = { protected_branches: ['release/*'] };
    const evidence = collector.collect(repoDir, { gitPolicy });
    const releaseEvid = evidence.find(e => e.raw?.branchName === 'release/v1.x');
    expect(releaseEvid?.normalized.isProtected).toBe(true);
  });

  it('flags stashes as GIT-005 only when the policy forbids them', () => {
    writeFileSync(join(repoDir, 'README.md'), 'changed');
    execSync('git stash', { cwd: repoDir });
    const gitPolicy = { rules: { allow_stashes: false } };
    const evidence = collector.collect(repoDir, { gitPolicy });
    const stashEvid = evidence.find(e => e.raw && 'stashOutput' in e.raw);
    expect(stashEvid?.rule).toBe('GIT-005');
    expect(stashEvid?.normalized.stashes).toBe(1);
  });

  it('reports GIT-000 and does not throw for a non-git directory', () => {
    const nonGitDir = mkdtempSync(join(tmpdir(), 'ossa-not-a-repo-'));
    try {
      const evidence = collector.collect(nonGitDir, { gitPolicy: {} });
      expect(evidence).toHaveLength(1);
      expect(evidence[0].rule).toBe('GIT-000');
      expect(evidence[0].status).toBe('FAIL');
    } finally {
      rmSync(nonGitDir, { recursive: true, force: true });
    }
  });
});
