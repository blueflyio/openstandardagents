# Compatibility Policy

ContractPlane compatibility is a release-control decision, not a documentation label.

## Purpose

This policy defines how ContractPlane decides whether a provider set, deployment profile, and contract version can be promoted together.

Compatibility checks must answer these questions:

- are the required providers present and owned
- are the declared versions within an approved compatibility profile
- are mandatory control workflows mapped to trace evidence
- are required policy packs and release gates available
- is the deployment mode allowed for the selected provider set

## Compatibility States

- `compatible`: the provider set, version set, and required workflows satisfy the selected profile and all blocking gates can run.
- `constrained`: the profile can run, but with an explicitly documented limitation, degraded capability, or approval requirement.
- `blocked`: the profile must not be promoted because required providers, versions, or evidence gates are missing or invalid.
- `provisional`: a profile under active build-out that may validate structurally but is not approved for managed production use.

## Enforcement Model

Compatibility is enforced in this order:

1. validate the provider registry structure
2. validate the compatibility matrix structure
3. verify that every required provider is present and owned
4. verify that every required workflow is mapped to accepted trace events
5. verify that required release gates exist and reference valid workflows
6. block promotion when any required dependency or evidence rule is missing

## Version Discipline

- OSSA compatibility is declared by version range, not by vague prose.
- DUADP compatibility is declared by version range, not by assumption.
- Product-layer compatibility must remain separate from open standard versioning.
- Breaking provider changes require approval by the provider's declared approvers.

## Deployment Profiles

The matrix currently models three deployment profiles:

- `cloud-managed-v0.5`
- `sovereign-managed-v0.5`
- `private-self-hosted-v0.5`

Cloud-managed is the active reference profile. Sovereign managed and private self-hosted remain planned until more provider integrations are hardened and evidenced.
