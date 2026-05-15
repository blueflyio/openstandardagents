# Vision — openstandardagents (OSSA)

## Purpose

`openstandardagents` is the **Open Standard for Secure Agents (OSSA)** — the portable agent manifest contract. It defines what an "agent" is in machine-readable form (identity, capabilities, governance, skills references), and ships the CLI + SDK (`@bluefly/openstandardagents` on npm) that validates manifests, exports them to many deployment targets, and integrates into Drupal, Cursor, Claude Code, GitLab CI, MCP, and beyond.

OSSA is the **contract artifact** at the heart of the agent platform. DUADP discovers OSSA manifests; ContractPlane gates them; CoPaw executes against them; ContextControl.ai stores their memory.

## End State

- Manifest-first authoring: an agent is its OSSA manifest. Code, prompts, tools, governance — all referenced from one schema-validated source.
- `ossa validate <manifest>` → `ossa validate-spec` → `ossa discover` / `ossa resolve-did` is the canonical lifecycle **in this repo**. Multi-target export lives in ecosystem consumers (`ossa-deploy`, `platform-agents`, `agent-buildkit`).
- Every agent has a **GAID** (Global Agent ID), DID-based identity, and trust-tier metadata. Provenance signatures attach to manifests.
- MCP tools (`ossa_validate`, `ossa_publish`, `ossa_list`) make the SDK available to IDEs and assistants without hand-rolling HTTP.
- Skills pipeline: skills are packaged into `.skill` artifacts via the SDK, distributed across all consumer marketplaces (Cursor, Claude Code, Skills API, `marketplace.blueflyagents.com`).

## Ecosystem Role

| Layer | Component | Relationship |
|---|---|---|
| Manifest contract / spec | **THIS** | owns |
| Validation + multi-target export | **THIS** | owns (CLI + SDK) |
| Authored manifests (Bluefly's) | `platform-agents` | consumer |
| Discovery | `duadp` | downstream — discovers what OSSA validated |
| Governance | `compliance-engine` / Cedar policies | downstream — gates what OSSA defined |
| Execution | CoPaw (`api.copaw.us`) | downstream — runs against OSSA manifests |
| Memory | `ContextControl.ai` / kb_cache | downstream — stores OSSA agent runs |
| Drupal import | `ai_agents_ossa` module + Drush | downstream — imports OSSA manifests |
| K8s runtime | `kagent.dev` Agent CRD | downstream — `ossa export --platform kagent` produces these |

This is **the contract**. Every other layer reads from OSSA-validated manifests.

## Current Gap

- Release publishing cadence: per Bluefly portfolio model, OSSA is **P4** in operational priorities (after execution + ContextControl + ContractPlane + Dragonfly). Publishing the next stable release matters but is not the most urgent monetization lever today.
- Skills packaging: source in `worktrees/ai-marketplace/skills/`, builds via `npm run package:skills` — needs CI consistency across all consumer pipelines.
- `VISION.md` was generic template until this revision.

## Where Custom Code Should Shrink

- Validation → JSON Schema + ajv. Do not write a hand-rolled validator.
- Identity (GAID/DID) → existing DID resolver libraries; standard `did:web` patterns.
- Signing → existing JOSE / detached-JWS libraries.
- Export targets → adapter pattern; each target is a thin transformer, not a fork of the target's own tooling.
- MCP integration → `@modelcontextprotocol/sdk`; do not write a custom MCP framework.

## OSS / Platform Replacements

- DID resolution → `@digitalcredentials/did-resolver` or equivalent.
- Manifest schema → JSON Schema (already adopted).
- Multi-target export → small adapter modules per target; no monolithic exporter.
- Provenance signatures → JOSE/COSE upstream; no homegrown crypto.

## Monetization / Maintenance Fit

- **Monetization (foundational):** OSSA is the contract layer. Every agent published creates a discoverable, governable, executable, monetizable artifact.
- **Open-source posture:** Like DUADP, OSSA succeeds when external orgs adopt it. The cleaner this stays — manifest contract + CLI + SDK, no Bluefly internals — the more durable Bluefly's seat at the standard table.
- **Maintenance:** Validation + export logic concentrates here; consumers stay thin. A schema change cascades via released SDK versions.
- **Scope:** Stays the contract. Resists becoming a marketplace (`agentic-marketplace`), an executor (CoPaw), a discovery plane (DUADP), or a memory store (ContextControl).

## Excellence Criteria

- A new contributor authors `agent.ossa.yaml`, runs `ossa validate`, gets schema feedback. Then `ossa export --platform kagent` produces a working `kagent.dev/v1alpha2` Agent CRD ready for `kubectl apply`.
- Every release publishes simultaneously to npm, PyPI, and any other declared registries; no manual version drift.
- CLI smoke tests + schema conformance tests in CI; release blocked if any export adapter fails.
- No Bluefly-specific branding or hardcoded URLs in `sdk/`, `cli/`, `spec/`, or schemas. Bluefly-specific manifests live in `platform-agents`.
- Skills `.skill` artifacts usable across Cursor, Claude Code, Skills API, marketplace — single build, no per-consumer rebuilds.
