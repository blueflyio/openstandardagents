# OSSA Token Efficiency Extension

Token budget management, knowledge graph references, and model routing for cost-efficient agent execution.

## Schema

`token-efficiency.schema.json` — validates the `token_efficiency` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `optimization` | Budget strategy: `aggressive`, `balanced`, `quality` |
| `max_tokens_per_turn` | Hard cap on tokens consumed per agent turn |
| `max_total_tokens` | Session-level token budget |
| `knowledge_graph_refs` | KG node IDs to load instead of inlining context |
| `model_routing` | Map intent → model (avoids expensive models for simple tasks) |
| `context_compression` | Enable/disable summarization of long contexts |
| `cache_policy` | Response caching TTL and scope |

## Optimization strategies

| Strategy | Trade-off |
|---|---|
| `aggressive` | Maximize token savings, may sacrifice depth |
| `balanced` | Default. Cost/quality equilibrium |
| `quality` | Prioritize output quality, ignore token cost |

## Knowledge graph refs

Agents reference prebuilt KG nodes by ID rather than inlining context. The runtime resolves refs via `gkg.bluefly.internal` or the configured KG endpoint.

## Example

```yaml
token_efficiency:
  optimization: balanced
  max_tokens_per_turn: 2048
  max_total_tokens: 20000
  knowledge_graph_refs:
    - platform-context-v2
    - drupal-standards-v1
  model_routing:
    simple: claude-haiku-4-5
    standard: claude-sonnet-4-6
    complex: claude-opus-4-6
  context_compression:
    enabled: true
    threshold_tokens: 8000
```

## References

- [OSSA agent.schema.json](../../agent.schema.json)
- [GKG: gkg.bluefly.internal](http://gkg.bluefly.internal)
