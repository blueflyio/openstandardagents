# OSSA Capability Identity Specification v1.0

**Status:** Draft — normative text in progress  
**Working reference:** `openstandardagents/docs/specs/ossa-capability-identity-v1.0.md`  
**Implements:** OSSA v1.0 Ability Domain  
**Depends on:** `docs/ossa-v1.0.md` (root ontology)

---

## 1. Terminology

**capability_definition_hash** — The immutable, content-addressed identifier derived from a `CapabilityDefinitionHashInput`. Root cryptographic primitive of the authorization chain.

**CapabilityDefinitionHashInput** — The explicit, bounded type whose serialization is the input to the hash function. Nothing outside this type participates in the hash.

**capability_set_hash** — Content-addressed identifier for a frozen capability set: `sha256(JCS({ capability_definition_hashes: sorted(capability_definition_hash[]) }))`.

**capability_id** — Stable logical slug. NOT a hash. Stable across systems, versions, and implementations. Excluded from all hashes.

**SEQUENCE** — Ordered collection where `[A, B] ≠ [B, A]`. Position is semantically meaningful.

**SET** — Unordered collection where `[A, B] = [B, A]`. Only membership matters.

**UNCLASSIFIED** — A first-class classification state. The SET vs SEQUENCE semantics of this field have not been ratified. Default: SEQUENCE (preserve declared order, do not normalize, do not deduplicate).

OSSA collection classification is three-state:

| State | Semantics | Normalization |
|---|---|---|
| `SET` | `[A,B] = [B,A]` — only membership matters | Sort + deduplicate before canonicalization |
| `SEQUENCE` | `[A,B] ≠ [B,A]` — position is semantically meaningful | Preserve declared order; copy as-is |
| `UNCLASSIFIED` | Classification not yet ratified | Treat as SEQUENCE until ratified |

**Conservative rule:** If order might carry meaning, do NOT classify as SET. Replay systems fail when information is discarded, not when information is preserved. RFC 8785 encodes this same principle: object member ordering is canonicalized, but array order is preserved exactly as supplied.

A field classified as UNCLASSIFIED defaults to SEQUENCE behavior until explicitly ratified. Ratification requires a versioned standards change. SEQUENCE → SET relaxation is survivable (canonical ordering can be imposed at the declaration layer). SET → SEQUENCE discovery requires hash re-derivation across all historical records — the asymmetric failure modes justify the conservative default.

---

## 2. CapabilityDeclaration

A `CapabilityDeclaration` is the manifest entry describing a capability an actor provides.

```
CapabilityDeclaration {
  capability_id:      string                        -- stable family handle
  capability_version: string                        -- semver
  hash_input:         CapabilityDefinitionHashInput -- FIRST-CLASS: the exact object being hashed
  metadata?:          CapabilityMetadata
}
```

`hash_input` is a first-class field, not a compiler-derived subset. Every implementation sees the exact object entering canonicalization. Drift is eliminated structurally.

### CapabilityMetadata (excluded from all hashes)

```
CapabilityMetadata {
  outcome_description:  string | null
  display_name?:        string
  tags?:                string[]
  documentation_url?:   string
  published_at?:        string          -- RFC 3339
  superseded_by?:       string          -- capability_id
  registry_authority?:  string          -- GAID of issuing registry
}
```

---

## 3. CapabilityDefinitionHashInput

The explicit input boundary. Sole parameter of `computeCapabilityDefinitionHash`. The type system enforces participation — nothing outside this type can enter the hash.

```
CapabilityDefinitionHashInput {
  capability_schema_version: string          -- OSSA_CAPABILITY_SCHEMA_VERSION constant
  outcome:                   OutcomeContract
  requirements:              RequirementGraph
  governance:                GovernanceContract
}
```

### 3.1 capability_schema_version

Versioned constant identifying the OSSA standards version under which this hash was derived.

**Current value (LOCKED):** `'ossa.v1.0'`

