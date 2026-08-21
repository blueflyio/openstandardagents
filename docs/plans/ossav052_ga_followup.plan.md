---
name: OSSA v0.5.2 GA Follow-up (post-recovery hardening)
overview: |
  Close the gap between "recovery landed in git" and a defensible OSS release: npm publish verification, CI that matches pnpm-only reality, codegen pipeline (deferred from v0.5.2 recovery), optional batch validation over agentictools/agents manifests, Spectral-clean invocation OpenAPI, and consumer-repo CI pinning. Ground truth for what is incomplete lives in [.audit/recovery-honest-audit-2026-05-15.md](../../.audit/recovery-honest-audit-2026-05-15.md).

  Parent execution contract remains ossav052 recovery ([BluTown bus mirror](../../../../BluTown/bus/ledgers/plans/drupal-delivery/ossa_v0.5.2_recovery_4efdb834.plan.md)). This plan extends it; does not supersede ecosystem SoD boundaries.
todos:
  - id: publish-npm-ga
    content: |
      Run pnpm pack, publint, dry-run npm publish; confirm files[] whitelist excludes quarantine/. Verify consumer import path `@bluefly/openstandardagents` resolves to validator bundle. Publish 0.5.2 (or patch) once MR merged to release line.
    status: pending

  - id: gitlab-pipeline-consolidate
    content: |
      Root .gitlab-ci.yml still declares npm-era cache and npm ci in .base-runner; recovery uses pnpm via .gitlab/ci/validation-jobs.yml include. Decide one default pipeline story: either migrate primary jobs to corepack+pnpm+frozen-lockfile everywhere, or document that only ossa_validate_recovery is authoritative until a second MR trims legacy stages. No allow_failure on conformance paths.
    status: pending

  - id: invocation-openapi-clean
    content: |
      Eliminate Spectral warnings on spec/v0.5/invocation.openapi.yaml (info-contact, operation-description, operation-tags). Maintain zero errors gate; tighten ruleset once warnings cleared.
    status: pending

  - id: codegen-gen-zod-openapi-ts
    content: |
      Wire pnpm gen from spec/v0.5/*.schema.json → packages/validator/generated (or documented path) via json-schema-to-zod; openapi-typescript from invocation.openapi.yaml. CI gate: gen then git diff --exit-code on tracked generated output (revival of cancelled recovery todo generated-contracts).
    status: pending

  - id: compliance-openapi-pin
    content: |
      Add spec/reference/compliance-engine.openapi.yaml (pinned copy from compliance-engine repo at known tag) plus minimal contract test OR MSW-equivalent fetch mock for POST /api/v1/compliance/ossa/validate. Expand packages/policy from stub to typed client when generated.
    status: pending

  - id: batch-validate-cli
    content: |
      Extend packages/cli with ossa validate --batch/--glob REPORT.json (deterministic ordering, nonzero exit when any manifest invalid). Use in agents-repo CI optionally after single canonical path passes.
    status: pending

  - id: schema-metadata-id
    content: |
      Optionally align agent.schema.json $id title/description to v0.5 numbering without breaking existing $refs to historical URIs consumed by tooling. Requires compatibility matrix in MIGRATION.md before change.
    status: pending

  - id: cross-repo-agents-ci
    content: |
      In WORKING_DEMOs/agents (agentictools/agents), pin @bluefly/openstandardagents version and invoke pnpm run ossa validate (or npm exec after install from registry) on agents/@blu and optionally batch on **/*.ossa.yaml behind a phased rollout.
    status: pending

isProject: false
---

# OSSA v0.5.2 GA follow-up — execution contract

**Agent role:** Release engineer / maintainer executing this extension plan. Produce commits and measurable gates; minimize narrative.

**Per-phase output (required):** JSON only with keys:

`phase`, `actions_taken`, `files_changed`, `blocked`, `tests`, `verification`, `next_commit`

## Prerequisites (frozen truth)

| Source | Purpose |
|--------|---------|
| [`.audit/recovery-honest-audit-2026-05-15.md`](../../.audit/recovery-honest-audit-2026-05-15.md) | What shipped vs what did not |
| [`docs/spec.md`](../spec.md) | Canonical operator doc |
| [`MIGRATION.md`](../../MIGRATION.md) | Breaking changes vs pre-quarantine |

**SoD unchanged:** OSSA does not Cedar-evaluate locally; consumers use compliance-engine. OSSA does not host adapters/export runtime (quarantine).

