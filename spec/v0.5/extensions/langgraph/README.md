# OSSA LangGraph Extension

Native integration with LangGraph for building stateful, cyclical agent workflows with state machines, checkpoints, and human-in-the-loop capabilities.

## Schema

`langgraph.schema.json` — validates the `langgraph` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `enabled` | Enable/disable LangGraph integration |
| `graph_config` | State graph: nodes, edges, entry/finish points, state schema |
| `checkpoint_config` | State persistence: storage backend, namespace, thread ID |
| `max_iterations` | Hard cap on graph execution cycles |
| `interrupt_before` | Node IDs to pause before (human-in-the-loop) |
| `interrupt_after` | Node IDs to pause after |
| `recursion_limit` | Maximum recursion depth (default: 25) |
| `stream_mode` | Output streaming: `values`, `updates`, `debug` |

## Graph node types

| Type | Description |
|---|---|
| `llm` | LLM inference node |
| `tool` | Tool execution node |
| `retriever` | Document retrieval node |
| `function` | Arbitrary function node |
| `human` | Human-in-the-loop interrupt node |
| `end` | Terminal node |

## Checkpoint storage backends

| Backend | Use case |
|---|---|
| `memory` | In-process, no persistence (default) |
| `sqlite` | Local file persistence |
| `postgres` | Production-grade persistence |
| `redis` | Fast distributed persistence |

## Human-in-the-loop

Use `interrupt_before` / `interrupt_after` to pause graph execution at specific nodes. The graph state is checkpointed, allowing an operator to inspect and modify state before resuming.

## Conditional edges

Route graph execution based on node output — for example, sending output to a `review` node if confidence is low, or directly to `end` if sufficient.

## Example

```yaml
langgraph:
  max_iterations: 10
  recursion_limit: 25
  stream_mode: values
  interrupt_before:
    - human-review
  checkpoint_config:
    enabled: true
    storage: postgres
    namespace: agent-workflows
    saver_config:
      thread_id: "session-${session_id}"
  graph_config:
    entry_point: router
    finish_point: end
    nodes:
      - id: router
        type: llm
      - id: research
        type: tool
      - id: human-review
        type: human
      - id: write
        type: llm
      - id: end
        type: end
    edges:
      - from: research
        to: human-review
      - from: write
        to: end
    conditional_edges:
      - from: router
        condition: route_decision
        mapping:
          research: research
          write: write
        default: write
```

## References

- [LangGraph documentation](https://langchain-ai.github.io/langgraph/)
- [LangGraph checkpointing](https://langchain-ai.github.io/langgraph/concepts/persistence/)
- [OSSA agent.schema.json](../../agent.schema.json)
