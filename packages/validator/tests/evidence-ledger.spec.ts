import { describe, it, expect } from 'vitest';
import { InMemoryEvidenceLedger } from '../src/evidence-ledger.js';
import type { EvaluationEvidence } from '../src/types.js';

function makeEvidence(overrides: Partial<EvaluationEvidence> = {}): EvaluationEvidence {
  return {
    id: 'EVID-1',
    rule: 'REPO-001',
    status: 'PASS',
    confidence: 'DIRECT',
    source: 'filesystem',
    collector: 'test',
    artifact: { path: '/tmp/x' },
    observed_at: new Date().toISOString(),
    observed_by: 'test',
    raw: {},
    normalized: {},
    metadata: {},
    ...overrides,
  };
}

describe('InMemoryEvidenceLedger', () => {
  it('assigns an id, target, and evaluation_time on construction', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    expect(ledger.id).toMatch(/^LEDGER-\d+$/);
    expect(ledger.target).toBe('/repo');
    expect(() => new Date(ledger.evaluation_time).toISOString()).not.toThrow();
    expect(ledger.evidence).toEqual([]);
  });

  it('append() adds a single evidence entry', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append(makeEvidence({ id: 'EVID-A' }));
    expect(ledger.evidence).toHaveLength(1);
    expect(ledger.evidence[0].id).toBe('EVID-A');
  });

  it('append() flattens an array of evidence entries', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append([makeEvidence({ id: 'EVID-A' }), makeEvidence({ id: 'EVID-B' })]);
    expect(ledger.evidence).toHaveLength(2);
    expect(ledger.evidence.map(e => e.id)).toEqual(['EVID-A', 'EVID-B']);
  });

  it('append() is additive across multiple calls', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append(makeEvidence({ id: 'EVID-A' }));
    ledger.append([makeEvidence({ id: 'EVID-B' }), makeEvidence({ id: 'EVID-C' })]);
    expect(ledger.evidence.map(e => e.id)).toEqual(['EVID-A', 'EVID-B', 'EVID-C']);
  });

  it('snapshot() returns a frozen ledger object', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append(makeEvidence());
    const snap = ledger.snapshot();
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.evidence[0])).toBe(true);
    expect(Object.isFrozen(snap.summary)).toBe(true);
  });

  it('snapshot() does not let later ledger mutation affect a prior snapshot (evidence is immutable-by-append)', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append(makeEvidence({ id: 'EVID-A' }));
    const snap = ledger.snapshot();
    ledger.append(makeEvidence({ id: 'EVID-B' }));
    expect(snap.evidence).toHaveLength(1);
    expect(ledger.evidence).toHaveLength(2);
  });

  it('snapshot() mutation attempts on the returned object are no-ops or throw, not silently accepted', () => {
    const ledger = new InMemoryEvidenceLedger('/repo');
    ledger.append(makeEvidence({ id: 'EVID-A' }));
    const snap = ledger.snapshot();
    expect(() => {
      'use strict';
      (snap as any).target = 'mutated';
    }).toThrow();
    expect(snap.target).toBe('/repo');
  });
});
