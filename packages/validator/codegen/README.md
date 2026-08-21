# Codegen output (Zod + OpenAPI types)

Regenerate with `pnpm gen` from repo root. Do not edit these files by hand;
`pnpm gen:check` runs in `pnpm run ci:validate` and `.gitlab/ci` recovery job.

This directory is named `codegen/` (not `generated/`) so paths stay trackable when a developer machine uses a global gitignore rule for `generated/`.

Outputs:

- `agent.schema.zod.ts` — Zod v3 shape from `spec/v0.5/agent.schema.json` (depth-capped `json-schema-to-zod` for repository size).
- `invocation.openapi.ts` — Types from `openapi-typescript` for `spec/v0.5/invocation.openapi.yaml`.
