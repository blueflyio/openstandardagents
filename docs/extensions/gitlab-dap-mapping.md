# GitLab DAP Telemetry to OSSA Activity Stream Mapping

This specification documents how Open Standard Agents (OSSA) executing internal platform or workflow operations map their telemetry signals to the GitLab Duo Agentic Platform (DAP) instrumentation requirements.

## 1. Extension Schema

The mapping properties are formally defined in the OSSA JSON schema extension:`spec/schema/extensions/gitlab-dap-telemetry.extension.schema.json`.

When the `gitlab-dap-telemetry` extension is enabled (`enabled: true`), OSSA platforms must format payloads via the `activity-stream` using the following context properties.

## 2. Standard Context Projection

All outgoing events from the OSSA orchestrator must project standard context alongside the `classification: duo` specifier. 

| OSSA Runtime Value | DAP Standard Context Field | Description |
|--------------------|----------------------------|-------------|
| `identity.user_id` | `user` | The underlying human triggering the pipeline. |
| `metadata.project` | `project` | The git repository or project the workflow runs against. |
| `metadata.namespace`| `namespace` | The root grouping namespace (top-level scope). |
| `llm_config.provider` | `model_provider` | AI model provider. |
| `llm_config.engine` | `model_engine` | Model family layer. |
| `llm_config.model` | `model_name` | Strict model identifier. |

## 3. AI Context Projection

The `ai_context` encapsulates granular runtime performance, flow, and token state.

| OSSA Metric / State | DAP AI Context Field |
| --- | --- |
| `metadata.session_id` | `session_id` |
| `execution_semantics.flow`| `flow_type` (chat, software_development, code_review) |
| `identity.agent_id` | `agent_name` |
| `metadata.kind` | `agent_type` |
| `metadata.version` | `flow_version` |
| `tokens.input` | `input_tokens` |
| `tokens.output` | `output_tokens` |
| `tokens.total` | `total_tokens` |
| `cache.ephemeral_5m` | `ephemeral_5m_input_tokens` |
| `cache.ephemeral_1h` | `ephemeral_1h_input_tokens` |
| `cache.hits` | `cache_read` |

## 4. Lifecycle Event Translation

Any OSSA Activity Stream lifecycle state changes triggered by agents in an active DAG are emitted as valid DAP workflow identifiers:

- `receive_start_duo_workflow`
- `request_duo_workflow`
- `request_duo_workflow_success`
- `request_duo_workflow_failure`
- `pause_duo_workflow`
- `resume_duo_workflow`
- `duo_workflow_tool_success`
- `duo_workflow_tool_failure`
- `cleanup_stuck_agent_platform_session`
- `token_usage_duo_workflow`

By complying with this extension, OSSA guarantees end-to-end auditability and downstream processing in the internal GitLab event analytics pipeline.