## Locked decisions

| Decision | Choice |
|----------|--------|
| npm package name | `@bluefly/openstandardagents` (no `@ossa/*` until v0.6) |
| Git default branch flow | MR to `release/v0.5.x` then promotion per GitLab policy; no force-push |
| Conformance oracle | Canonical path `agents/@blu/agent.ossa.yaml` in agentictools/agents checkout |
| CLI invocation from repo root | Prefer `pnpm run ossa`; document global shim hazard |

---

## Phase 1 — Publication readiness

**Commit target:** `release: tarball and publint evidence`

Actions:

1. `pnpm pack`, inspect tarball file list matches `package.json` `files`.
2. Add `publint` script if absent; fix reported issues until clean.
3. Document operator publish steps in [`RELEASE-NOTES.md`](../../RELEASE-NOTES.md) appendix (OTP, npm org).

**Tests:** local only; CI optional follow-up adding `pnpm pack --dry-run` check.

**Execution record (2026-05-15, local):** `pnpm pack` and `npm publish --dry-run` ran; tarball contains no `quarantine/` path; `pnpm publint` exit 0 with warnings on nested workspace `exports`. `publint` dep, `publint` script, and `RELEASE-NOTES` publish appendix shipped in Phase 1 commit. Registry publish still pending MR merge to release line.

---

## Phase 2 — CI single story

**Commit target:** `ci: unify on pnpm for default pipeline` (or explicit doc-only split).

Actions:

1. Audit root [`.gitlab-ci.yml`](../../.gitlab-ci.yml) jobs that still assume `npm ci` + legacy `cache: node_modules/`.
2. Either migrate `.base-runner` to `corepack enable` + `pnpm install --frozen-lockfile`, or isolate legacy jobs behind manual flag and declare `ossa_validate_recovery` as required MR gate.
3. Confirm [`.gitlab/ci/validation-jobs.yml`](../../.gitlab/ci/validation-jobs.yml) clone URL for agents repo matches canonical project (`agentictools/agents`), token pattern valid for forks.

**Tests:** pipeline green on MR; no `allow_failure: true` on validation.

**Execution record (2026-05-15, repo):** `.base-runner` uses Corepack/pnpm pinned to `pnpm@9.15.9`, frozen lockfile, `.pnpm-store` cache. Removed `allow_failure` from `validate:openapi`. Legacy jobs incompatible with conformance layout (removed npm scripts, quarantined DUADP paths, MCP server, workspace discover, manifest batch via `npx ossa`) and `discovery:publish` mesh path are pinned `rules: when: never` with rationale in echo. `test:unit` → `pnpm test`; `build` → `pnpm run build` + `packages/*/dist/` artifacts; `test:smoke` skipped (no script); `.package-base`/`release:npmjs` install via pnpm. `ossa_validate_recovery` keeps clone `gitlab.com` path `blueflyio/agentictools/agents`; explicit `rules` for MR + protected branches. Pipeline pass/fail on GitLab MR not exercised from this workspace.

---

## Phase 3 — Contract polish (Spectral-zero-warning)

**Commit target:** `spec: tighten invocation openapi documentation`

Actions:

1. Add `contact` block to invocation OpenAPI `info`.
2. Add concise `tags`, `operationId`, and `description` for each operation.
3. Keep ruleset [.spectral.yml](../../.spectral.yml) aligned — prefer warnings-as-errors toggle only after backlog cleared.

**Execution record (2026-05-15):** Added `info.contact`, global `tags`, per-operation `tags`, `description`; `pnpm run validate:openapi` reports zero Spectral problems under `.spectral.yml`.

---

## Phase 4 — Generated contracts (`pnpm gen`)

**Commit target:** `build: codegen zod + openapi-typescript with ci diff gate`

Actions:

1. Add devDependencies `json-schema-to-zod`, `openapi-typescript`, `@changesets/cli` (if release automation chosen — pick **one**, see recovery plan).
2. Scripts: `pnpm gen`, `pnpm gen:zod`, `pnpm gen:openapi-ts`.
3. Commit generated output; CI fails if unchecked diff after `pnpm gen`.

**Tests:** Vitest asserting generated types compile (minimal import smoke).

