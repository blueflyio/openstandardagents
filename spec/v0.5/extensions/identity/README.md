# OSSA Identity Extension

W3C DID Core-compliant identity documents for OSSA agents. Provides decentralized identity binding so agents can be cryptographically verified across platforms.

## Schema

`identity.schema.json` — validates the `identity` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `@context` | W3C DID context URI(s) |
| `id` | DID URI (e.g. `did:web:agent.example.com`) |
| `verificationMethod` | Public key descriptors for signature verification |
| `authentication` | Methods usable for authentication challenges |
| `assertionMethod` | Methods usable for issuing verifiable credentials |
| `service` | Service endpoints (AgentCard, DUADP registry, etc.) |

## DID methods supported

| Method | Use case |
|---|---|
| `did:web` | Web-hosted agents with domain ownership |
| `did:key` | Ephemeral or self-sovereign agents |
| `did:peer` | Peer-to-peer agent communication |

## Example

```yaml
identity:
  "@context":
    - https://www.w3.org/ns/did/v1
  id: "did:web:agents.example.com:my-agent"
  verificationMethod:
    - id: "did:web:agents.example.com:my-agent#key-1"
      type: Ed25519VerificationKey2020
      controller: "did:web:agents.example.com:my-agent"
      publicKeyMultibase: "z6Mk..."
  service:
    - id: "#agent-card"
      type: AgentCard
      serviceEndpoint: "https://agents.example.com/my-agent/card"
```

## References

- [W3C DID Core](https://www.w3.org/TR/did-core/)
- [DUADP discovery protocol](https://duadp.org)
- [OSSA agent.schema.json](../../agent.schema.json)
