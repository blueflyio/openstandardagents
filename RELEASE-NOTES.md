# Release notes — v0.5.2

## Summary

Recovery release: **spec-first** OSSA standards repository. Runtime frameworks, export adapters, and marketplace plugins moved to `quarantine/2026-05-15/`.

## Added

- `spec/v0.5/workflow.schema.json`, `registry.schema.json`, `policy-binding.schema.json`
- `spec/v0.5/invocation.openapi.yaml` (normative HTTP contract)
- `.well-known/ossa.json`
- pnpm workspace packages: validator, discovery, identity, policy, cli
- vitest conformance suite under `tests/conformance/`

## Removed (quarantined, not deleted)

- Multi-target export adapters, mesh/deploy, 64 `src/services/*` modules, `plugins/`, legacy spec trees.

## npm

Package name unchanged: `@bluefly/openstandardagents@0.5.2`.
