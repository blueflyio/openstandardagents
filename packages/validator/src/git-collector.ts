import { execSync } from 'node:child_process';
import type { Collector, EvaluationEvidence } from './types.js';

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

export class GitCollector implements Collector {
  name = 'ossa-git-collector';

  collect(target: string, governanceContext: any): EvaluationEvidence[] {
    const evidence: EvaluationEvidence[] = [];
    const { gitPolicy } = governanceContext;

    try {
      // 1. Current branch tracked? Detached HEAD?
      const branchOutput = execSync('git rev-parse --abbrev-ref HEAD', { cwd: target, encoding: 'utf-8' }).trim();
      const isDetached = branchOutput === 'HEAD';
      
      evidence.push({
        id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        rule: isDetached ? 'GIT-001' : 'PASS',
        status: isDetached ? 'FAIL' : 'PASS',
        confidence: 'DIRECT',
        source: 'git',
        collector: this.name,
        artifact: { path: target },
        observed_at: new Date().toISOString(),
        observed_by: 'ossa',
        raw: { branchOutput },
        normalized: { isDetached, currentBranch: branchOutput },
        metadata: {}
      });

      // 2. Local-only branches
      const allBranches = execSync('git branch --format="%(refname:short) %(upstream:short)"', { cwd: target, encoding: 'utf-8' }).trim().split('\n');
      for (const line of allBranches) {
        if (!line) continue;
        const parts = line.split(' ');
        const branchName = parts[0];
        const upstream = parts[1];
        
        const isProtected = matchesProtectedRule(branchName, gitPolicy?.protected_branches || []);
        const isLocalOnly = !upstream;

        evidence.push({
          id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          rule: isLocalOnly && gitPolicy?.rules?.allow_local_only_branches === false ? 'GIT-003' : 'PASS',
          status: isLocalOnly && gitPolicy?.rules?.allow_local_only_branches === false ? 'FAIL' : 'PASS',
          confidence: 'DIRECT',
          source: 'git',
          collector: this.name,
          artifact: { path: target },
          observed_at: new Date().toISOString(),
          observed_by: 'ossa',
          raw: { branchName, upstream, isProtected },
          normalized: { branchName, isLocalOnly, isProtected },
          metadata: {}
        });
      }

      // 3. Ahead/Behind commits
      let localOnlyCommits = 0;
      if (!isDetached) {
        try {
          const aheadCount = execSync(`git rev-list --count @{u}..HEAD`, { cwd: target, encoding: 'utf-8', stdio: 'pipe' }).trim();
          localOnlyCommits = parseInt(aheadCount, 10) || 0;
        } catch {
          // No upstream for current branch
          const localCommitCount = execSync(`git rev-list --count HEAD`, { cwd: target, encoding: 'utf-8', stdio: 'pipe' }).trim();
          localOnlyCommits = parseInt(localCommitCount, 10) || 0;
        }

        evidence.push({
          id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          rule: localOnlyCommits > 0 ? 'GIT-002' : 'PASS',
          status: localOnlyCommits > 0 ? 'FAIL' : 'PASS',
          confidence: 'DIRECT',
          source: 'git',
          collector: this.name,
          artifact: { path: target },
          observed_at: new Date().toISOString(),
          observed_by: 'ossa',
          raw: { localOnlyCommits },
          normalized: { localOnlyCommits, hasUnpushedCommits: localOnlyCommits > 0 },
          metadata: {}
        });
      }

      // 4. Stashes
      try {
        const stashOutput = execSync('git stash list', { cwd: target, encoding: 'utf-8' }).trim();
        const stashes = stashOutput ? stashOutput.split('\n').length : 0;
        
        evidence.push({
          id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          rule: stashes > 0 && gitPolicy?.rules?.allow_stashes === false ? 'GIT-005' : 'PASS',
          status: stashes > 0 && gitPolicy?.rules?.allow_stashes === false ? 'FAIL' : 'PASS',
          confidence: 'DIRECT',
          source: 'git',
          collector: this.name,
          artifact: { path: target },
          observed_at: new Date().toISOString(),
          observed_by: 'ossa',
          raw: { stashOutput },
          normalized: { stashes, hasStashes: stashes > 0 },
          metadata: {}
        });
      } catch {
        // Ignore
      }

    } catch (e) {
      evidence.push({
        id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        rule: 'GIT-000',
        status: 'FAIL',
        confidence: 'DIRECT',
        source: 'git',
        collector: this.name,
        artifact: { path: target },
        observed_at: new Date().toISOString(),
        observed_by: 'ossa',
        raw: { error: 'Failed to execute git commands' },
        normalized: { isGitRepo: false },
        metadata: {}
      });
    }

    return evidence;
  }
}
