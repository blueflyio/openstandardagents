# OSSA CLI Enforcement Plan

**Date:** 2026-04-25
**Repo:** `openstandardagents` (GitLab, `blueflyio` group)
**Target branch:** `release/v0.5.x`
**Working branch:** `feat/cli-enforcement-hardening`
**Base:** `main` (current: `451-ossa-role-kind`)

---

## Phase 1 — CLI Audit Results

### Current Command Inventory

| Command | File | What it does | Status |
|---------|------|-------------|--------|
| `ossa init` | `src/cli/commands/init.command.ts` | Creates a single `agent.ossa.json` manifest via interactive prompts | **WRONG SCOPE** — creates a manifest file, NOT `.agents/` directory structure |
| `ossa agents-local init` | `src/cli/commands/agents-local.command.ts` | Creates `.agents/` AND `.agents-workspace/` with `.gitkeep` stubs | **CORRECT but misnamed** — this is the real `ossa init` |
| `ossa agents-local add <name>` | `src/cli/commands/agents-local.command.ts` | Creates `.agents/<name>/manifest.ossa.yaml` with kebab-case validation | **SAFE** — checks existence, refuses overwrite |
| `ossa agents-local sync` | `src/cli/commands/agents-local.command.ts` | Rebuilds `registry.yaml` from `.agents/` filesystem scan | **SAFE** — read-only scan + single file write |
| `ossa agents-local list` | `src/cli/commands/agents-local.command.ts` | Lists agents from `.agents/` directory or registry fallback | **OK** |
| `ossa workspace init` | `src/cli/commands/workspace.command.ts` | Creates `.agents-workspace/` with full structure (registry, policies, orchestration, shared-context, logs) | **UNSAFE** — `--force` allows overwrite without backup or diff |
| `ossa workspace validate` | `src/cli/commands/workspace.command.ts` + `workspace-validate.ts` | Runs `ai.json` run_order scripts OR built-in layout/registry checks | **INCOMPLETE** — no `.agents/` structure validation |
| `ossa workspace discover` | `src/cli/commands/workspace.command.ts` | Glob-scans for `manifest.ossa.yaml` files in workspace tree | **OK** — dry-run supported |
| `ossa workspace sync` | `src/cli/commands/workspace.command.ts` | Updates workspace registry from discovered agents | **OK** — additive |
| `ossa workspace list` | `src/cli/commands/workspace.command.ts` | Shows workspace registry contents | **OK** |
| `ossa workspace scaffold` | `src/cli/commands/workspace.command.ts` | Full IDE workspace mapping with worktree binding | **OK** |
| `ossa workspace publish` | `src/cli/commands/workspace.command.ts` | POST discovery to DUADP registry | **OK** |
| `ossa validate <path>` | `src/cli/commands/validate.command.ts` | Validates a single OSSA manifest against JSON schema | **WRONG SCOPE** — validates manifests, NOT `.agents/` structure |
| `ossa sync` | `src/cli/commands/sync.command.ts` | **COMPLETELY WRONG** — syncs GitHub PRs to GitLab. Has nothing to do with `.agents/` | **MUST FIX** |

### Critical Gaps Found

**GAP 1: `ossa init` creates wrong thing.**
`init.command.ts` creates a single `agent.ossa.json` file via interactive prompts. It does NOT create `.agents/` directory structure. The real init logic is buried under `ossa agents-local init`. Per the spec, `ossa init` MUST create `.agents/` if missing.

**GAP 2: `ossa sync` is hijacked.**
`sync.command.ts` is a GitHub→GitLab PR sync tool. It has zero relation to template merging or `.agents/` structure. Per the spec, `ossa sync` MUST merge templates into existing `.agents/` (additive only, preserve user files).

**GAP 3: `ossa validate` only validates manifests.**
`validate.command.ts` validates a single OSSA manifest against JSON schema. It does NOT validate `.agents/` directory structure. Per the spec, `ossa validate` MUST fail if required `.agents/` structure is missing.

