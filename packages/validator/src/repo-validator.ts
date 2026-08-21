import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPolicies } from './repo-validator-utils.js';
import { RepoCollector } from './repo-collector.js';
import { GitCollector } from './git-collector.js';
import { InMemoryEvidenceLedger } from './evidence-ledger.js';
import type { EvaluationEvidence } from './types.js';

export type DirectoryClass = 'SOURCE' | 'CONTRACT' | 'GENERATED' | 'RUNTIME' | 'RECOVERY' | 'UNKNOWN';
export type Severity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL' | 'FATAL';

export interface DirectoryInventory {
  name: string;
  classification: DirectoryClass;
  trackedState: 'TRACKED' | 'UNTRACKED' | 'IGNORED';
  isDir: boolean;
}

export interface ValidationFinding {
  rule: string;
  category: 'REPO' | 'EVID' | 'GOV' | 'IMPL' | 'GIT';
  name: string;
  severity: Severity;
  message: string;
  directory?: string;
  repairable: boolean;
  requiresOwnerReview: boolean;
}

export interface RepoEvaluationMetadata {
  validatorVersion: string;
  policyIdentity: string;
  rulesetHash: string;
}

export interface RepoValidationResult {
  metadata: RepoEvaluationMetadata;
  inventory: DirectoryInventory[];
  findings: ValidationFinding[];
  recommendedAction: string;
  gitState?: any;
  ledger?: any;
}

export interface RepoAuditResult {
  repositoryScore: number;
  contractComplianceScore: number;
  slopRiskScore: number;
  mutationRiskScore: number;
  receiptCoverage: number;
  openQuestions: number;
}

function getEngineVersion(): string {
  try {
    let dir = dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 8; i++) {
      if (existsSync(join(dir, 'package.json'))) {
        const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        if (pkg.name === '@bluefly/ossa-validator') {
          return `ossa ${pkg.version || 'unknown'}`;
        }
      }
      dir = join(dir, '..');
    }
    return 'ossa unknown';
  } catch {
    return 'ossa unknown';
  }
}

export function createFinding(governancePolicy: any, ruleId: string, message: string, directory?: string): ValidationFinding {
  const violation = governancePolicy?.violations?.[ruleId];
  if (violation) {
    const category = ruleId.split('-')[0] as 'REPO' | 'EVID' | 'GOV' | 'IMPL' | 'GIT';
    return {
      rule: ruleId,
      category,
      name: violation.name,
      severity: violation.severity as Severity,
      message,
      directory,
      repairable: violation.repairable || false,
      requiresOwnerReview: violation.requires_owner_review || false
    };
  }
  const category = ruleId.split('-')[0] as 'REPO' | 'EVID' | 'GOV' | 'IMPL' | 'GIT';
  return {
    rule: ruleId,
    category,
    name: 'UNKNOWN_VIOLATION',
    severity: 'WARNING',
    message,
    directory,
    repairable: false,
    requiresOwnerReview: true
  };
}

