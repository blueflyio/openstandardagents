# OSSA Governance Extension

Implementation-agnostic governance configuration for agent authorization, quality gates, and compliance. Any governance provider (Cedar, OPA, custom) can consume this extension.

## Schema

`governance.schema.json` — validates the `governance` block in an OSSA manifest.

## Key sections

### Authorization

| Field | Description |
|---|---|
| `clearance_level` | 0 (public) → 5 (system) access level |
| `tool_permissions` | Per-tool risk classification and approval requirements |
| `policy_references` | External policy IDs (Cedar, OPA, or custom) |

### Quality requirements

| Field | Description |
|---|---|
| `confidence_threshold` | Min confidence score before action (0–100). Prod: 90–95 |
| `test_coverage_threshold` | Min test coverage % |
| `security_score_threshold` | Min security scan score |
| `max_vulnerability_count` | Max allowed CVEs (prod should be 0) |

### Compliance

| Field | Description |
|---|---|
| `frameworks` | `SOC2`, `HIPAA`, `GDPR`, `PCI-DSS` |
| `data_classification` | `public` → `restricted` |
| `audit_logging_required` | Forces audit trail for all agent actions |

## Example

```yaml
governance:
  authorization:
    clearance_level: 2
    tool_permissions:
      - tool: gitlab_api
        risk_level: medium
      - tool: llm_inference
        risk_level: low
    policy_references:
      - agent-tool-001
  quality_requirements:
    confidence_threshold: 85
    max_vulnerability_count: 0
  compliance:
    frameworks: [SOC2]
    data_classification: internal
    audit_logging_required: true
```

## References

- [Cedar policy language](https://cedarpolicy.com)
- [OSSA agent.schema.json](../../agent.schema.json)
