# OSSA Drupal Extension

Maps OSSA manifests to [Drupal](https://drupal.org)'s `ai_agents` module, Tool API, and ECA (Event-Condition-Action) event system.

## Schema

`drupal.schema.json` — validates the `drupal` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `ai_agent_plugin` | Machine name of the Drupal `ai_agents` plugin |
| `tool_plugins` | Array of Drupal Tool API plugin IDs this agent exposes |
| `eca_events` | ECA event IDs the agent listens to or triggers |
| `entity_type` | Drupal entity type the agent operates on (optional) |
| `permissions` | Required Drupal permissions for the agent to run |
| `config_entity` | `ossa_agent` config entity ID in Drupal |

## Example

```yaml
drupal:
  ai_agent_plugin: api_normalization_agent
  tool_plugins:
    - api_normalization_fetch
    - api_normalization_transform
  eca_events:
    - api_normalization.response_received
  config_entity: agent.api_normalization
  permissions:
    - administer api normalization
```

## References

- [drupal/ai module](https://www.drupal.org/project/ai)
- [drupal/eca module](https://www.drupal.org/project/eca)
- [OSSA agent.schema.json](../../agent.schema.json)
