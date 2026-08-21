import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RepoCollector } from '../src/repo-collector.js';

function initGitRepo(dir: string) {
  execSync('git init -q -b main', { cwd: dir });
  execSync('git config user.email test@example.com', { cwd: dir });
  execSync('git config user.name test', { cwd: dir });
}

const repoPolicy = {
  SOURCE: ['src', 'packages'],
  GENERATED: ['dist'],
  RECOVERY: ['quarantine'],
};

describe('RepoCollector', () => {
  let repoDir: string;
  const collector = new RepoCollector();

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-repo-collector-'));
    initGitRepo(repoDir);
  });

  afterEach(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('reports FAIL/REPO-000 for a target that does not exist, with no further evidence', () => {
    const evidence = collector.collect(join(repoDir, 'nope'), { repoPolicy });
    expect(evidence).toHaveLength(1);
    expect(evidence[0].rule).toBe('REPO-000');
    expect(evidence[0].status).toBe('FAIL');
  });

  it('classifies a known SOURCE directory as PASS/REPO-COMPLIANT', () => {
    mkdirSync(join(repoDir, 'src'));
    const evidence = collector.collect(repoDir, { repoPolicy });
    const e = evidence.find(x => x.raw?.item === 'src');
    expect(e?.status).toBe('PASS');
    expect(e?.rule).toBe('REPO-COMPLIANT');
    expect(e?.normalized.classification).toBe('SOURCE');
  });

  it('flags an unrecognized directory as FAIL/REPO-001', () => {
    mkdirSync(join(repoDir, 'mystery-dir'));
    const evidence = collector.collect(repoDir, { repoPolicy });
    const e = evidence.find(x => x.raw?.item === 'mystery-dir');
    expect(e?.status).toBe('FAIL');
    expect(e?.rule).toBe('REPO-001');
  });

  it('flags a committed GENERATED directory as FAIL/REPO-002', () => {
    mkdirSync(join(repoDir, 'dist'));
    writeFileSync(join(repoDir, 'dist', 'out.js'), '// built');
    execSync('git add -f dist', { cwd: repoDir });
    execSync('git commit -q -m "commit dist"', { cwd: repoDir });
    const evidence = collector.collect(repoDir, { repoPolicy });
    const e = evidence.find(x => x.raw?.item === 'dist');
    expect(e?.status).toBe('FAIL');
    expect(e?.rule).toBe('REPO-002');
  });

  it('does not flag an untracked GENERATED directory (not yet committed)', () => {
    mkdirSync(join(repoDir, 'dist'));
    const evidence = collector.collect(repoDir, { repoPolicy });
    const e = evidence.find(x => x.raw?.item === 'dist');
    expect(e?.status).toBe('PASS');
  });

  it('flags a committed RECOVERY directory as FAIL/REPO-003', () => {
    mkdirSync(join(repoDir, 'quarantine'));
    writeFileSync(join(repoDir, 'quarantine', 'old.txt'), 'legacy');
    execSync('git add quarantine', { cwd: repoDir });
    execSync('git commit -q -m "commit quarantine"', { cwd: repoDir });
    const evidence = collector.collect(repoDir, { repoPolicy });
    const e = evidence.find(x => x.raw?.item === 'quarantine');
    expect(e?.status).toBe('FAIL');
    expect(e?.rule).toBe('REPO-003');
  });

  it('never emits evidence for the .git directory itself (regression: .git is a real directory, not just excluded when a file)', () => {
    const evidence = collector.collect(repoDir, { repoPolicy });
    expect(evidence.some(x => x.raw?.item === '.git')).toBe(false);
  });

  it('does not emit inventory evidence for plain files, only directories', () => {
    writeFileSync(join(repoDir, 'README.md'), 'hello');
    const evidence = collector.collect(repoDir, { repoPolicy });
    expect(evidence.some(x => x.raw?.item === 'README.md')).toBe(false);
  });

  it('reports REPO-004 when .agents/ is absent, and no AGENTS.md findings when it is absent too', () => {
    const evidence = collector.collect(repoDir, { repoPolicy });
    const agentsEvid = evidence.find(x => x.artifact.path.endsWith('.agents'));
    expect(agentsEvid?.rule).toBe('REPO-004');
    expect(agentsEvid?.status).toBe('FAIL');
    // No .agents/AGENTS.md check should run at all when .agents/ itself is missing.
    expect(evidence.filter(x => x.artifact.path.endsWith('AGENTS.md') && !x.artifact.path.endsWith(join(repoDir, 'AGENTS.md')))).toHaveLength(0);
  });

  it('reports REPO-006-INFO when a root AGENTS.md shim exists, REPO-006 when it does not', () => {
    const withoutShim = collector.collect(repoDir, { repoPolicy });
    const rootEvidWithout = withoutShim.find(x => x.artifact.path === join(repoDir, 'AGENTS.md'));
    expect(rootEvidWithout?.rule).toBe('REPO-006');
    expect(rootEvidWithout?.status).toBe('FAIL');

    writeFileSync(join(repoDir, 'AGENTS.md'), '# shim');
    const withShim = collector.collect(repoDir, { repoPolicy });
    const rootEvidWith = withShim.find(x => x.artifact.path === join(repoDir, 'AGENTS.md'));
    expect(rootEvidWith?.rule).toBe('REPO-006-INFO');
    expect(rootEvidWith?.status).toBe('PASS');
  });
});