**GAP 4: No `--dry-run` on `workspace init`.**
`workspace init` has `--force` to overwrite but no `--dry-run` to preview what would change. Per the spec, all mutating commands must support dry-run.

**GAP 5: No diff output on any command.**
None of the mutating commands show what will change before writing. Per the spec, must show diff output.

**GAP 6: No merge/sync logic for `.agents/`.**
`agents-local sync` rebuilds `registry.yaml` from filesystem — it's a registry rebuild, not a template merge. There is no command that merges template files into an existing `.agents/` while preserving user customizations.

**GAP 7: `workspace init --force` overwrites without backup.**
Line 239: `if (fs.existsSync(workspaceDir) && !options.force)` — with `--force`, everything is overwritten. No backup, no diff, no merge. This is destructive.

**GAP 8: No machine-readable output from validate.**
`workspace validate` returns exit code 0/1 but doesn't output structured JSON showing which checks passed/failed. `validate` command has `--json` but only for manifest validation, not structure validation.

**GAP 9: Required `.agents/` subdirectories not enforced.**
The spec requires: `agents/`, `workflows/`, `rules/`, `tooling/`, `context/`. Current `agents-local init` only creates `.agents/` with a `.gitkeep`. No subdirectory structure.

**GAP 10: Required `.agents-workspace/` subdirectories partially enforced.**
Current defaults (`getRequiredWorkspaceDirs()`): `registry/`, `policies/`, `orchestration/`, `shared-context/`, `logs/`. Spec requires: `registry/`, `policies/`, `templates/`, `workflows/`. Mismatch: `orchestration/` and `shared-context/` and `logs/` are extras, `templates/` and `workflows/` are missing.

### What's Safe

- `agents-local add` — checks existence before creating, refuses duplicates
- `agents-local sync` — read-only scan, writes only `registry.yaml`
- `workspace discover` — supports `--dry-run`
- `workspace list` — read-only

---

## Phase 2 — API + OpenAPI Spec Gaps

### Current API Endpoints (28 operations)

| Endpoint | Operation | Status |
|----------|-----------|--------|
| `POST /api/v1/workspace/init` | `initWorkspace` | EXISTS — but same gaps as CLI |
| `GET /api/v1/workspace/discover` | `discoverWorkspace` | EXISTS |
| `GET /api/v1/workspace/status` | `getWorkspaceStatus` | EXISTS |
| `POST /api/v1/manifests/validate` | `validateManifest` | EXISTS — manifest only, not structure |

### Missing API Endpoints (per spec)

| Endpoint | Operation | Purpose |
|----------|-----------|---------|
| `POST /api/v1/agents/init` | `initAgents` | Create `.agents/` if missing |
| `POST /api/v1/agents/sync` | `syncAgents` | Merge templates into `.agents/` safely |
| `POST /api/v1/agents/validate` | `validateAgents` | Validate `.agents/` structure + required files |
| `POST /api/v1/workspace/validate` | `validateWorkspace` | Validate `.agents-workspace/` structure |

### Required for all mutating endpoints

- `?dry_run=true` query param → returns diff, writes nothing
- Response includes `changes[]` array with `{path, action: 'create'|'skip'|'merge', reason}`
- No destructive operations (no deletes, no overwrites without explicit merge)

---

## Phase 3 — CLI Changes (Exact File Map)

### Change 1: `ossa init` → Create `.agents/` structure

**File:** `src/cli/commands/init.command.ts`

**Current behavior:** Interactive manifest creation wizard → writes `agent.ossa.json`

**New behavior:** Create `.agents/` directory with required subdirectories. If `.agents/` exists, report and skip (idempotent). Delegate to existing `ensureAgentsProjectLayout()` logic from `workspace.command.ts` but expanded.

**Implementation:**
- Keep existing manifest wizard as `ossa init --manifest` (backward compat)
- Default `ossa init` (no args) creates `.agents/` structure:
  - `.agents/agents/` (agent manifests go here)
  - `.agents/workflows/` (workflow definitions)
  - `.agents/rules/` (governance rules)
  - `.agents/tooling/` (tool configs)
  - `.agents/context/` (shared context)
  - `.agents/registry.yaml` (auto-generated index)
  - `.agents/README.md`
