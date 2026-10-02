# AI Assistant Instructions

**This file is a pointer. The rules are in AGENTS.md. Platform ownership authority is [BluCity-Docs OWNERSHIP.md](https://gitlab.com/blueflyio/blu/blucity-docs/-/blob/release/v0.1.x/OWNERSHIP.md).**

## BEFORE YOU DO ANYTHING

1. **Read [BluCity-Docs `OWNERSHIP.md`](https://gitlab.com/blueflyio/blu/blucity-docs/-/blob/release/v0.1.x/OWNERSHIP.md)** and [BLU-BIBLE](https://gitlab.com/blueflyio/blu/blucity-docs/-/blob/release/v0.1.x/Engineering-Standard/indexes/BLU-BIBLE.md) — platform ownership and authority map. Ownership changes go to BluCity-Docs, not this repo.
2. **Read [`AGENTS.md`](./AGENTS.md)** — how to build. Rules, commands, patterns, prohibitions. This is what you follow.
3. **Read NAS config** — `/Volumes/AgentPlatform/config/` (documentation authority is BluCity-Docs on GitLab, not the NAS)

If you haven't read 1-2, you WILL duplicate work, break ownership boundaries, or create something that already exists. STOP and read them.

## Paths

- Workspace: `$HOME/Sites/blueflyio` (no hardcoded `/Users/...`)
- NAS Mac mount: `/Volumes/AgentPlatform/`
- NAS SSH: `/volume1/AgentPlatform/`
- Bare repos: `$HOME/Sites/blueflyio/__BARE_REPOS/`
- Worktrees: `$HOME/Sites/blueflyio/worktrees/`
- Plans: `$HOME/Sites/blueflyio/plans/`
- Tokens: inject via `op run --env-file=.op-env --account blueflyiollc -- <cmd>` — never `~/.tokens/`

## Quick Reference

- [`llms.txt`](./llms.txt) — full platform context (on demand)
- [`ai.json`](./ai.json) — machine-readable service catalog, modules, protocols, access policy, **dependency standards**
- NAS config: `/Volumes/AgentPlatform/config/AGENTS.md`
- Docs: [BluCity-Docs](https://gitlab.com/blueflyio/blu/blucity-docs/-/blob/release/v0.1.x)

## BuildKit

Install from registry: `npm install -g @bluefly/agent-buildkit` (see wiki BuildKit-Operating-Model). No local clone required for normal use; clone only when developing BuildKit itself.

## Control Primitives

Source of truth: **ai.json → control_primitives** (run order: **control_primitives.run_order**). Full health: `node run-validations.mjs` [--json] (root). Alternative: `ossa workspace validate` if OSSA CLI installed (uses same run_order).

- `node run-validations.mjs` [--json] — run all validators in run_order; single entry for full workspace health
- `node .agents-workspace/validate.mjs` — full workspace health (repos, worktrees, DRY, root files, project layout)
- `node .agents-workspace/validate.mjs --json` — machine-readable
- `node .agents-workspace/validate-deps.mjs` — dependency compliance (ai.json dependency_standards)
- `node .agents-workspace/validate-deps.mjs --fix-report` — npm converge commands
- `node .agents-workspace/validate-project-layout.mjs` — per-project canonical layout (BLU-OWNERSHIP.md)
- `node .agents-workspace/scaffold-project-layout.mjs <path>` — create .agents/ and docs/ in one project
- `node .agents-workspace/validate-three-layer.mjs` — OSSA three-layer (workspace_semantics, spec docs, plans/ossa-three-layer/)
- `node .agents-workspace/check-ownership.mjs <service> <concern>` — ownership boundary check
- `node .agents-workspace/workspace-status.mjs` [--json] — read-only status from ai.json
- GKG MCP: `gkg.bluefly.internal/mcp/sse` — cross-repo code intelligence. **MANDATORY before modifying shared code.**

## Skills packaging (same as agents: build once, all formats and tools)

- **Source**: `worktrees/ai-marketplace/skills/` — each subdir with `SKILL.md` is one skill.
- **Local**: `cd worktrees/ai-marketplace && npm run package:skills` — writes `dist/skills/*.skill` (zip). Uses system `zip`; no Python required.
- **CI**: ai-marketplace pipeline job `package_skills` runs the same script and publishes `dist/skills/*.skill` as artifacts. MR and main/release branches.
- **Consumers**: Cursor, Claude Code, Skills API, marketplace. Single build produces .skill files for all.
- **Authority**: `ai.json` → `control_primitives.package_skills`.
