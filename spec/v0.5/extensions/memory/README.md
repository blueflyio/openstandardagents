# OSSA Memory Extension

Agent memory file management for IDE/CLI tools (Claude Code, Cursor, Windsurf). Manages CLAUDE.md hierarchy, rules extraction, conditional loading, and auto-memory.

## Schema

`memory.schema.json` — validates the `memory` block in an OSSA manifest. References `MemoryManagement` definition from the core `agent.schema.json`.

## Key capabilities

| Capability | Description |
|---|---|
| CLAUDE.md hierarchy | Project → user → global rules cascade |
| Rules extraction | Pull structured rules from markdown files |
| Conditional loading | Load context only when relevant patterns match |
| Auto-memory | Persist discovered facts across sessions |
| Session continuity | Restore working state on reconnect |

## Key fields

| Field | Description |
|---|---|
| `claude_md_path` | Path to CLAUDE.md (project-level override) |
| `auto_memory_enabled` | Persist facts to `cc.drupl.ai` or local store |
| `conditional_patterns` | Regex patterns that gate context loading |
| `max_context_tokens` | Hard cap on memory injection per session |
| `retention_policy` | `session`, `project`, `permanent` |

## Example

```yaml
memory:
  claude_md_path: ./CLAUDE.md
  auto_memory_enabled: true
  retention_policy: project
  max_context_tokens: 8192
  conditional_patterns:
    - pattern: "drupal"
      load: ["drupal-standards.md"]
```

## References

- [OSSA agent.schema.json](../../agent.schema.json)
- [cc.drupl.ai contextual memory](https://cc.drupl.ai)