Provides explicit standards invalidation: if the OSSA standard advances (new field participation, changed normalization rules, changed algorithm), the constant changes and all prior hashes are non-conformant without inspecting structural field changes.

Without this field, implementations cannot distinguish structural invalidation (field value changed) from standards invalidation (the rules changed).

### 3.2 OutcomeContract

Identity-bearing portion of an outcome. `outcome_description` is metadata and is excluded.

```
OutcomeContract {
  outcome_id:             string    -- stable outcome handle
  outcome_version:        string    -- semver
  outcome_postconditions: string[]  -- UNCLASSIFIED: SEQUENCE default
}
```

**`outcome_postconditions` — UNCLASSIFIED (P0)**

Default: SEQUENCE. Order preserved. No deduplication. No sorting.

Rationale: postconditions may encode causal milestones (`content_review_completed` must precede `publication_authorized`). SET semantics collapse `[A,B]` and `[B,A]` to the same hash, producing authorization-lineage collisions between structurally distinct capabilities.

Migration risk:
- SEQUENCE → SET: re-derive all historical hashes (correctness risk, unrecoverable from hashes alone)
- SET → SEQUENCE: false distinctions, recoverable by imposing canonical ordering at the declaration layer

**Conformance requirement:** MUST preserve declared order. MUST NOT deduplicate or sort until ratified as SET.

### 3.3 RequirementGraph

Graph of resources an actor consumes to produce an outcome.

```
RequirementGraph {
  skill_ids:  string[]  -- SET (LOCKED): deduplicated and sorted before hashing
  tool_ids:   string[]  -- SET (LOCKED): deduplicated and sorted before hashing
  policy_ids: string[]  -- SET (LOCKED): deduplicated and sorted before hashing
}
```

Normalization: `[...new Set(arr)].sort()` (lexicographic, ascending).

### 3.4 GovernanceContract

Authorization constraints that diverge between approval models.

```
GovernanceContract {
  approval_required: boolean  -- LOCKED: identity-bearing in OSSA v1.0
}
```

**Security requirement:** `approval_required: true` and `approval_required: false` MUST produce different hashes. Replay cannot distinguish human-approved from autonomous execution chains without this divergence. Non-repudiation depends on it.

**OPEN:** Additional governance fields (autonomy_level, risk_level, dual_control). Only `approval_required` is identity-bearing in OSSA v1.0.

---

## 4. CapabilityDefinitionHash

```
capability_definition_hash = Representation(sha256(JCS(wire_object(CapabilityDefinitionHashInput))))
```

Immutable replay artifact. Representation defined by Section 6.

**Digest algorithm (LOCKED):** SHA-256

**Representation (LOCKED):** `multibase(base32(multihash(sha256)))` — see Section 6. Current SDK outputs `hex(sha256)` placeholder; will be updated to the locked format.

---

## 5. Canonicalization Pipeline

```
CapabilityDefinitionHashInput
        |
[1] OSSA Normalization Profile   <-- OSSA owns: participation, set/sequence, Unicode policy
        |
[2] RFC 8785 JCS                 <-- RFC 8785 owns: JSON serialization, property ordering
        |
[3] SHA-256
        |
[4] Representation Profile       <-- OPEN
        |
capability_definition_hash
```

### Ownership boundary

| Layer | Owner | Scope |
|---|---|---|
| Field participation | OSSA | Which fields are in CapabilityDefinitionHashInput |
| Set/sequence semantics | OSSA | Which arrays are SET vs SEQUENCE |
| Normalization profile | OSSA | Dedup, sort, order rules per field |
| Unicode policy | OSSA | NFC or not — RFC 8785 does not define this |
| JSON canonicalization | RFC 8785 | Property ordering, number serialization, whitespace, UTF-8 |
| Digest | SHA-256 | Cryptographic hash |
| Representation | OPEN | Wire format, encoding, multihash |

### Step 1 — OSSA Normalization Profile

