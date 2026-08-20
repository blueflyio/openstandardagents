# Platform Capability Ownership Matrix

This document defines the definitive migration strategy for Bluefly's agent ecosystem, organized by core capabilities. It forces every capability to justify its existence, quantify its footprint, and define its exit criterion.

---

## 1. Policy & Evaluation

- **Upstream Owner**: AWS Cedar (via `compliance-engine` and `cedar-policies`)
- **Bluefly Adapter**: OSSA (`openstandardagents`)
- **Semantic Authority**: `AGENTS.md` semantics and Bluefly governance
- **Ownership Result**: **PARTIAL** (Upstream replaces runtime, adapter remains)

### Legitimate Bluefly Ownership
*Why does Bluefly legitimately own this adapter?*
Upstream policy engines (Cedar, OPA) evaluate structured data but have no semantic understanding of `AGENTS.md`, Git repository structures, or Bluefly's engineering receipt formats. Bluefly legitimately owns the domain translation of local repository context into structured evidence.

### Payoff Quantification
- **Current LOC**: 33,256 (*Status: Measured via `wc`*)
- **Target LOC**: ~4,500 (*Status: Estimated architectural projection*)
- **Runtime Processes Eliminated**: 1 (*Status: Estimated architectural projection*)

### Migration Strategy
- **Missing Upstream Capability**: Native filesystem/Git traversal and evidence normalization.
- **Where the Adapter Lives**: `openstandardagents/packages/validator`
- **Exit Criterion**: Remove the OSSA adapter if Cedar or OPA gains native repository ingestion and evidence collection capabilities.

---

## 2. Discovery & Identity

- **Upstream Owner**: Model Context Protocol (MCP) (via `agent-protocol`)
- **Bluefly Adapter**: DUADP (`duadp`)
- **Semantic Authority**: Drupal identity and Organization identity model
- **Ownership Result**: **PARTIAL**

### Legitimate Bluefly Ownership
*Why does Bluefly legitimately own this adapter?*
MCP provides excellent tool and protocol discovery, but lacks enterprise `did:web` identity federation and Drupal-specific ecosystem bindings. Bluefly legitimately owns the organizational identity topology and its mapping to MCP.

### Payoff Quantification
- **Current LOC**: ~15,000 (*Status: Estimated architectural projection*)
- **Target LOC**: ~3,000 (*Status: Estimated architectural projection*)
- **Runtime Processes Eliminated**: 1 (*Status: Estimated architectural projection*)

### Migration Strategy
- **Missing Upstream Capability**: Federated DID identity attestation and native Drupal module mapping.
- **Where the Adapter Lives**: `duadp_client` (Drupal) and `duadp` (identity resolver bindings).
- **Exit Criterion**: Remove DUADP custom bindings if the MCP standard formally adopts DID federation and standardizes identity attestation.

---

## 3. Runtime & Orchestration

- **Upstream Owner**: Gas City / Docker / K8s
- **Bluefly Adapter**: Custom module bindings (e.g., `ai_agents_client`, `gastown-gateway`)
- **Semantic Authority**: AMCS semantics and Drupal product semantics
- **Ownership Result**: **PARTIAL**

### Legitimate Bluefly Ownership
*Why does Bluefly legitimately own this adapter?*
Upstream handles raw container orchestration, but Bluefly legitimately owns the application-specific workflow triggers (ECA/FlowDrop) and Drupal state bindings that initiate execution.

### Payoff Quantification
- **Current LOC**: ~20,000 (*Status: Estimated architectural projection*)
- **Target LOC**: ~5,000 (*Status: Estimated architectural projection*)

### Migration Strategy
- **Missing Upstream Capability**: Drupal-native agent lifecycle triggers and state bridging.
- **Where the Adapter Lives**: `ai_agents_client` and `gastown-gateway`.
- **Exit Criterion**: Deprecate `gastown-gateway` when Gas Town publishes a standard HTTP API. Deprecate `ai_agents_client` polling logic if Drupal gains native OSSA bindings.

---

## 4. Deployment

- **Upstream Owner**: GitLab CI (`gitlab_components`) & Terraform (`iac`)
- **Bluefly Adapter**: None
- **Semantic Authority**: Bluefly Infrastructure Topology (IaC)
- **Ownership Result**: **FULL** (Upstream replaces everything)

### Legitimate Bluefly Ownership
*Why does Bluefly legitimately own this adapter?*
N/A. Bluefly legitimately owns the IaC *configuration/topology*, not the deployment logic itself.

### Payoff Quantification
- **Current LOC**: ~8,000 (*Status: Estimated architectural projection*)
- **Target LOC**: 0 (*Status: Estimated architectural projection*)
- **Repositories Eliminated**: 1 (`ossa-deploy`) (*Status: Estimated architectural projection*)

### Migration Strategy
- **Missing Upstream Capability**: None. Upstream natively handles CI/CD and provisioning.
- **Where the Adapter Lives**: Archived.
- **Exit Criterion**: N/A.

---

## 5. Documentation & Registries

- **Upstream Owner**: GitLab Wiki (for Human Docs) & Static CDN (for Registries)
- **Bluefly Adapter**: Schema Registry generation
- **Semantic Authority**: `BluTown-Docs` (Docs) and Protocol Definitions (Registries)
- **Ownership Result**: **PARTIAL**

### Legitimate Bluefly Ownership
*Why does Bluefly legitimately own this adapter?*
GitLab Wiki serves all human documentation natively. However, JSON/YAML schemas require unauthenticated, raw URI endpoints (e.g., `https://openstandardagents.org/schema/v1/governance.yaml`) for `$schema` resolution by external tools. Bluefly legitimately owns the routing layer that serves these schemas.

### Payoff Quantification
- **Current LOC**: ~6,000 (*Status: Estimated architectural projection*)
- **Target LOC**: ~500 (*Status: Estimated architectural projection*)
- **Runtime Processes Eliminated**: 2 (*Status: Estimated architectural projection*)

### Migration Strategy
- **Missing Upstream Capability**: GitLab Wiki cannot gracefully serve raw, unauthenticated `application/json` or `text/yaml` schema files for machine consumption.
- **Where the Adapter Lives**: `openstandardagents.org` and `duadp.org` (stripped of marketing and SSR, running as pure static file servers).
- **Exit Criterion**: Decommission `.org` registries if GitLab introduces native Schema Registry hosting with raw, public URIs.

---

### Review Required
> [!IMPORTANT]
> The Matrix is now organized by Capability Ownership, explicitly defining what is owned by upstream, what thin adapter Bluefly retains, and **why Bluefly legitimately owns it**. 
> 
> All quantitative metrics include their evidence status, capabilities are explicitly rated (FULL/PARTIAL/NONE), and every retained adapter has a concrete Exit Criterion.
> 
> Can I proceed with executing Phase 1 (Policy Migration to Cedar) based on this durable architectural authority?
