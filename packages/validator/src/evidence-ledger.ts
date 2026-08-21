import type { EvaluationEvidence, EvidenceLedger } from './types.js';

export class InMemoryEvidenceLedger implements EvidenceLedger {
  id: string;
  target: string;
  evaluation_time: string;
  evidence: EvaluationEvidence[] = [];
  summary: any = {};

  constructor(target: string) {
    this.id = `LEDGER-${Date.now()}`;
    this.target = target;
    this.evaluation_time = new Date().toISOString();
  }

  // Evidence is immutable; we only append to the ledger
  append(evidence: EvaluationEvidence | EvaluationEvidence[]) {
    if (Array.isArray(evidence)) {
      this.evidence.push(...evidence);
    } else {
      this.evidence.push(evidence);
    }
  }

  // Creates an immutable snapshot of the ledger
  snapshot(): EvidenceLedger {
    return Object.freeze({
      id: this.id,
      target: this.target,
      evaluation_time: this.evaluation_time,
      evidence: [...this.evidence].map(e => Object.freeze({...e})),
      summary: Object.freeze({...this.summary})
    });
  }
}
