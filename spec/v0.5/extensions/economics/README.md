# OSSA Economics Extension

Token budget management, execution cost control, and model routing policies for OSSA agents. Prevents runaway spend and enforces deterministic model selection.

## Schemas

| Schema | Purpose |
|---|---|
| `context-pack.schema.json` | Versioned, token-scored bundle of reusable context |
| `execution-profile.schema.json` | Runtime economic and performance policy (maps intent → model) |
| `failure-semantics.schema.json` | Standardized failure classes for agent executions |
| `replay-packet.schema.json` | Portable execution artifact for audit, governance, and benchmarking |

## Key concepts

**ContextPack** — prebuilt context bundles with token scores. Agents reference packs by ID instead of inlining repeated context, reducing token spend across runs.

**ExecutionProfile** — abstract intent-based model routing (`fast`, `balanced`, `thorough`). Decouples agent logic from specific model IDs.

**FailureSemantics** — classifies failures as `transient`, `permanent`, `resource_exhausted`, or `policy_violation` so orchestrators can route retries correctly.

**ReplayPacket** — captures full execution state for deterministic replay, compliance auditing, and benchmark comparison.

## Example

```yaml
economics:
  execution_profile:
    intent: balanced
    max_tokens: 4096
    max_cost_usd: 0.05
  context_packs:
    - id: platform-context-v2
      max_age_seconds: 3600
```

## References

- [OSSA agent.schema.json](../../agent.schema.json)
