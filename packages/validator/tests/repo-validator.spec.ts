import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRepo, auditRepo, createFinding } from '../src/repo-validator.js';

function initGitRepo(dir: string) {
  execSync('git init -q -b main', { cwd: dir });
  execSync('git config user.email test@example.com', { cwd: dir });
  execSync('git config user.name test', { cwd: dir });
}

// The real spec/contracts/git.yaml policy sets allow_local_only_branches: false,
// so a plain `git init` repo (no upstream) always trips GIT-003. Give the repo a
// bare remote + upstream tracking to isolate the "clean repository" case.
function initGitRepoWithUpstream(dir: string) {
  initGitRepo(dir);
  const bareDir = mkdtempSync(join(tmpdir(), 'ossa-bare-remote-'));
  execSync(`git init -q --bare ${bareDir}`);
  execSync(`git remote add origin ${bareDir}`, { cwd: dir });
  writeFileSync(join(dir, '.gitkeep'), '');
  execSync('git add .gitkeep', { cwd: dir });
  execSync('git commit -q -m init', { cwd: dir });
  execSync('git push -q -u origin main', { cwd: dir });
  return bareDir;
}

describe('createFinding', () => {
  it('uses declared violation metadata when the rule is known to the governance policy', () => {
    const policy = { violations: { 'REPO-001': { name: 'unknown-dir', severity: 'ERROR', repairable: true } } };
    const finding = createFinding(policy, 'REPO-001', 'msg', 'some-dir');
    expect(finding).toMatchObject({
      rule: 'REPO-001',
      category: 'REPO',
      name: 'unknown-dir',
      severity: 'ERROR',
      repairable: true,
      requiresOwnerReview: false,
    });
  });

  it('falls back to UNKNOWN_VIOLATION/WARNING for a rule the policy does not declare', () => {
    const finding = createFinding({ violations: {} }, 'REPO-999', 'msg');
    expect(finding.name).toBe('UNKNOWN_VIOLATION');
    expect(finding.severity).toBe('WARNING');
    expect(finding.requiresOwnerReview).toBe(true);
  });
});

describe('validateRepo', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-validate-repo-'));
    initGitRepo(repoDir);
  });

  afterEach(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('flags a repository missing .agents/ as REPO-004', () => {
    const result = validateRepo(repoDir);
    expect(result.findings.some(f => f.rule === 'REPO-004')).toBe(true);
  });

  it('does not flag REPO-004 once .agents/ exists, but still flags missing AGENTS.md inside it', () => {
    mkdirSync(join(repoDir, '.agents'));
    const result = validateRepo(repoDir);
    expect(result.findings.some(f => f.rule === 'REPO-004')).toBe(false);
    expect(result.findings.some(f => f.rule === 'REPO-005')).toBe(true);
  });

  it('flags an unknown top-level directory as REPO-001', () => {
    mkdirSync(join(repoDir, 'totally-unrecognized-dir'));
    const result = validateRepo(repoDir);
    expect(result.inventory.some(i => i.name === 'totally-unrecognized-dir' && i.classification === 'UNKNOWN')).toBe(true);
    expect(result.findings.some(f => f.rule === 'REPO-001' && f.directory === 'totally-unrecognized-dir')).toBe(true);
  });

  it('includes git governance state (recoveryRisk/decisionRisk) in the result', () => {
    const result = validateRepo(repoDir);
    expect(result.gitState).toBeDefined();
    expect(['LOW', 'MEDIUM', 'HIGH']).toContain(result.gitState.recoveryRisk);
  });

  it('produces a stable, sorted inventory and findings order', () => {
    mkdirSync(join(repoDir, 'zzz-unknown'));
    mkdirSync(join(repoDir, 'aaa-unknown'));
    const result = validateRepo(repoDir);
    const names = result.inventory.map(i => i.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it('reports REPO-000 for a target path that does not exist', () => {
    const result = validateRepo(join(repoDir, 'does-not-exist'));
    expect(result.findings.some(f => f.rule === 'REPO-000')).toBe(true);
    expect(result.inventory).toEqual([]);
  });
});

describe('auditRepo', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-audit-repo-'));
    initGitRepo(repoDir);
  });

  afterEach(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('scores a repository with zero findings at 100', () => {
    let bareDir = '';
    try {
      bareDir = initGitRepoWithUpstream(repoDir);
      mkdirSync(join(repoDir, '.agents'));
      writeFileSync(join(repoDir, '.agents', 'AGENTS.md'), '# agents');
      writeFileSync(join(repoDir, 'AGENTS.md'), '# shim');
      const result = auditRepo(repoDir);
      expect(result.repositoryScore).toBe(100);
      expect(result.contractComplianceScore).toBe(100);
    } finally {
      if (bareDir) rmSync(bareDir, { recursive: true, force: true });
    }
  });

  it('reduces repositoryScore and contractComplianceScore for each WARNING-severity finding', () => {
    // A repo missing .agents/AGENTS.md carries a WARNING-class finding by default policy.
    mkdirSync(join(repoDir, '.agents'));
    const result = auditRepo(repoDir);
    expect(result.repositoryScore).toBeLessThan(100);
    expect(result.slopRiskScore).toBeGreaterThan(0);
  });

  it('never returns a negative score', () => {
    for (let i = 0; i < 10; i++) {
      mkdirSync(join(repoDir, `unknown-dir-${i}`));
    }
    const result = auditRepo(repoDir);
    expect(result.repositoryScore).toBeGreaterThanOrEqual(0);
    expect(result.contractComplianceScore).toBeGreaterThanOrEqual(0);
  });

  it('reports 0 receiptCoverage when .agents/RECEIPTS does not exist', () => {
    const result = auditRepo(repoDir);
    expect(result.receiptCoverage).toBe(0);
  });
});