1. For each SET field: `[...new Set(arr)].sort()` (lexicographic)
2. For each SEQUENCE field: `[...arr]` (copy, preserve declared order)
3. Build wire object:
```json
{
  "capability_schema_version": "ossa.v1.0",
  "outcome_id":                "<outcome.outcome_id>",
  "outcome_version":           "<outcome.outcome_version>",
  "outcome_postconditions":    ["<as declared — SEQUENCE>"],
  "skill_ids":                 ["<sorted deduplicated — SET>"],
  "tool_ids":                  ["<sorted deduplicated — SET>"],
  "policy_ids":                ["<sorted deduplicated — SET>"],
  "approval_required":         false
}
```

`outcome_postconditions` normalization pending P0 ratification.

### Step 2 — RFC 8785 JCS

Provides: lexicographic property ordering (by Unicode code point), ECMAScript number serialization, whitespace elimination, UTF-8 output.

**RFC 8785 does NOT perform Unicode normalization.** Strings are serialized as supplied. The specification explicitly delegates Unicode normalization to the application layer.

**OSSA Unicode policy (OPEN / P2):** NFC normalization is under consideration. Until ratified: MUST NOT apply NFC. If ratified, NFC becomes part of Step 1.

Current reference implementation: `sortObj()` + `JSON.stringify()` — JCS-compatible approximation for OSSA's JSON subset of strings, booleans, and arrays. Does not implement full RFC 8785 number canonicalization for arbitrary numbers.

### Step 3 — SHA-256

Apply SHA-256 to the UTF-8 bytes of Step 2 output.

### Step 4 — Representation Profile

OPEN. See Section 6.

---

## 6. Representation Profile

**Status: LOCKED — `multibase(base32(multihash(sha256)))`**

### Rationale

The last step of the pipeline determines storage, federation, discovery, DUADP references, capability registries, and future algorithm migration. Algorithm agility is extremely difficult to retrofit once identifiers are in storage.

`sha256:<hex>` or plain hex provide no mechanical way to identify which algorithm produced a stored digest. Migration from SHA-256 to a future algorithm would require a new identifier namespace with no discrimination of existing values.

`multibase(base32(multihash(sha256)))` provides:
- **Algorithm agility:** the multihash prefix encodes the algorithm code and digest length; `sha256` → future `sha3` or `blake3` is a prefix change, not an identifier namespace change
- **Base encoding agility:** multibase prefix discriminates the encoding
- **Federation-safe:** DUADP and capability registries can index by the full representation or by the decoded digest bytes; the prefix provides the algorithm context

### Wire format

```
multibase_prefix + base32_lowercase(multihash_prefix + sha256_digest)
```

where:
- `multibase_prefix` = `b` (base32 lowercase, RFC 4648)
- `multihash_prefix` = `0x1220` (sha2-256 multicodec: `0x12` = sha2-256, `0x20` = 32-byte digest length)
- `sha256_digest` = 32 bytes from Step 3

Example: `b` + base32(`0x1220` + `<32 bytes>`)

### Total identifier length

`multihash_bytes` = 2 + 32 = 34 bytes. base32 of 34 bytes = ceil(34 × 8 / 5) = 56 characters. With the `'b'` multibase prefix: **57 characters total**.

### Implementation

No external packages required. The base32 alphabet (RFC 4648 lowercase, no padding) and multihash prefix are constants:

```
BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'
multihash_prefix_bytes = [0x12, 0x20]
multibase_prefix = 'b'
```

Encoding: standard 5-bit group packing over the 34-byte `multihash_bytes` array; no padding characters.

All `hex(sha256)` values produced by prior SDK versions are NOT conformant and must be re-derived.

---

## 7. Conformance Vectors

**Status: NOT YET AUTHORED — blocked by P0, P1**

Cross-language requirement: TypeScript, PHP, Go, Python, and Rust MUST produce identical `capability_definition_hash` for identical `CapabilityDefinitionHashInput`.

