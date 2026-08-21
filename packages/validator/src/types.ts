export interface EvaluationEvidence {
  id: string; // Unique identifier for this evidence
  rule: string; // e.g. REPO-001
  status: 'FAIL' | 'PASS' | 'UNKNOWN';
  confidence: 'DIRECT' | 'INFERRED' | 'DECLARED' | 'CLAIMED';
  source: string; // e.g., 'git', 'filesystem'
  collector: string; // e.g., 'ossa-repo-collector'
  artifact: {
    path?: string;
  };
  observed_at: string; // ISO timestamp
  observed_by: string; // Agent / User context
  raw: any; // The raw observation
  normalized: any;
  metadata: Record<string, any>;
}

export interface EvidenceLedger {
  id: string;
  target: string;
  evaluation_time: string;
  evidence: EvaluationEvidence[];
  summary: any;
}

export interface Collector {
  name: string;
  collect(target: string, governanceContext: any): Promise<EvaluationEvidence[]> | EvaluationEvidence[];
}
