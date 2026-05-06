# OSSA Cognition Extension

Reasoning pattern, thought schema, trace configuration, governance, and alignment gates for auditable agent cognition. First-class OSSA primitive for NIST/FedRAMP alignment.

## Schemas

| Schema | Purpose |
|---|---|
| `cognition.schema.json` | Top-level cognition config for the agent manifest |
| `thought-node.schema.json` | Single node in a reasoning thought graph (used by `agent-brain` and `agent-tracer`) |

## Key fields (`cognition.schema.json`)

| Field | Description |
|---|---|
| `pattern` | Reasoning strategy: `chain-of-thought`, `tree-of-thought`, `react`, `reflexion` |
| `trace_config` | Capture depth, storage backend, retention policy |
| `alignment_gates` | Confidence thresholds and required checks before action |
| `session_capabilities` | Memory window, context compression, multi-turn behaviour |
| `hypothesis_behavior` | How competing hypotheses are generated and ranked |

## Example

```yaml
cognition:
  pattern: chain-of-thought
  trace_config:
    capture_depth: full
    retention_days: 30
  alignment_gates:
    min_confidence: 0.85
    require_grounding: true
```

## References

- [NIST AI RMF](https://www.nist.gov/system/files/documents/2023/01/26/AI%20RMF%201.0.pdf)
- [OSSA agent.schema.json](../../agent.schema.json)
