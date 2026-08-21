import { execSync } from 'node:child_process';
import { type ValidationFinding, type Severity, createFinding } from './repo-validator.js';

export interface GitGovernanceResult {
  findings: ValidationFinding[];
  recoveryRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  decisionRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  protectedBranches: string[];
  localOnlyBranches: number;
  localOnlyCommits: number;
  stashes: number;
  hookFailures: number;
}

// Minimal matching for protected branch rules (e.g., 'release/*')
function matchesProtectedRule(branch: string, rules: string[]): boolean {
  for (const rule of rules) {
    if (rule.endsWith('*')) {
      const prefix = rule.slice(0, -1);
      if (branch.startsWith(prefix)) return true;
    } else if (branch === rule) {
      return true;
    }
  }
  return false;
}

export function evaluateGitGovernance(repoPath: string, gitPolicy: any, governancePolicy: any): GitGovernanceResult {
  const findings: ValidationFinding[] = [];
  let recoveryRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  let decisionRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';

  const protectedBranches: string[] = [];
  let localOnlyBranches = 0;
  let localOnlyCommits = 0;
  let stashes = 0;
  let hookFailures = 0;

  try {
    // 1. Current branch tracked? Detached HEAD?
    const branchOutput = execSync('git rev-parse --abbrev-ref HEAD', { cwd: repoPath, encoding: 'utf-8' }).trim();
    if (branchOutput === 'HEAD') {
      findings.push(createFinding(governancePolicy, 'GIT-001', 'Detached HEAD state detected'));
      recoveryRisk = 'HIGH';
    }

    // 2. Local-only branches
    const allBranches = execSync('git branch --format="%(refname:short) %(upstream:short)"', { cwd: repoPath, encoding: 'utf-8' }).trim().split('\n');
    for (const line of allBranches) {
      if (!line) continue;
      const parts = line.split(' ');
      const branchName = parts[0];
      const upstream = parts[1];
      
      const isProtected = matchesProtectedRule(branchName, gitPolicy.protected_branches || []);
      if (isProtected) {
        protectedBranches.push(branchName);
      }

      if (!upstream) {
        localOnlyBranches++;
        if (gitPolicy.rules?.allow_local_only_branches === false) {
          findings.push(createFinding(governancePolicy, 'GIT-003', `Local-only branch detected: ${branchName}`));
          decisionRisk = decisionRisk === 'LOW' ? 'MEDIUM' : decisionRisk;
        }
      }
    }

    // 3. Ahead/Behind commits
    if (branchOutput !== 'HEAD') {
      try {
        const revCount = execSync(`git rev-list --count HEAD..@{u}`, { cwd: repoPath, encoding: 'utf-8', stdio: 'pipe' }).trim();
        const aheadCount = execSync(`git rev-list --count @{u}..HEAD`, { cwd: repoPath, encoding: 'utf-8', stdio: 'pipe' }).trim();
        localOnlyCommits += parseInt(aheadCount, 10) || 0;
        if (localOnlyCommits > 0) {
          findings.push(createFinding(governancePolicy, 'GIT-002', `${localOnlyCommits} unpushed commits on current branch`));
          recoveryRisk = 'HIGH';
        }
      } catch {
        // No upstream for current branch, already captured in localOnlyBranches
        const localCommitCount = execSync(`git rev-list --count HEAD`, { cwd: repoPath, encoding: 'utf-8', stdio: 'pipe' }).trim();
        localOnlyCommits += parseInt(localCommitCount, 10) || 0;
      }
    }

    // 4. Stashes
    try {
      const stashOutput = execSync('git stash list', { cwd: repoPath, encoding: 'utf-8' }).trim();
      if (stashOutput) {
        stashes = stashOutput.split('\n').length;
        if (gitPolicy.rules?.allow_stashes === false) {
          findings.push(createFinding(governancePolicy, 'GIT-005', `${stashes} stash(es) found. Stashes are fragile and should be converted to commits.`));
          recoveryRisk = recoveryRisk === 'LOW' ? 'MEDIUM' : recoveryRisk;
        }
      }
    } catch {
      // Ignore
    }
  } catch (e) {
    findings.push(createFinding(governancePolicy, 'GIT-000', 'Failed to evaluate Git governance (is this a Git repository?)'));
  }

  return {
    findings,
    recoveryRisk,
    decisionRisk,
    protectedBranches,
    localOnlyBranches,
    localOnlyCommits,
    stashes,
    hookFailures
  };
}
