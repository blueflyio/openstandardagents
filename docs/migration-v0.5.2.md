# Migration to OSSA v0.5.2

## Breaking changes

- **Removed from npm surface:** `./mesh`, `./kagent`, `./generation`, wizard/export/deploy CLI commands.
- **Schema exports:** `./schema` now points to `spec/v0.5/agent.schema.json` (was `spec/v0.4`).
- **Quarantined paths:** See `.audit/quarantine-manifest.json` — `plugins/`, `src/adapters/`, `src/services/`, bulk `examples/`, legacy `spec/v0.4|v1|schema|uadp`, duplicate `openapi/`.

## Upgrade steps

1. Pin `@bluefly/openstandardagents@0.5.2`.
2. Replace `ossa export` / deploy adapters with platform tooling (`ossa-deploy`, `agent-buildkit`, kagent in consumer repos).
3. Run `ossa validate` on manifests; use compliance-engine for Cedar-backed policy checks.
4. Update CI to `pnpm ci:validate` (schema, OpenAPI, conformance examples).

## v0.6 deferred

Publishing `@ossa/schema`, `@ossa/validator`, etc. as separate npm packages.
