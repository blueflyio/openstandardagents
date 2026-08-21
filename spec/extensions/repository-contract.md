# OSSA Repository Contract Specification

**Status:** Proposed  
**Type:** OSSA Extension Spec (Repository Contract)  
**Target Version:** 0.6.x

## 1. Abstract
The Bluefly Repository Standard elevates `.agents/` from a simple directory of markdown files to a governed **Repository Contract** enforced by OpenStandardAgents (OSSA). 

The objective is to make every repository **self-describing**, **self-validating**, and **agent-safe**. OSSA acts as the Repository Operating System, managing repository state, contracts, capabilities, and health, rather than simply scaffolding folders.

## 2. Core Principle
A repository must answer these questions without reading any source code:
* What is this repository?
* Who owns it?
* What is authoritative?
* What can an agent modify?
* What is generated?
* What is runtime state?
* What is evidence?
* What is temporary?
* What is recovery?
* What is forbidden?

If these questions cannot be answered automatically, the repository contract is incomplete.

## 3. Directory Types (Classification)
Instead of arbitrary folders, every repository directory is strictly classified. **Unknown directories automatically fail validation.**

| Class | Examples | Description |
|---|---|---|
| **SOURCE** | `src/`, `packages/`, `web/`, `tests/`, `docs/` | Human-authored business logic. |
| **CONTRACT** | `.agents/`, `.github/`, `.ddev/` | Configuration, workflows, and rules. |
| **GENERATED** | `vendor/`, `node_modules/`, `coverage/`, `build/` | Machine-generated code/dependencies. |
| **RUNTIME** | `.ddev/db/`, docker volumes, `cache/` | Local execution state. |
| **RECOVERY** | `.operator-preserve`, `patches/`, `snapshots/` | Temporary agent/operator lifelines. |
| **UNKNOWN** | `.entire/`, `.kiro/`, `.proven/` | Fails OSSA validation immediately. |

## 4. Directory Metadata Schema
Every directory formally tracked by OSSA (especially CONTRACT and RECOVERY) possesses metadata answering:
- **owner**: (e.g., OSSA, Human, CI)
- **purpose**: (e.g., Recovery snapshots)
- **lifecycle**: (e.g., Temporary, Persistent)
- **generated**: (e.g., Automatically, Manually)
- **committed**: (e.g., Never, Always)
- **created_by**: (e.g., Blu, OSSA CLI)
- **consumed_by**: (e.g., Agents, BuildKit)
- **safe_to_delete**: (e.g., Only after archive receipt exists)

## 5. Repository Contract Structure
The `.agents/` directory is the interface to the contract.

### 5.1 Receipts (`.agents/RECEIPTS/`)
Repositories contain **engineering evidence**, not just code. Receipts are immutable and never become policy.
* `/deployment/`
* `/verification/`
* `/migration/
* `/audit/`
* `/release/`
* `/incident/`

### 5.2 Standards (`.agents/STANDARDS/`)
Conventions are not buried in `AGENTS.md`. Each standard is independently versioned.
* `repository.md`
* `deployment.md`
* `drupal.md`
* `testing.md`
* `security.md`
* `receipts.md`

### 5.3 Core Contract Components
* **Metadata**: `manifest.ossa.yaml`
* **Architecture**: `.agents/ARCHITECTURE.md`
* **Decisions**: `.agents/DECISIONS.md`
* **Context**: `.agents/CONTEXT.md`
* **Tasks**: `.agents/TASKS/`
* **Skills**: `.agents/skills/`
* **Prompts**: `.agents/PROMPTS/`

## 6. Repository Capabilities
Instead of auditing classes, OSSA audits repository capabilities. A capability declares:
* **Owner, Authority, Inputs, Outputs, Receipts, Validation**

**Standard Capabilities:**
Build, Deploy, Test, Release, Security, AI, Drupal, Infrastructure, Documentation, Recovery.

## 7. OSSA CLI Commands (Repository OS)

OSSA manages the state via strict CLI commands:
- `ossa init`: Creates a compliant repository.
- `ossa audit`: Produces a capability and health report.
- `ossa validate`: Validates the repository contract (fails on violations).
- `ossa repair`: Creates missing contract artifacts (never destroys source).
- `ossa receipt`: Creates standardized engineering receipts.
- `ossa doctor`: Explains why validation failed.

## 8. Health Report & Violations
Running `ossa audit` evaluates health:

```text
Repository Score:      85
Repository Contract:   PASS
Directory Contract:    PASS
Unknown Directories:   0
Policy Violations:     0
Recovery Artifacts:    1 (Warning)
Missing Receipts:      2 (Warning)
Undocumented Files:    0
Generated Committed:   0
Architecture Drift:    PASS
Security:              PASS
Documentation Cov:     92%
```

**Fatal Violations (Reject Repository):**
- Unknown root directory
- Generated artifacts committed
- Policy inside receipt
- Receipt modified after creation
- Recovery directory committed
- Undocumented directory
