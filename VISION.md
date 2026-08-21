# OSSA vision (recovery era)

OSSA defines **machine-readable agent contracts**: manifests, JSON Schema, and a minimal invocation OpenAPI surface. It does not run agents.

**Canonical lifecycle in this repository:**

1. Author `agent.ossa.yaml` against `spec/v0.5/`.
2. `pnpm run ossa validate <manifest>` (local schema conformance).
3. Optional: compliance-engine `POST /api/v1/compliance/ossa/validate` for Cedar-backed policy.
4. Publish agent to DUADP; execute in consumer runtimes (`agent-buildkit`, K8s, Drupal, IDE adapters).

Export, deploy, mesh, and wizard HTTP APIs live in **consumer repositories** (`ossa-deploy`, `platform-agents`, `agent-buildkit`), not here.

**Honest recovery status:** see [`.audit/recovery-honest-audit-2026-05-15.md`](.audit/recovery-honest-audit-2026-05-15.md).

**Primary consumer for conformance:** [`WORKING_DEMOs/agents`](https://gitlab.com/blueflyio/agents) — platform agent manifests must validate with this package.
