# Original vision evidence (forensics only)

Generated: 2026-05-15
Branch: `recovery/v0.5.2-reconstruction`
Purpose: Anchor recovery to published intent before quarantine/refactor. Not a new product spec.

## README.md (current published narrative)

Source: `README.md` (lines 1–12, 19–66, 78+)

- Mission framing: "OSSA is the protocol layer" for AI-era context infrastructure; "infrastructure bridge between agent protocols and deployment platforms."
- Core claim: "Provides a YAML manifest format (like OpenAPI for REST APIs) and exports it to Docker, Kubernetes, LangChain, CrewAI, Claude Skills, and other platforms. One manifest, multiple deployment targets."
- Layer model: Identity (OSSA) → Discovery (DUADP) → Execution (your runtime).
- v0.5.1 section documents Memory Hierarchy, Execution Economics, StateMesh, Agent Builder API, skills CLI — indicating repo scope expanded beyond "manifest + validate" into runtime/economics features.

**Recovery tension:** README still emphasizes multi-target export and platform bridge. Target end state for v0.5.2 recovery is **spec-first standards** (OpenAPI : APIs :: OSSA : Agents) with adapters and runtimes **outside** this repo.

## VISION.md (repository vision doc)

Source: `VISION.md` (lines 1–15, 17–31, 33–59)

- States `openstandardagents` is the "portable agent manifest contract" with CLI + SDK for validate + **export to many deployment targets**.
- Canonical lifecycle quoted: `ossa init` → `ossa validate` → `ossa export --platform <target>` (Docker, K8s, Kagent, Drupal, GitLab CI, Cursor, MCP).
- Ecosystem table: DUADP discovery, compliance-engine/Cedar governance, CoPaw execution, ContextControl memory — **this repo owns contract + validation + multi-target export**.
- "Where custom code should shrink" already lists ajv, DID libs, JOSE, MCP SDK — aligns with recovery OSS-first direction.
- "Current gap" notes P4 priority and skills packaging CI — operational, not structural.

**Recovery alignment:** VISION.md "contract not marketplace/executor/discovery/memory" matches quarantine plan; **multi-target export in-repo** is what recovery will narrow (adapters quarantined; export targets become consumer repos).

## CHANGELOG.md (release history)

Source: `CHANGELOG.md` — sections `[0.5.1]`, `[0.5.0]`

### v0.5.1 (2026-03-21)

- Added `spec/v0.5/memory-hierarchy.yaml`, execution economics schemas, StateMesh, Agent Builder API, cognition extensions, skills CLI (6 commands), registry OpenAPI bump.
- Changed: MCP DI wiring, open-source publication cleanup.
- Fixed: test runner alignment, schema version unions, registry versions.

### v0.5.0 (2026-03-08)

- Added AgentScope integration, `spec/v0.5/` directory with identity/security/protocol schemas.
- Changed: default schema export to `spec/v0.5/agent.schema.json`.

**Forensic note:** Changelog documents growth of **runtime-adjacent** features in the same repo as the spec — supports slop-report QUARANTINE classifications.

## Tag evidence (local)

```
v0.5.0
v0.5.1
```

`.version.json` at recovery branch checkout:

- `current`: `0.5.0`
- `spec_path`: `spec/v0.5`
- `spec_version`: `0.5.0`

**Drift:** `package.json` exports still reference `spec/v0.4` paths (see `.audit/slop-report.json`).

## Recovery target (from operator plan, not replacing vision docs yet)

1. Single authority: `spec/v0.5` (+ `invocation.openapi.yaml`, workflow schema, registry/policy-binding).
2. Thin npm packages: schema, validator, discovery, identity, policy (HTTP to compliance-engine), cli.
3. No mesh/deploy/vendor adapters/MCP server/runtime bulk in core repo.
4. Ecosystem validation: `WORKING_DEMOs/agents` manifests via conformance tests; Cedar/compliance via CaaS API.

Next doc rewrite commits: `README.md`, `VISION.md`, `CLAUDE.md` after spec authority and quarantine land.
