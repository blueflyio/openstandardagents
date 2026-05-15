# OSSA v0.5.2 specification

OSSA (Open Standard for Software Agents) is a **spec-first** contract:

**OpenAPI : APIs :: OSSA : Agents**

## Authority

| Artifact | Path |
|----------|------|
| Agent manifest schema | `spec/v0.5/agent.schema.json` |
| Workflow schema | `spec/v0.5/workflow.schema.json` |
| Registry index | `spec/v0.5/registry.schema.json` |
| Policy binding | `spec/v0.5/policy-binding.schema.json` |
| Invocation OpenAPI | `spec/v0.5/invocation.openapi.yaml` |
| Well-known pointer | `.well-known/ossa.json` |

## CLI

```bash
pnpm install
pnpm build
pnpm run ossa validate "${OSSA_AGENTS_ROOT:-../agents}/agents/@blu/agent.ossa.yaml"
# Optional batch (sorted paths, exit 1 if any invalid; --report writes JSON):
# pnpm run ossa validate --glob '**/*.ossa.yaml' --cwd "${OSSA_AGENTS_ROOT:-../agents}" --report /tmp/ossa-validate-report.json
pnpm run ossa validate-spec
pnpm run ossa discover https://openstandardagents.org
```

**Post-recovery roadmap (remaining GA work):** [docs/plans/ossav052_ga_followup.plan.md](plans/ossav052_ga_followup.plan.md)


## Ecosystem (out of repo)

| Consumer | Role |
|----------|------|
| `WORKING_DEMOs/agents` | Manifests must validate with `ossa validate` |
| `compliance-engine` | Policy/OSSA batch validate HTTP API |
| `WORKING_DEMOs/ossa-deploy`, `ossa-studio`, `skills` | npm consumers of `@bluefly/openstandardagents` |

Quarantined runtime code lives under `quarantine/2026-05-15/` with restore metadata in `.audit/quarantine-manifest.json`.
