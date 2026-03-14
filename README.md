# ContractPlane Foundations on OSSA

> **Development happens on [GitLab](https://gitlab.com/blueflyio/ossa/openstandardagents).**
> [Source](https://gitlab.com/blueflyio/ossa/openstandardagents) | [Issues](https://gitlab.com/blueflyio/ossa/openstandardagents/-/issues) | [npm](https://www.npmjs.com/package/@bluefly/openstandardagents)

This repository currently ships the OSSA package and CLI, plus the first machine-readable ContractPlane foundation artifacts.

ContractPlane is not another agent framework. It is the control fabric for governable autonomous systems:

- portable agent identity
- manifests as enforceable contracts
- federated discovery
- policy as executable software
- bounded delegation
- immutable evidence
- trust posture
- survivable local and central operation

OSSA and DUADP are the open layers that make that possible:

- **OSSA** is the neutral contract and schema layer.
- **DUADP** is the discovery and protocol layer.
- **ContractPlane** is the commercial control plane, trust, governance, and evidence layer.

## What ContractPlane Is

ContractPlane is the product layer that sits above heterogeneous runtimes and below operational trust decisions.

It is responsible for:

- validating manifests as contracts
- resolving which providers and protocol surfaces are allowed in a deployment profile
- enforcing compatibility policy before promotion
- requiring immutable trace evidence for critical workflows
- coordinating trust, policy, discovery, and release decisions across local and central operation

This repository is not yet a complete ContractPlane runtime. Today it is the OSSA implementation repo plus the initial ContractPlane control-plane model that the rest of the product can build against.

## What It Does Today

Today, this repository actually provides:

- the published `@bluefly/openstandardagents` package and `ossa` CLI
- versioned OSSA schemas under `spec/`
- manifest validation, migration, generation, and release tooling
- an MCP server in `src/mcp-server/` for manifest lifecycle operations
- OpenAPI contract and extension validation
- runtime export adapters for multiple platforms and runtimes
- trust verification primitives in `src/services/trust/`
- governance provider client integration in `src/services/governance-client.service.ts`
- agent mesh, registry, and observability building blocks in `src/mesh/`, `src/services/registry/`, and `src/observability/`
- release automation assets under `.gitlab/release-automation/`
- the initial ContractPlane foundation artifacts under `contractplane/`

In other words: the repo already contains real contract, validation, trust, discovery-adjacent, and release surfaces. What it has lacked is a canonical control-plane layer that makes provider ownership, compatibility, evidence, and release gates explicit and machine-readable.

## What It Is Intended To Become

Near term, this repository should become the authoritative foundation for ContractPlane control data and validation:

- provider ownership registry
- deployment compatibility profiles
- trace and evidence envelope schemas
- release promotion evidence requirements
- portable policy packs and gates
- contract-plane validation that can run in CI and local development

Long term, ContractPlane becomes the governable control plane for autonomous systems that can be delivered as:

- SaaS
- sovereign managed deployment
- private or self-hosted deployment

That means the repo needs to support a product model where the control plane can operate centrally, partially disconnected, or fully local while still enforcing the same contract, policy, and evidence rules.

## Core Architecture Layers

```text
+--------------------------------------------------------------+
| ContractPlane                                                |
| commercial control plane, trust, policy, evidence, release   |
+--------------------------------------------------------------+
| DUADP                                                        |
| discovery, routing, registry federation, DID/protocol glue   |
+--------------------------------------------------------------+
| OSSA                                                         |
| manifests, schemas, OpenAPI extensions, validation, exports  |
+--------------------------------------------------------------+
| Heterogeneous runtimes                                       |
| Kubernetes, agent-mesh, Claude, OpenAI, LangChain, Drupal    |
+--------------------------------------------------------------+
```

Layer responsibilities:

- **OSSA** defines the contract shape, validation rules, and integration surfaces.
- **DUADP** handles discovery and protocol-level federation.
- **ContractPlane** decides whether a contract is trustworthy, compatible, promotable, and sufficiently evidenced.
- **Runtimes** execute the workload.

## Current Capabilities In The Repo

Current reality in this codebase:

- **Contract and schema layer**
  - `spec/` contains versioned OSSA schemas and extensions.
  - `openapi/` contains first-party API contracts and OSSA OpenAPI extensions.
- **Entrypoints**
  - `bin/ossa` for CLI usage
  - `src/index.ts` for programmatic use
  - `src/mcp-server/index.ts` for MCP-based manifest operations
- **Trust and governance**
  - `src/services/trust/trust.service.ts` verifies signatures and DID-backed trust material
  - `src/services/governance-client.service.ts` integrates with `compliance-engine`
  - `src/services/governance/cedar-validator.service.ts` validates embedded Cedar policies
- **Discovery and runtime-adjacent surfaces**
  - `src/mesh/` implements discovery, routing, transports, and agent graph primitives
  - `src/services/registry/registry.service.ts` handles publish/search/install flows
  - `src/observability/` exposes metrics and health instrumentation
- **Release and delivery surfaces**
  - `.gitlab/` contains release automation, agent configs, flows, and CI components
  - examples and templates already reference `agent-mesh`, `agent-protocol`, `agent-tracer`, `workflow-engine`, and `compliance-engine`
- **ContractPlane foundation added here**
  - `contractplane/providers/providers.yaml`
  - `contractplane/compatibility/matrix.yaml`
  - `contractplane/trace/envelope/*.schema.json`
  - `contractplane/policy/release-gates/*.yaml`
  - `src/tools/validation/validate-contractplane.ts`

## Planned Control-Plane Primitives

These are the primitives ContractPlane needs, and this repo now starts defining them explicitly:

- canonical provider registry with machine-readable ownership
- compatibility profiles for cloud, sovereign managed, and private deployments
- append-only trace and evidence envelope schemas
- workflow-to-evidence mappings for critical control-plane actions
- release promotion policy and trace coverage gates
- policy-pack structure that can map cleanly to Cedar or equivalent policy engines
- CI-validatable artifacts for contract, evidence, and promotion readiness

## How It Relates To OSSA And DUADP

The separation is intentional and should remain strict:

- **Bluefly.io** is the company and operator.
- **OSSA** is the open standard and contract format.
- **DUADP** is the discovery and protocol layer.
- **ContractPlane** is the product layer that commercializes trust, policy, compatibility, evidence, and promotion control.

This repo still ships OSSA directly because that is the contract source of truth. ContractPlane lives here today as a foundational layer because it depends on those contracts. That is different from collapsing the layers together. The code and artifacts should make the separation more explicit over time, not less.

## Deployment Model

### Cloud

Managed ContractPlane with GitLab as change authority, Oracle as production authority, and centrally managed compatibility, trace, and release policies.

### Sovereign Managed

Managed deployment in a customer-controlled environment with ContractPlane policies and evidence requirements preserved, but runtime placement and operational boundaries controlled by the customer.

### Private or Self-Hosted

Fully customer-operated deployment where the same contract, evidence, and compatibility model can run locally without requiring continuous central connectivity.

## Developer Workflow

1. Work from the active `release/v*.x` branch using a worktree-safe feature branch.
2. Treat OSSA schemas and OpenAPI contracts as the source contract surface.
3. Update machine-readable ContractPlane artifacts in `contractplane/` when ownership, compatibility, trace, or release behavior changes.
4. Run the validation gates:
   - `npm run validate:contractplane`
   - `npm run validate:openapi:ossa`
   - `npm run typecheck`
   - `npm run test:unit`
5. Push the feature branch and open the MR from GitLab.

## Current Status / Roadmap

### Current Reality

- OSSA package, CLI, MCP server, schema validation, trust verification, and platform adapters are real.
- Governance integration points to `compliance-engine` are real.
- Mesh, registry, observability, and release automation assets are real.
- ContractPlane provider ownership, compatibility, trace, and release gate artifacts now exist in machine-readable form.

### Near-Term Build Targets

- connect release and promotion flows to emitted trace evidence
- map policy packs cleanly onto Cedar-compatible execution
- harden compatibility profiles against actual provider version inputs
- require ContractPlane validation in CI for release candidates
- expand provider registry coverage beyond the initial core providers

### Long-Term Vision

- operate as the control plane for governable autonomous systems across cloud, sovereign managed, and private deployment models
- unify contract validation, provider compatibility, trust posture, and immutable evidence into a promotion-ready system of record
- provide a sellable product layer above open OSSA and DUADP foundations without vendor-locking the contract or discovery layers

## Contributing / Engineering Standards

Engineering expectations for this repository:

- keep OSSA, DUADP, and ContractPlane responsibilities separate
- prefer typed config, JSON Schema, OpenAPI, and machine-readable ownership metadata
- treat trace evidence as first-class control-plane infrastructure
- encode policy in executable or machine-readable form, not prose-only guidance
- reuse existing platform components instead of cloning behavior into this repo
- design for CI/CD, provenance, reproducibility, and enterprise auditability
- avoid broad renames unless they solve a real semantic, legal, or operational problem

If you are changing provider ownership, compatibility rules, trace requirements, or release gates, the change is incomplete unless the matching ContractPlane artifacts are updated and validation still passes.