- Add `--dry-run` flag → print what would be created, exit 0
- Add `--json` flag → machine-readable output
- Idempotent: skip existing dirs/files, only create missing

**Lines to modify:** 26-44 (command definition and action)

### Change 2: `ossa sync` → Template merge for `.agents/`

**File:** `src/cli/commands/sync.command.ts`

**Current behavior:** GitHub PR → GitLab sync (completely wrong)

**New behavior:** Merge templates into existing `.agents/`. Additive only — never delete or overwrite user files.

**Implementation:**
- Rename current sync to `ossa github-sync` (preserve functionality)
- New `ossa sync`:
  - Scans `.agents/` for missing required files/dirs
  - Adds missing dirs from template
  - Adds missing scaffold files (README.md, .gitkeep) to empty dirs
  - NEVER overwrites existing files
  - Rebuilds `registry.yaml` from filesystem (existing behavior from `agents-local sync`)
  - `--dry-run` flag → diff output showing what would be added
  - `--json` flag → machine-readable output
  - `--template <path>` flag → use custom template directory

**Lines to modify:** Entire file (17 → ~120 lines)

### Change 3: `ossa validate` → Structure validation mode

**File:** `src/cli/commands/validate.command.ts`

**Current behavior:** Validates single manifest against JSON schema

**New behavior:** Add `--structure` flag for `.agents/` directory validation. Existing manifest validation unchanged.

**Implementation:**
- Add `--structure` flag
- When `--structure`: validate `.agents/` has required subdirs, validate `.agents-workspace/` has required subdirs, validate all manifests in `.agents/agents/` parse correctly, return structured results
- Add `--ci` flag → exit 1 on any failure (for pipeline enforcement)
- Machine-readable JSON output for all validation results

**Lines to modify:** 33-56 (add new options), new validation function (~80 lines)

### Change 4: `ossa workspace init` → Add dry-run and backup

**File:** `src/cli/commands/workspace.command.ts`

**Implementation:**
- Add `--dry-run` flag → line 231
- Add `--backup` flag → before overwrite, copy existing to `.agents-workspace.bak/`
- Change `--force` to require `--backup` unless `--no-backup` explicitly passed
- Add diff output showing what will change

**Lines to modify:** 206-231 (subcommand definition), 239-243 (force check)

### Change 5: `ossa workspace validate` → Add `.agents/` structure checks

**File:** `src/cli/workspace-validate.ts`

**Current behavior:** Runs `ai.json` run_order scripts OR checks `.agents-workspace/` layout

**New behavior:** Also validate `.agents/` structure. Return structured JSON with pass/fail per check.

**Implementation:**
- Add check: `.agents/` exists
- Add check: required subdirs present (`agents/`, `workflows/`, `rules/`, `tooling/`, `context/`)
- Add check: `registry.yaml` exists and parses
- Add check: all manifests in `.agents/agents/*/manifest.ossa.yaml` are valid OSSA YAML
- Machine-readable output: `{ checks: [{ name, status: 'pass'|'fail'|'warn', message }], overall: 'pass'|'fail' }`

**Lines to modify:** 35-45 (add structure checks to existing function)

---

## Phase 4 — Validation Standard

### `.agents/` Required Structure

```
.agents/
├── agents/             # REQUIRED — agent manifest directories
│   └── <agent-name>/
│       └── manifest.ossa.yaml
├── workflows/          # REQUIRED — workflow definitions
├── rules/              # REQUIRED — governance rules
├── tooling/            # REQUIRED — tool configurations
├── context/            # REQUIRED — shared context
├── registry.yaml       # REQUIRED — auto-generated index
└── README.md           # OPTIONAL — docs
```

### `.agents-workspace/` Required Structure

