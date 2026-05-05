# OSSA CrewAI Extension

Native integration with the CrewAI framework for role-based multi-agent collaboration with sequential and hierarchical processes.

## Schema

`crewai.schema.json` — validates the `crewai` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `enabled` | Enable/disable CrewAI integration |
| `crew` | Crew configuration: agents, tasks, process type |
| `agent` | Agent-specific config: role, goal, backstory, delegation |
| `task` | Task config: description, expected output, callback |
| `process` | Execution process: `sequential` or `hierarchical` |
| `manager_llm` | LLM config for hierarchical process manager |
| `memory` | Enable crew-level memory |
| `cache` | Cache tool results across tasks |
| `max_rpm` | Rate limit: max requests per minute |
| `verbose` | Logging verbosity: 0=silent, 1=normal, 2=debug |

## Process types

| Process | Description |
|---|---|
| `sequential` | Tasks execute in order, output feeds next task |
| `hierarchical` | Manager agent delegates and coordinates specialist agents |

## Agent configuration

An agent's persona is defined by three fields:

- **`role`** — job title or function (e.g., `"Senior Developer"`)
- **`goal`** — what the agent is trying to achieve
- **`backstory`** — context that shapes how the agent reasons

Set `allow_delegation: false` to prevent an agent from sub-delegating work to peers.

## Example

```yaml
crewai:
  process: hierarchical
  manager_llm:
    model: claude-opus-4-6
  memory: true
  cache: true
  max_rpm: 10
  crew:
    agents:
      - "@researcher"
      - "@writer"
    tasks:
      - id: research
        description: "Research the topic thoroughly"
        expected_output: "Comprehensive research notes"
        agent: "@researcher"
      - id: write
        description: "Write a report from the research"
        expected_output: "Polished markdown report"
        agent: "@writer"
        context: [research]
  agent:
    role: Research Analyst
    goal: Surface accurate, cited information
    backstory: Expert researcher with deep domain knowledge
    allow_delegation: false
    max_iter: 10
```

## References

- [CrewAI documentation](https://docs.crewai.com)
- [OSSA agent.schema.json](../../agent.schema.json)