Planned vectors:
- `cv-001` Minimal: empty postconditions, default governance
- `cv-002` Governance divergence: `approval_required: true` vs `false`, same outcome+requirements — MUST produce different hashes
- `cv-003` Set normalization: duplicate/out-of-order `skill_ids` produce same hash
- `cv-004` Schema version: same fields under different `capability_schema_version` MUST produce different hashes
- `cv-005` Postconditions: `[A,B]` vs `[B,A]` — proves SEQUENCE or SET behavior post-ratification

---

## 8. Cross-Language Requirements

Implementations MUST:
1. Accept only `CapabilityDefinitionHashInput` as the hash function parameter
2. Apply OSSA Normalization Profile (Step 1) before RFC 8785
3. Apply RFC 8785 JCS (or a conformant approximation for the OSSA JSON subset)
4. Apply SHA-256
5. Match all conformance vectors in Section 7

Implementations MUST NOT:
- Include `outcome_description`, `capability_id`, or `capability_version` in the hash
- Apply NFC normalization until ratified (P2)
- Apply dedup or sort to `outcome_postconditions` until SET semantics are ratified (P0)

Reference implementation: `contractplane-sdk` (TypeScript), branch `feat/memory-evidence-events`.

---

## 9. Security Considerations

**Authorization-lineage collision:** `GovernanceContract` participates in `CapabilityDefinitionHashInput` because `approval_required: true` and `approval_required: false` must produce different hashes. Replay that cannot distinguish human-approved from autonomous chains cannot provide non-repudiation.

**Standards-version collision:** `capability_schema_version` ensures a hash under `ossa.v1.0` is mechanically distinct from a hash under any future OSSA version, even with identical field values.

**Replay determinism:** Any non-determinism in the pipeline breaks cross-system replay. Conformance vectors are the authoritative test.

**Algorithm agility:** Without a multihash prefix, migrating from SHA-256 requires a new identifier namespace with no mechanical discrimination of existing stored values. The proposed representation profile (`multibase(base32(multihash(sha256)))`) provides algorithm agility structurally.

**WorkflowInstance is not an Actor principal (CLOSED).** The invariant is `Actor = Principal`: an entity that can own authority, receive a DecisionArtifact, and hold an ExecutionLease. Leases, bindings, tasks, and workflows all generate evidence without necessarily being principals. A `WorkflowDefinition` is a template, not an actor. A `WorkflowInstance` is runtime orchestration state — it is the medium through which an actor (agent, service, or human) executes, not a principal in its own right. Ratified `ActorType` values: `human | agent | service | organization`.

---

## Open Items

| Item | Priority | Status |
|---|---|---|
| Representation Profile | — | LOCKED: `multibase(base32(multihash(sha256)))`. SDK to be updated. |
| Conformance Vector Suite v1 | P0 | NOT YET AUTHORED — `outcome_postconditions` classification blocks cv-005; cv-001–cv-004 can be authored now. |
| NFC Unicode normalization policy | P3 | OPEN — RFC 8785 does not perform NFC; OSSA must define explicitly. MUST NOT apply until ratified. |
| `GovernanceContract` additional fields | P4 | OPEN — only `approval_required` locked in v1.0. Enumeration is specification authoring work. |
| `outcome_postconditions` SET vs SEQUENCE | Future ratification | UNCLASSIFIED — current behavior stable (SEQUENCE, order preserved). Open question is future ratification, not current implementation. |
| `workflow_instance` as `ActorType` | CLOSED | `workflow_instance ∉ ActorType`; `Actor = Principal` invariant. RuntimeProcess, ExecutionLease, ExecutionBinding, DecisionArtifact, AuthorityContext, Receipt, LedgerEvent, HashChain all ∉ principal space. |
| Repr implementation in SDK | P1 | OPEN — update contractplane-sdk to output `multibase(base32(multihash(sha256)))` |