```
.agents-workspace/
├── registry/           # REQUIRED — agent registry
│   └── index.yaml
├── policies/           # REQUIRED — tool allowlists, governance
│   └── tool-allowlist.yaml
├── templates/          # REQUIRED — scaffold templates
├── workflows/          # REQUIRED — workspace-level workflows
├── orchestration/      # OPTIONAL — multi-agent orchestration
├── shared-context/     # OPTIONAL — cross-agent resources
└── logs/               # OPTIONAL — execution logs
```

### Validation Rules (machine-readable)

New file: `src/validation/structure-validator.ts`

```typescript
interface StructureCheckResult {
  name: string;
  path: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
}

interface StructureValidationResult {
  target: '.agents' | '.agents-workspace';
  checks: StructureCheckResult[];
  overall: 'pass' | 'fail';
  timestamp: string;
}
```

Checks:
1. Directory existence (FAIL if missing required)
2. `registry.yaml` parseable (FAIL if invalid YAML)
3. All `manifest.ossa.yaml` files in `agents/*/` parse and validate against schema (FAIL on invalid)
4. No secrets in any file (WARN — scan for `.env`, `*.key`, `*.pem` patterns)
5. `registry.yaml` matches filesystem (WARN if out of sync — suggest `ossa sync`)

### Config update

**File:** `src/config/defaults.ts`

```typescript
// Add to getRequiredWorkspaceDirs()
// Current: ['registry', 'policies', 'orchestration', 'shared-context', 'logs']
// New:     ['registry', 'policies', 'templates', 'workflows', 'orchestration', 'shared-context', 'logs']

// New function:
export function getRequiredAgentsDirs(): string[] {
  return process.env.OSSA_REQUIRED_AGENTS_DIRS?.split(',').map(d => d.trim()).filter(Boolean)
    || ['agents', 'workflows', 'rules', 'tooling', 'context'];
}
```

**Lines to modify:** 162-171 (add `templates` and `workflows` to workspace dirs), new function after line 171

---

## Phase 5 — Testing Plan

### Test A: New Project

```bash
mkdir /tmp/test-new-project && cd /tmp/test-new-project
git init

# Test 1: ossa init creates .agents/
ossa init --dry-run        # Expect: shows what would be created, no writes
ossa init                  # Expect: creates .agents/ with all required subdirs
ossa init                  # Expect: idempotent — "already exists" for each dir, exit 0

# Verify structure
test -d .agents/agents     || echo "FAIL: agents/ missing"
test -d .agents/workflows  || echo "FAIL: workflows/ missing"
test -d .agents/rules      || echo "FAIL: rules/ missing"
test -d .agents/tooling    || echo "FAIL: tooling/ missing"
test -d .agents/context    || echo "FAIL: context/ missing"
test -f .agents/registry.yaml || echo "FAIL: registry.yaml missing"

# Test 2: ossa validate --structure passes
ossa validate --structure --json   # Expect: all checks pass, exit 0

# Test 3: ossa workspace init
ossa workspace init --dry-run     # Expect: shows what would be created
ossa workspace init               # Expect: creates .agents-workspace/
ossa workspace validate           # Expect: pass

# Test 4: ossa agents-local add
ossa agents-local add code-reviewer
test -f .agents/agents/code-reviewer/manifest.ossa.yaml || echo "FAIL"

# Test 5: ossa sync rebuilds registry
ossa sync --dry-run               # Expect: shows registry rebuild
ossa sync                         # Expect: registry.yaml updated
```

### Test B: Existing Project

```bash
cd /tmp/test-existing-project     # Has existing .agents/ with custom content

# Test 1: ossa sync is additive
echo "custom content" > .agents/custom-file.md
ossa sync --dry-run               # Expect: shows additions only, custom-file.md untouched
ossa sync                         # Expect: missing dirs added, custom-file.md preserved
test -f .agents/custom-file.md    || echo "FAIL: user file deleted"

# Test 2: ossa validate --structure on incomplete
rm -rf .agents/rules/
ossa validate --structure --ci    # Expect: FAIL, exit 1, "rules/ missing"
mkdir .agents/rules/
ossa validate --structure --ci    # Expect: PASS, exit 0

# Test 3: ossa init doesn't overwrite
echo "# My custom readme" > .agents/README.md
ossa init                         # Expect: skips README.md (exists)
grep "My custom readme" .agents/README.md || echo "FAIL: README overwritten"
```

