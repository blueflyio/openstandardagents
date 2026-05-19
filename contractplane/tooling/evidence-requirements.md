# Evidence Requirements

Trace-first evidence is core ContractPlane infrastructure.

## Evidence Principles

- evidence is append-only
- evidence is linked by trace, span, and causation identifiers
- evidence references the contract or release subject it applies to
- evidence must be attributable to a provider and workflow
- evidence must be durable enough for audit and promotion review
- evidence should support provenance and signing material when available

## Critical Workflows

These workflows require trace evidence:

- contract publish
- compatibility check
- policy decision
- DID resolution
- attestation verify
- registration accept or reject
- release promotion
- trust posture update

## Minimum Envelope Requirements

Every evidence event must include:

- event type
- emitted timestamp
- provider identifier
- workflow identifier
- contract subject identifier
- trace context
- immutable payload hash or equivalent content identity

## Promotion Expectations

A release gate should be able to answer these questions deterministically:

- which contract was promoted
- which compatibility profile was checked
- which policy engine decided
- which provider emitted the evidence
- which trust and attestation checks succeeded
- which authority approved promotion

## Storage and Transport

This repository does not prescribe a single storage backend. It does prescribe a stable envelope so evidence can be transported across cloud, sovereign managed, and private deployments without semantic drift.
