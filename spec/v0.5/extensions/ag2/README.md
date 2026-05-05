# OSSA AG2 (AutoGen) Extension

Maps OSSA agent manifests to [Microsoft AG2 (AutoGen)](https://ag2.ai/) multi-agent conversations, group chats, nested chats, and swarm topologies.

## Schema

`ag2.schema.json` — validates the `ag2` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `enabled` | Activate AG2 integration |
| `agent_type` | `conversable`, `assistant`, `user_proxy`, `group_chat_manager` |
| `conversation_config` | Max rounds, termination conditions, human input mode |
| `group_chat` | Speaker selection, allowed transitions, topology |
| `code_execution` | Docker sandbox config, allowed packages, timeout |
| `nested_chats` | Sub-conversation triggers and recipient sequences |
| `swarm` | Hand-off conditions and routing between swarm agents |

## Example

```yaml
ag2:
  enabled: true
  agent_type: assistant
  conversation_config:
    max_consecutive_auto_reply: 10
    human_input_mode: NEVER
  code_execution:
    use_docker: true
    timeout: 60
```

## References

- [AG2 docs](https://ag2.ai/docs)
- [OSSA agent.schema.json](../../agent.schema.json)