**Execution record (2026-05-15, repo):** Root scripts `gen`, `gen:zod`, `gen:openapi-ts`, `gen:openapi-compliance-ts`, `gen:check`; `ci:validate` includes `gen:check`. Tracked codegen output lives under `packages/validator/codegen/*` and `packages/policy/src/codegen/*` (avoid directory name `generated/` so developer global `.gitignore` rules matching `generated/` do not silently untrack commits). `tests/conformance/generated-contracts.spec.ts` smoke. `pnpm run ci:validate` exit 0.

```json
{
  "phase": "4",
  "actions_taken": [
    "Added gen:openapi-compliance-ts to pnpm gen",
    "Committed codegen under packages/*/codegen/ (validator + policy)",
    "gen:check covers validator/codegen and policy/src/codegen",
    "Extended ci:validate with gen:check gate",
    "Renamed codegen directory from packages/*/generated after discovering global gitignore on generated/"
  ],
  "files_changed": [
    "package.json",
    "packages/validator/codegen/",
    "packages/policy/src/codegen/",
    "tests/conformance/generated-contracts.spec.ts"
  ],
  "blocked": null,
  "tests": "vitest generated-contracts.spec.ts + full pnpm run ci:validate",
  "verification": "pnpm run ci:validate exit 0 locally",
  "next_commit": "build: codegen paths + gen:check (split from policy/CLI per MR hygiene)"
}
```

---

## Phase 5 — Policy client + optional batch validate

**Commit target:** `feat: typed compliance client` + optionally `feat: batch validate CLI`

Actions:

1. Pin OpenAPI snippet under `spec/reference/`; generate fetch client types.
2. `ossa validate-batch` / flags: recurse glob under `OSSA_AGENTS_ROOT`, write JSON summary, exit 1 on any failure — use for phased rollout in agents repo once schema drift tolerated.

**Execution record (2026-05-15, repo):** `spec/reference/compliance-engine.openapi.yaml` lint-clean; `openapi-typescript` emits `packages/policy/src/codegen/compliance-engine.openapi.ts`; `@bluefly/ossa-policy` exports `OssaValidateRequest` / `OssaValidateResponse` from generated `operations`. CLI `ossa validate` supports `--glob`, `--cwd`, `--report` (Node `fs.promises.glob`, sorted absolute paths, exit 1 on any failure). `docs/spec.md` documents optional batch line. `pnpm run ci:validate` exit 0.

```json
{
  "phase": "5",
  "actions_taken": [
    "Typed policy client from openapi-typescript on compliance-engine reference spec",
    "CLI batch validation via --glob/--cwd/--report",
    "Added @types/node ^22.14 to CLI for glob typings",
    "Documented batch example in docs/spec.md"
  ],
  "files_changed": [
    "packages/policy/src/index.ts",
    "packages/policy/src/codegen/",
    "packages/cli/src/cli.ts",
    "packages/cli/package.json",
    "docs/spec.md"
  ],
  "blocked": null,
  "tests": "pnpm run ci:validate; manual batch smoke surfaces invalid YAML in reference fixtures (expected parse errors)",
  "verification": "pnpm run ci:validate exit 0",
  "next_commit": "feat: compliance types + batch validate CLI"
}
```

---

## Phase 6 — Cross-repo pinning

**Commit target:** (agents repo MR) — `ci: validate manifests with pinned @bluefly/openstandardagents`

Actions:

1. Update agentictools/agents `.gitlab-ci.yml` validate stage dependency version after npm publish lands.
2. Document in OSSA [`MIGRATION.md`](../../MIGRATION.md) minimal consumer snippet.

**Execution record (2026-05-15):** `MIGRATION.md` updated with minimal consumer install/validate snippets in this OSSA repo. Agents-repo CI pinning remains a separate MR on agentictools/agents after npm publish.

```json
{
  "phase": "6",
  "actions_taken": ["Document minimal consumer snippet in OSSA MIGRATION.md"],
  "files_changed": ["MIGRATION.md"],
  "blocked": "agentictools/agents .gitlab-ci.yml pin still requires separate MR plus published npm version",
  "tests": null,
  "verification": "doc-only change in OSSA repo",
  "next_commit": "ci: agents validate with pinned @bluefly/openstandardagents (agents repository)"
}
```

---

## Deliverables checklist (GA sign-off)