export function validateRepo(repoPath: string): RepoValidationResult {
  const { repoPolicy, gitPolicy, receiptsPolicy, governancePolicy, rulesetHash } = loadPolicies(repoPath);
  
  // 1. Collect Evidence (Observation Phase)
  const ledger = new InMemoryEvidenceLedger(repoPath);
  
  const repoCollector = new RepoCollector();
  const repoEvidence = repoCollector.collect(repoPath, { repoPolicy });
  ledger.append(repoEvidence);

  const gitCollector = new GitCollector();
  const gitEvidence = gitCollector.collect(repoPath, { gitPolicy });
  ledger.append(gitEvidence);

  const snapshot = ledger.snapshot();

  // 2. Evaluate Evidence against Governance Policy (Decision Phase)
  const findings: ValidationFinding[] = [];
  const inventory: DirectoryInventory[] = [];
  
  // Repo findings
  for (const evid of snapshot.evidence.filter(e => e.collector === 'ossa-repo-collector')) {
    if (evid.rule === 'REPO-000') {
      findings.push(createFinding(governancePolicy, 'REPO-000', `Repository path does not exist: ${repoPath}`));
      continue;
    }

    if (evid.raw && evid.raw.item) {
      inventory.push({
        name: evid.raw.item,
        classification: evid.raw.classification as DirectoryClass,
        trackedState: evid.raw.trackedState as 'TRACKED' | 'UNTRACKED' | 'IGNORED',
        isDir: true
      });

      if (evid.status === 'FAIL') {
        let msg = '';
        if (evid.rule === 'REPO-001') msg = 'Unknown directory detected';
        if (evid.rule === 'REPO-002') msg = 'Generated artifact directory is committed to version control';
        if (evid.rule === 'REPO-003') msg = 'Recovery directory is committed to version control';
        findings.push(createFinding(governancePolicy, evid.rule, msg, evid.raw.item));
      }
    } else {
      // Agents.md findings
      if (evid.status === 'FAIL') {
        let msg = '';
        if (evid.rule === 'REPO-004') msg = 'Missing .agents/ directory';
        if (evid.rule === 'REPO-005') msg = 'Missing .agents/AGENTS.md';
        if (evid.rule === 'REPO-006') msg = 'Missing root AGENTS.md shim';
        findings.push(createFinding(governancePolicy, evid.rule, msg));
      } else if (evid.rule === 'REPO-006-INFO') {
        const finding = createFinding(governancePolicy, 'REPO-006', `Root AGENTS.md exists (Shim validation pending)`);
        finding.severity = 'INFO';
        findings.push(finding);
      }
    }
  }

  // Git findings
  let recoveryRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  let decisionRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  const protectedBranches: string[] = [];
  let localOnlyBranches = 0;
  let localOnlyCommits = 0;
  let stashes = 0;
  let hookFailures = 0;

  for (const evid of snapshot.evidence.filter(e => e.collector === 'ossa-git-collector')) {
    if (evid.rule === 'GIT-000') {
      findings.push(createFinding(governancePolicy, 'GIT-000', 'Failed to evaluate Git governance (is this a Git repository?)'));
    }
    if (evid.rule === 'GIT-001') {
      findings.push(createFinding(governancePolicy, 'GIT-001', 'Detached HEAD state detected'));
      recoveryRisk = 'HIGH';
    }
    if (evid.normalized?.isLocalOnly) {
      localOnlyBranches++;
      if (evid.status === 'FAIL') {
        findings.push(createFinding(governancePolicy, 'GIT-003', `Local-only branch detected: ${evid.normalized.branchName}`));
        decisionRisk = decisionRisk === 'LOW' ? 'MEDIUM' : decisionRisk;
      }
    }
    if (evid.normalized?.isProtected) {
      protectedBranches.push(evid.normalized.branchName);
    }
    if (evid.rule === 'GIT-002') {
      localOnlyCommits += evid.normalized.localOnlyCommits;
      findings.push(createFinding(governancePolicy, 'GIT-002', `${evid.normalized.localOnlyCommits} unpushed commits on current branch`));
      recoveryRisk = 'HIGH';
    }
    if (evid.rule === 'GIT-005') {
      stashes = evid.normalized.stashes;
      findings.push(createFinding(governancePolicy, 'GIT-005', `${stashes} stash(es) found. Stashes are fragile and should be converted to commits.`));
      recoveryRisk = recoveryRisk === 'LOW' ? 'MEDIUM' : recoveryRisk;
    }
  }

  const gitState = {
    findings: findings.filter(f => f.category === 'GIT'),
    recoveryRisk,
    decisionRisk,
    protectedBranches,
    localOnlyBranches,
    localOnlyCommits,
    stashes,
    hookFailures
  };

  inventory.sort((a, b) => a.name.localeCompare(b.name));
  findings.sort((a, b) => {
    if (a.rule !== b.rule) return a.rule.localeCompare(b.rule);
    return (a.directory || '').localeCompare(b.directory || '');
  });

  return {
    metadata: {
      validatorVersion: getEngineVersion(),
      policyIdentity: 'repository-contract-2026-07',
      rulesetHash
    },
    inventory,
    findings,
    gitState,
    ledger: snapshot,
    recommendedAction: 'Review WARNINGS, ERRORS, and CRITICAL findings. Use manual archiving for RECOVERY data.'
  };
}

export function auditRepo(repoPath: string): RepoAuditResult {
  const val = validateRepo(repoPath);
  
  let score = 100;
  let compliance = 100;
  let slopRisk = 0;
  let mutationRisk = 0;

  val.findings.forEach(f => {
    if (f.severity === 'FATAL') { score -= 50; compliance -= 50; }
    if (f.severity === 'CRITICAL') { score -= 30; compliance -= 30; mutationRisk += 50; }
    if (f.severity === 'ERROR') { score -= 20; compliance -= 20; mutationRisk += 25; }
    if (f.severity === 'WARNING') { score -= 5; slopRisk += 10; }
  });

  const receiptsDir = join(repoPath, '.agents', 'RECEIPTS');
  let receiptCoverage = 0;
  if (existsSync(receiptsDir)) {
    const receipts = readdirSync(receiptsDir);
    receiptCoverage = Math.min(100, receipts.length * 20);
  }

  return {
    repositoryScore: Math.max(0, score),
    contractComplianceScore: Math.max(0, compliance),
    slopRiskScore: Math.min(100, slopRisk),
    mutationRiskScore: Math.min(100, mutationRisk),
    receiptCoverage,
    openQuestions: 0
  };
}

