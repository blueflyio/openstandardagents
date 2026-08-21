# OSSA Memory Extension

Agent memory management for OSSA agents. Provides two schema layers:

1. **`memory.schema.json`** — IDE/CLI memory file management (CLAUDE.md hierarchy, rules extraction, conditional loading, auto-memory). References `MemoryManagement` definition from core `agent.schema.json`.

2. **`memory-contract.schema.json`** — Governed memory contract for MemoryPlane. Declares memory tiers, retention policies, access controls, and ContractPlane evidence bindings. Used in agent manifests via the `memoryContract` block.

## Schema Files

| Schema | Purpose |
|---|---|
| `memory.schema.json` | IDE/CLI memory file management |
| `memory-contract.schema.json` | Governed memory contract (MemoryPlane) |

## Memory Contract — Key Concepts

### Memory Tiers
Aligns with the OSSA memory hierarchy (`memory-hierarchy.yaml`):

| Tier | Scope | Default Write Policy |
|---|---|---|
| `global` | Platform-wide shared state | `operator-approved` |
| `domain` | Capability-scoped working memory | `open` |
| `agent` | Per-agent private context | `append-only` |

### Memory Collections
Named memory buckets within a tier. Each collection declares:
- **name** — lowercase, alphanumeric with hyphens
- **purpose** — human-readable audit statement (required, 10–500 chars)
- **contentType** — `facts`, `rules`, `context`, `embeddings`, `structured`, `unstructured`
- **maxEntries** / **maxSizeBytes** — resource limits
- **piiAllowed** — PII gate (default false; triggers GDPR constraints)

### Retention Policy
- **defaultTtl** — `session`, `permanent`, or ISO 8601 duration (e.g. `P30D`, `P1Y`)
- **maxTtl** — hard ceiling on any TTL
- **purgeOnAgentDeregistration** — auto-purge agent tier on deregister (default true)
- **auditRetentionDays** — audit trail retention after data purge (default 90)

### Access Control
- **requiredClearanceLevel** — 0–5, aligns with governance extension
- **crossAgentSharing** — `none`, `same-domain`, `same-workspace`, `explicit-grant`
- **promotionPolicy** — `disabled`, `operator-approved`, `automatic`
- **policyReferences** — Cedar policy IDs gating memory access

### ContractPlane Evidence Binding
- **enabled** — whether memory ops emit evidence events
- **eventTypes** — subset of the memory event taxonomy to emit
- **evidenceClass** — always `memory`
- **integrityMode** — `append-only`, `hashed`, `signed`

## Example

```yaml
memoryContract:
  schemaVersion: "ossa.memory-contract.v1"
  kind: MemoryContract
  tiers:
    agent:
      enabled: true
      writePolicy: append-only
      collections:
        - name: learned-facts
          purpose: "Curated facts discovered during sessions"
          contentType: facts
          maxEntries: 5000
          piiAllowed: false
  retentionPolicy:
    defaultTtl: P90D
    maxTtl: P1Y
    purgeOnAgentDeregistration: true
    auditRetentionDays: 365
  accessControl:
    requiredClearanceLevel: 2
    crossAgentSharing: same-domain
    promotionPolicy: operator-approved
  evidence:
    enabled: true
    eventTypes:
      - memory.write.requested
      - memory.write.recorded
    evidenceClass: memory
    integrityMode: hashed
```

## References

- [OSSA agent.schema.json](../../agent.schema.json)
- [OSSA memory-hierarchy.yaml](../../memory-hierarchy.yaml)
- [ContractPlane memory-evidence-event.schema.json](https://contractplane.ai/schemas/trace/memory/memory-evidence-event.schema.json)
- [Governed memory agent template](../../../../templates/agent-types/governed-memory-agent.ossa.yaml)