- [ ] Published npm artifact for agreed version (`0.5.2` or patch).
- [ ] MR gate: recovery validation job mandatory; legacy jobs documented or migrated.
- [ ] Spectral invocation OpenAPI passes with policy agreed (warnings = 0 or errors-only documented).
- [ ] `pnpm gen` + CI diff gate OR explicit waiver dated in `.audit/recovery-honest-audit-*.md` follow-up appendix.
- [ ] Agentictools/agents CI uses published package pin.
- [ ] `.audit/recovery-honest-audit-2026-05-15.md` updated with GA date row or superseded audit file dated.

## Risk controls

| Risk | Mitigation |
|------|------------|
| Batch validate surfaces hundreds of drift errors | Ship batch as opt-in CLI first; CI optional second phase |
| `$id` change breaks downstream | Schema metadata phase gated on compatibility announcement |
| GitLab CI token lacks agents clone permission | Fallback: vendor minimal fixture under `tests/fixtures/agents-sample/` only until access fixed |

---

## Active MR Queue — release/v0.5.x dependency order (2026-06-11)

> Recorded on `chore/governance-docs-mr-dependency-order-20260611`. Active bead: `hq-uk4`.

### MR !841 — `feat(compiler): Five-Window Capability Compiler scaffold`

**Status:** HELD — blocked on external GitLab setting.

**Blocker:** `ossa_validate_recovery` CI job uses `CI_JOB_TOKEN` to clone `blueflyio/agentictools/agents`. That project has not authorized `openstandardagents` in its CI/CD → Settings → Token access allowlist. No code change fixes this; an operator must add the allowlist entry in the GitLab UI.

**Hold conditions:** Do not retry pipeline or merge until:
1. Operator confirms allowlist updated in `agentictools/agents` GitLab project settings.
2. Pipeline is green on MR branch.
3. Explicit phrase `approved: merge MR 841` received from operator.

**Depends on:** nothing upstream (but blocks `ossa compile` wiring in MR !843).

---

### MR !842 — `feat(ontology-integrity): portable ontology integrity verifier scaffold`

**Status:** DRAFT — CI pending; code complete.

**Summary:** New package `packages/ontology-integrity/` with 4-invariant verifier (no cycles, no broken refs, no Projection ancestor of Authority, Authority terminates at null root). 101/101 tests pass locally. pnpm-lock.yaml has importer entry.

**Hold conditions:** Do not merge until:
1. CI pipeline is green on MR branch.
2. Explicit phrase `approved: merge MR 842` received.

**Depends on:** nothing (independent of MR !841 and MR !843).

---

### MR !843 — `feat(cli): add export command and perfect-agent bundle writer`

**Status:** DRAFT — CI pending; `ossa export` complete, `ossa compile` deferred.

**Summary:** Adds `packages/cli/src/perfect-agent-export.ts` (pure bundle writer — AGENTS.md, SKILL.md, agent-card.json, mcp.json, evals stub, governance/policy.json) and wires `ossa export <manifest> -o <dir>`. 32/32 tests pass locally. `ossa compile` command is explicitly NOT wired because `@bluefly/ossa-compiler` (from MR !841) is not on `release/v0.5.x`.

**Deferred work:** After MR !841 merges to `release/v0.5.x`, wire `packages/cli/src/capability-export.ts` and the `ossa compile` command in a follow-up MR.

**Hold conditions:** Do not merge until:
1. CI pipeline is green on MR branch.
2. Explicit phrase `approved: merge MR 843` received.

**Depends on:** MR !842 (independent at code level; safe to merge before !841).

---

### Safe merge order

```
!842 (ontology-integrity)  →  !843 (cli export)  →  !841 (compiler, after allowlist fix)
```

All three require CI green and explicit operator approval phrase before merge. No MR should be merged speculatively.

### Forbidden while holds are active

- Do not retry MR !841 pipeline before allowlist is updated.
- Do not wire `ossa compile` in MR !843 branch.
- Do not merge any MR without the explicit `approved: merge MR NNN` phrase.
- Do not alter ontology invariant internals between MR !842 review and merge.
- Do not force-push any branch.

### Follow-up work after MR queue clears

| Work | Trigger |
|------|---------|
| Wire `ossa compile` command | MR !841 merged to `release/v0.5.x` |
| Stale branch cleanup (5 candidates) | After !842 + !843 merge |
| `REPO_AUTHORITY_METADATA_001` | Low priority; after main queue clears |
| npm publish `@bluefly/openstandardagents` | After pipeline fully green on `release/v0.5.x` |
