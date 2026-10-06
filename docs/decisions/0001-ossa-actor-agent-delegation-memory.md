# 0001 — OSSA v0.6: Actor, Agent, Delegation, and Memory

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-06-03 |
| Scope | `spec/v0.6/` schemas, CLI, SDK, registry API, ContractPlane/Cedar bindings, Drupal runtime |
| Referenced by | `spec/v0.6/actor.schema.json`, `agent.schema.json`, `delegation.schema.json`, `memory.schema.json`, `common/*.schema.json` |

## Decision

OSSA v0.6 separates four concerns that earlier versions conflated under "agent":
**identity** (Actor), **autonomy** (Agent), **authority** (Delegation), and **state** (Memory).

Do **not** replace "subagent" with "actor." Replace "subagent" with **"delegated agent"** when the
child is autonomous. "Actor" is the broader identity primitive. A delegated agent is simultaneously
an Agent, an Actor, and the `to_actor` of a Delegation. `subagent` is deprecated as an identity
type and survives only as documentation shorthand.

| Term | Definition | Owns | Does NOT own |
|---|---|---|---|
| **Actor** | Any identity-bearing principal capable of action: agent, tool, service, human, workflow, runtime. | Identity, authority, permissions, audit identity | Reasoning, autonomy |
| **Agent** | A specialized Actor that can reason, plan, and call tools. | Task execution, tool use, memory proposal | Identity primacy (that is the Actor), memory approval |
| **Delegation** | A governed, explicit, auditable handoff of authority from one Actor to another. Replaces implicit subagent spawning. | Authority transfer, scope, constraints (TTL), audit chain | The delegate's identity |
| **Memory** | Organization-owned contextual state. | Durable knowledge, provenance, approval state | Provider-owned session context |

Language rule: **"an agent delegates to an actor."** `to_actor` may be an agent, tool, service,
human, workflow, or runtime.

## Identity model

`canonical_identity_key` is the **single authoritative handle**, generated from
`namespace` + `uuid`:

```text
<scheme>://{namespace}/{uuid}    scheme ∈ actor | agent | delegation | memory
```

It is the ONLY value that may be used as a primary key in contracts, policy, and audit
(`common/identity.schema.json`). All names, GAIDs/DIDs, Drupal machine names, and marketplace slugs
are **aliases only** (`common/aliases.schema.json`) — non-authoritative handles that resolve to the
canonical key. `displayName` is never identity. This is what prevents operational references from
breaking when a product-facing name changes (the v0.5 failure that motivated this ADR).

## Agent extends Actor by composition-by-reference

An Agent carries its own `agent://` identity **and** an `actor_ref` pointing to its `actor://`
identity. It does **not** inherit the Actor schema via `allOf`.

Rationale: inheritance couples the Agent contract to every future Actor field and makes the two
lifecycles inseparable. Reference keeps Actor (identity/authority) and Agent (reasoning/execution)
independently versionable, lets one Actor back multiple agent manifests over time, and keeps policy
evaluation anchored on the Actor while capability declaration lives on the Agent.

## Delegation replaces implicit subagent spawning

A Delegation records `from_actor` → `to_actor` with:

- **scope** — `tools`, `memory_domains`, `max_tier` (separation-of-duties tier T1–T4)
- **constraints** — `expires_at` (TTL), `human_approval_required`
- **provenance** — `trace_id`, `delegation_id`, `produced_by`, `created_at`
  (`common/provenance.schema.json`)

No runtime may spawn a child principal without a Delegation. Expired or revoked delegations fail
closed.

## Memory is organization-owned; approval is human-only

An Actor (often an Agent) **proposes** memory (`proposed_by` accepts `actor://` or `agent://`).
**Approval is reserved for a human Actor**: `approved_by` accepts `actor://` only, and the schema
conditionally requires it once `status` is `approved` or `published`.

Lifecycle (`status`):

```text
proposed → approved → published
         ↘ rejected | expired | contradicted
```

Memory carries provenance linking it to the trace and the Delegation under whose authority it was
produced, so audit can reconstruct who acted, under whose authority, and in what run.

## Consequences

- Every v0.6 object requires `namespace`, `uuid`, `canonical_identity_key`; resolvers accept
  aliases but always return the canonical key.
- No schema, CLI, API, or entity surface may use the token `subagent`; the relationship is a
  Delegation whose `to_actor` is an agent.
- Migration from v0.5: mint UUIDs for existing principals, move `metadata.name` values into
  aliases, and express parent/child agent relationships as Delegation records.
- Cedar/ContractPlane policies and audit logs reference canonical keys, never labels.

## Summary

> Actors act. Agents reason and act. Delegations authorize action. Memory preserves what was
> learned. Provenance proves who did it, under whose authority.
