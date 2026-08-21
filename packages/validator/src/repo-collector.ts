import { execSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Collector, EvaluationEvidence } from './types.js';
import { getTrackedState, classifyDirectory, loadPolicies } from './repo-validator-utils.js';

export class RepoCollector implements Collector {
  name = 'ossa-repo-collector';

  collect(target: string, governanceContext: any): EvaluationEvidence[] {
    const evidence: EvaluationEvidence[] = [];
    const { repoPolicy } = governanceContext;

    if (!existsSync(target)) {
      evidence.push({
        id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        rule: 'REPO-000',
        status: 'FAIL',
        confidence: 'DIRECT',
        source: 'filesystem',
        collector: this.name,
        artifact: { path: target },
        observed_at: new Date().toISOString(),
        observed_by: 'ossa',
        raw: { error: 'Path does not exist' },
        normalized: { classification: 'UNKNOWN', exists: false },
        metadata: {}
      });
      return evidence;
    }

    const items = readdirSync(target);
    for (const item of items) {
      // .git is a directory too — always exclude it, not just when it happens to be a file.
      if (item === '.git' || item === '.DS_Store') continue;

      const stat = statSync(join(target, item));
      if (!stat.isDirectory()) continue;

      const classification = classifyDirectory(item, repoPolicy);
      const trackedState = getTrackedState(target, item);

      const raw = { item, classification, trackedState };
      let rule = 'PASS';
      let status: 'PASS' | 'FAIL' = 'PASS';

      if (classification === 'UNKNOWN') {
        rule = 'REPO-001';
        status = 'FAIL';
      } else if (classification === 'RECOVERY' && trackedState === 'TRACKED') {
        rule = 'REPO-003';
        status = 'FAIL';
      } else if (classification === 'GENERATED' && trackedState === 'TRACKED') {
        rule = 'REPO-002';
        status = 'FAIL';
      }

      evidence.push({
        id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        rule: status === 'FAIL' ? rule : 'REPO-COMPLIANT',
        status,
        confidence: 'DIRECT',
        source: 'filesystem',
        collector: this.name,
        artifact: { path: join(target, item) },
        observed_at: new Date().toISOString(),
        observed_by: 'ossa',
        raw,
        normalized: { classification, trackedState, isDirectory: true },
        metadata: {}
      });
    }

    // Check for AGENTS.md
    const agentsDir = join(target, '.agents');
    const hasAgentsDir = existsSync(agentsDir);
    const hasAgentsMd = hasAgentsDir && existsSync(join(agentsDir, 'AGENTS.md'));
    const hasRootAgentsMd = existsSync(join(target, 'AGENTS.md'));

    evidence.push({
      id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      rule: hasAgentsDir ? 'PASS' : 'REPO-004',
      status: hasAgentsDir ? 'PASS' : 'FAIL',
      confidence: 'DIRECT',
      source: 'filesystem',
      collector: this.name,
      artifact: { path: agentsDir },
      observed_at: new Date().toISOString(),
      observed_by: 'ossa',
      raw: { exists: hasAgentsDir },
      normalized: { hasAgentsDir },
      metadata: {}
    });

    if (hasAgentsDir) {
      evidence.push({
        id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        rule: hasAgentsMd ? 'PASS' : 'REPO-005',
        status: hasAgentsMd ? 'PASS' : 'FAIL',
        confidence: 'DIRECT',
        source: 'filesystem',
        collector: this.name,
        artifact: { path: join(agentsDir, 'AGENTS.md') },
        observed_at: new Date().toISOString(),
        observed_by: 'ossa',
        raw: { exists: hasAgentsMd },
        normalized: { hasAgentsMd },
        metadata: {}
      });
    }

    evidence.push({
      id: `EVID-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      rule: hasRootAgentsMd ? 'REPO-006-INFO' : 'REPO-006',
      status: hasRootAgentsMd ? 'PASS' : 'FAIL',
      confidence: 'DIRECT',
      source: 'filesystem',
      collector: this.name,
      artifact: { path: join(target, 'AGENTS.md') },
      observed_at: new Date().toISOString(),
      observed_by: 'ossa',
      raw: { exists: hasRootAgentsMd },
      normalized: { hasRootAgentsMd },
      metadata: {}
    });

    return evidence;
  }
}
