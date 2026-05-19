# Release Promotion Policy

ContractPlane release promotion is evidence-gated.

## Source of Truth

- GitLab is the source of truth for code, change proposals, and review history.
- Oracle is the production authority for Bluefly-operated cloud releases.
- Sovereign managed and private self-hosted deployments must provide an equivalent promotion authority outside this repository.

## Promotion Rules

A release candidate must not be promoted unless all blocking conditions are satisfied:

- the selected compatibility profile validates
- required providers exist and are owned
- required policy packs and release gates are present
- required trace evidence exists for critical workflows
- attestation verification has succeeded
- policy decisions are recorded as traceable evidence

## Required Evidence Domains

Promotion evidence must cover at least these domains:

- contract publish
- compatibility check
- policy decision
- DID resolution
- attestation verification
- release promotion
- trust posture update

## Separation Of Duties

Promotion approval requires separation of duties across:

- authoring
- policy approval
- release approval

The same actor must not implement, approve policy, and approve promotion for the same release.

## Exceptions

Exceptions are allowed only when:

- the exception is documented in GitLab
- the reason is attached to the release evidence chain
- the required approver roles are satisfied
- the exception does not weaken immutable evidence requirements
