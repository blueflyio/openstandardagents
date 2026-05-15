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

## Appendix — Operator publish (registry)

Preconditions:

- Maintainer account with publish rights to npm org scope **`@bluefly`**.
- `npm` CLI targeting **registry.npmjs.org** (or configured mirror); ensure `npm whoami` shows the publishing identity before any real publish.
- OTP: if npm two-factor enforcement is enabled for publishes, invoke `npm publish` from an interactive terminal that can receive the OTP challenge (or follow org policy for trusted publishing / OTP devices).

Suggested steps:

1. On the merged release branch, run `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm test`, and **`pnpm publint`**.
2. `pnpm pack` (or `npm pack`) — confirm the unpacked tree matches **`package.json` `files`** intent and that **`quarantine/` is not shipped**.
3. `npm publish --dry-run`, then **`npm publish --access public`** when ready (omit `--dry-run`). Use OTP when prompted.

Evidence for GA follow-up tracking: tarball contents and **`npm publish --dry-run`** output are validated locally prior to tagging the registry release line.
