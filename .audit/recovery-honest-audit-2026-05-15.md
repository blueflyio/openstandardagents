# OSSA v0.5.2 recovery — honest audit (2026-05-15)

**Branch:** `recovery/v0.5.2-reconstruction`  
**Auditor:** recovery agent (post-implementation review)  
**Verdict:** Recoverable spec-first core exists; prior recovery overstated “done” while shipping toy examples and leaving ~542 legacy `src/` files in tree.

## What actually works (verified commands)

| Capability | Command | Status |
|------------|---------|--------|
| Schema + extensions load | `pnpm test` (vitest conformance) | PASS (8 tests) |
| Manifest validate (local ajv) | `pnpm build && pnpm run ossa validate <path>` | PASS on `WORKING_DEMOs/agents/agents/@blu/agent.ossa.yaml` after `oidc` enum fix |
| Well-known spec pointer | `pnpm run ossa validate-spec` | PASS |
| OpenAPI lint | `pnpm validate:openapi` (Spectral) | PASS when CLI installed |
| npm surface | `@bluefly/openstandardagents@0.5.2` exports → `spec/v0.5`, `packages/validator` | PASS (exports fixed in recovery) |

## What was theater (fixed in this pass)

| Problem | Why it mattered | Action |
|---------|-----------------|--------|
| Four `examples/*` dirs as “conformance” | Validated dolls, not production manifests | Moved to `quarantine/2026-05-15/examples-archived/`; CI/tests target `WORKING_DEMOs/agents` |
| `src/` still tracked (542 files) | Dual CLI, DI container, old services — contradicts “thin standards repo” | Moved to `quarantine/2026-05-15/src-legacy/` |
| `pnpm exec ossa` hit global mise shim | Local CLI never ran in docs | Use `pnpm run ossa` only |
| A2A `authentication.schemes` missing `oidc` | Real `@blu` manifest failed | Added `oidc` to `spec/v0.5/agent.schema.json` |
| Root `.gitlab-ci.yml` still npm-era | Recovery job file not included; `npm ci` wrong for pnpm | Wire `ossa_validate_recovery` include + pnpm |
| README ~700 lines, v0.4 marketing | Not credible as OSS standards repo | Replaced with spec-first README |

## Still not production-grade (honest backlog)

| Gap | Severity | Notes |
|-----|----------|-------|
| No `pnpm gen` / generated zod + openapi-typescript | Medium | Hand ajv only; plan Commit 7 not done |
| `packages/policy` is HTTP stub only | Low | Correct SoD; needs compliance-engine URL in consumer CI |
| Schema `$id` still says v0.4.7 in places | Low | Cosmetic; pattern allows v0.5.x |
| Full `agents/` tree batch gate | Medium | 316 manifests; many will need schema alignment — gate is sample + optional full batch |
| npm publish not executed | N/A | Operator: `pnpm pack` + registry after MR merge |
| `changesets` / release automation | Low | CHANGELOG trimmed manually |
| Website, plugins, adapters | N/A | Correctly quarantined under `quarantine/2026-05-15/` |

## Repository shape (target vs actual after this pass)

```
spec/v0.5/              # canonical JSON Schema + invocation OpenAPI
.well-known/ossa.json
packages/{schema,validator,discovery,identity,policy,cli}/
tests/conformance/
docs/{spec.md,migration-v0.5.2.md}
.audit/
quarantine/2026-05-15/  # plugins, src-legacy, examples-archived, …
```

No `src/`, no `examples/` at root.

## Consumer contract

- **This repo:** validate manifests, publish schemas, thin CLI.
- **Not this repo:** export, deploy, mesh, wizard HTTP API, marketplace plugins.
- **Must validate:** `WORKING_DEMOs/agents` (and downstream) with `@bluefly/openstandardagents@0.5.2`.

## Sign-off criteria for v0.5.2 GA

1. `pnpm ci:validate` green on GitLab (fail-closed).
2. `pnpm run ossa validate` passes on `agents/@blu/agent.ossa.yaml` (canonical platform agent).
3. Zero tracked files under `src/` or `examples/` at repo root.
4. `grep -r spec/v0.4 package.json` → no export hits.
5. Published tarball contains only `files` whitelist (spec, packages dist, well-known, docs).
