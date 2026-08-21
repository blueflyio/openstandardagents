import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyDirectory, getTrackedState, loadYaml } from '../src/repo-validator-utils.js';

describe('classifyDirectory', () => {
  const policy = {
    SOURCE: ['src', 'packages'],
    GENERATED: ['dist', 'node_modules'],
    RECOVERY: ['quarantine'],
  };

  it('classifies a name found in a policy bucket', () => {
    expect(classifyDirectory('src', policy)).toBe('SOURCE');
    expect(classifyDirectory('dist', policy)).toBe('GENERATED');
    expect(classifyDirectory('quarantine', policy)).toBe('RECOVERY');
  });

  it('returns UNKNOWN for a name not in any bucket', () => {
    expect(classifyDirectory('some-random-dir', policy)).toBe('UNKNOWN');
  });

  it('returns UNKNOWN for an empty policy', () => {
    expect(classifyDirectory('src', {})).toBe('UNKNOWN');
  });
});

describe('loadYaml', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'ossa-validator-yaml-'));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns {} for a nonexistent file rather than throwing', () => {
    expect(loadYaml(join(dir, 'does-not-exist.yaml'))).toEqual({});
  });

  it('parses a valid yaml file', () => {
    const p = join(dir, 'valid.yaml');
    writeFileSync(p, 'source:\n  - src\n  - packages\n');
    expect(loadYaml(p)).toEqual({ source: ['src', 'packages'] });
  });

  it('returns {} for a malformed yaml file rather than throwing', () => {
    const p = join(dir, 'broken.yaml');
    writeFileSync(p, ':::not: valid: yaml: [[[');
    expect(loadYaml(p)).toEqual({});
  });
});

describe('getTrackedState', () => {
  let repoDir: string;

  beforeAll(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'ossa-validator-git-'));
    execSync('git init -q', { cwd: repoDir });
    execSync('git config user.email test@example.com', { cwd: repoDir });
    execSync('git config user.name test', { cwd: repoDir });

    mkdirSync(join(repoDir, 'tracked-dir'));
    writeFileSync(join(repoDir, 'tracked-dir', 'file.txt'), 'hello');
    execSync('git add tracked-dir', { cwd: repoDir });
    execSync('git commit -q -m init', { cwd: repoDir });

    mkdirSync(join(repoDir, 'untracked-dir'));
    writeFileSync(join(repoDir, 'untracked-dir', 'file.txt'), 'hello');

    writeFileSync(join(repoDir, '.gitignore'), 'ignored-dir/\n');
    mkdirSync(join(repoDir, 'ignored-dir'));
    writeFileSync(join(repoDir, 'ignored-dir', 'file.txt'), 'hello');
  });

  afterAll(() => {
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('reports TRACKED for a committed directory', () => {
    expect(getTrackedState(repoDir, 'tracked-dir')).toBe('TRACKED');
  });

  it('reports UNTRACKED for a directory never added to git', () => {
    expect(getTrackedState(repoDir, 'untracked-dir')).toBe('UNTRACKED');
  });

  it('reports IGNORED for a directory matched by .gitignore', () => {
    expect(getTrackedState(repoDir, 'ignored-dir')).toBe('IGNORED');
  });
});