---

## Phase 6 — CI Enforcement

### GitLab CI Job (for `gitlab_components` reusable template)

**File:** `gitlab_components/templates/ossa-validate.yml`

```yaml
.ossa-validate:
  stage: validate
  image: node:20-slim
  before_script:
    - npm install -g @bluefly/openstandardagents
  script:
    - ossa validate --structure --ci --json > ossa-validation.json
    - cat ossa-validation.json
  artifacts:
    reports:
      dotenv: ossa-validation.json
    when: always
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

Pipeline MUST fail if:
- `.agents/` missing entirely
- Required subdirs missing
- Any `manifest.ossa.yaml` fails schema validation
- `registry.yaml` unparseable

---

## Phase 7 — Rollout

### Order of operations

1. Create `feat/cli-enforcement-hardening` from `main`
2. Implement changes (Phase 3) — 5 files modified, 1 new file
3. Add structure validator (Phase 4) — 1 new file, 1 file modified
4. Run tests (Phase 5) locally
5. MR → `main`
6. Cherry-pick to `release/v0.5.x`
7. After merge: run `ossa validate --structure` across all `blueflyio` group repos
8. Open MRs where structure is incomplete
9. Add CI job to `gitlab_components`

### Files changed (complete list)

| File | Action | Lines changed |
|------|--------|--------------|
| `src/cli/commands/init.command.ts` | MODIFY | ~60 lines (add `.agents/` creation as default, existing wizard becomes `--manifest`) |
| `src/cli/commands/sync.command.ts` | REWRITE | ~100 lines (GitHub sync → `ossa github-sync`, new sync logic) |
| `src/cli/commands/validate.command.ts` | MODIFY | ~40 lines (add `--structure` and `--ci` flags) |
| `src/cli/commands/workspace.command.ts` | MODIFY | ~30 lines (add `--dry-run`, `--backup` to init) |
| `src/cli/workspace-validate.ts` | MODIFY | ~50 lines (add `.agents/` structure checks) |
| `src/validation/structure-validator.ts` | NEW | ~150 lines (structure validation logic) |
| `src/config/defaults.ts` | MODIFY | ~15 lines (add `getRequiredAgentsDirs()`, update workspace dirs) |
| `src/cli/index.ts` | MODIFY | ~5 lines (register renamed github-sync command) |
| `openapi/ossa-api.openapi.yaml` | MODIFY | ~80 lines (add 4 new endpoints) |

**Total: 8 files modified, 1 new file. ~530 lines changed.**

### Zero new repos. Zero new packages. All changes in `openstandardagents`.

---

## Validation Checklist

- [ ] `ossa init` creates `.agents/` with all required subdirs
- [ ] `ossa init` is idempotent (run twice, no errors, no overwrites)
- [ ] `ossa init --dry-run` shows plan without writing
- [ ] `ossa sync` merges templates, never deletes user files
- [ ] `ossa sync --dry-run` shows diff
- [ ] `ossa validate --structure` returns machine-readable pass/fail
- [ ] `ossa validate --structure --ci` exits 1 on failure
- [ ] `ossa workspace init --dry-run` previews changes
- [ ] `ossa workspace init --force --backup` backs up before overwrite
- [ ] `ossa workspace validate` checks both `.agents-workspace/` AND `.agents/`
- [ ] CI job fails pipeline on invalid structure
- [ ] All changes on `feat/cli-enforcement-hardening` branch
- [ ] MR targets `main`, cherry-pick to `release/v0.5.x`
- [ ] Zero destructive operations without explicit approval
- [ ] Zero secrets in any file
- [ ] Zero environment-specific assumptions

---

## Rollback Plan

All changes are additive. If something breaks:
1. `git revert` the merge commit on `release/v0.5.x`
2. Remove CI validation job from `gitlab_components`
3. Previous `ossa init` / `ossa sync` behavior unchanged (manifest wizard still available via `--manifest`)
