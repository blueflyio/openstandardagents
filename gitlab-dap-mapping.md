# GitLab DAP to OSSA Mapping

This document describes how OSSA agents hosted on the Bluefly architecture map their internal `activity-stream` telemetry properties to the exact **GitLab Duo Agentic Platform (DAP)** payload envelope.

## Standard Context Mapping
To properly align with GitLab's observability architecture, OSSA agents inject context into the `gitlab_dap.standard_context` property:

| DAP Field | OSSA Source | Description |
| --------- | ----------- | ----------- |
| `user` | `agent_context.owner_id` | The GitLab user triggering the autonomous agent |
| `project` | `agent_context.workspace_id` | The target GitLab project ID |
| `namespace` | `agent_context.org_id` | Group or namespace constraint |
| `model_provider` | `llm.provider` | E.g., `anthropic`, `vertex` |
| `model_engine` | `llm.engine` | E.g., `claude`, `gemini` |
| `model_name` | `llm.model_name` | The literal model executing the workflow |

## AI Context Mapping
To track logical execution, the following AI context traces are pushed to DAP:

| DAP Field | OSSA Source |
| --------- | ----------- |
| `session_id` | `ossa.run_id` (Crucial for linking spans in GitLab Observability) |
| `flow_type` | Agent class (e.g., `git-healer`, `iac-auditor`) |
| `agent_name` | `metadata.name` from the OSSA manifest |
| `agent_type` | `metadata.labels.category`|
| `flow_version` | `metadata.version` |

## Token Efficiency Metrics 
All prompt cache hits and usage metrics must directly map to:
- `input_tokens`
- `output_tokens`
- `total_tokens`
- `ephemeral_5m_input_tokens` (For Anthropic Prompt Caching)
- `cache_read`

These properties are validated by `gitlab-dap-telemetry.extension.schema.json` and must be present on standard OSSA telemetry events for GitLab DAP ingestion engines to process the economics of the agent workflow.

## Developer Note
When building OSSA agents, verify your tracing implementations emit the `gitlab_dap` wrapper when your agent targets a GitLab event. Standalone agents can skip this context, but any agent executing inside the `<appDataDir>` workspaces must implement this trace envelope.
