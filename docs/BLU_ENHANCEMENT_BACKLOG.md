# BLU Enhancements Backlog

This backlog identifies BLU-specific enhancements to generalize into the OSSA CLI ecosystem. The goal is to elevate these capabilities from project-specific hacks into reproducible features for any Open Standard Agent.

## Required Features to Extract

1. **Model Resolver / Provider Model Registry:** A centralized tool in the OSSA CLI to ensure all models are mapped securely to valid endpoint strings across all frameworks.
2. **Claude Agent SDK Export Target:** Support formal platform exports to `claude-agent-sdk` directly via CLI (`ossa export --platform claude-agent-sdk`).
3. **Docker Export Target:** Generate Dockerfiles, compose stacks, and `.dockerignore` for containerized agent workloads.
4. **GitLab CI Export Target:** Generate `.gitlab-ci.yml` pipelines with standard rollouts to `agents.blueflyagents.com`.
5. **Local Launcher Installer:** A command to generate wrapper scripts that inject necessary secrets via `op run` and execute the agent cleanly (e.g. `ossa install-local`).
6. **Env Template Generator:** Generates `.env.example` templates filled with 1Password (`op://`) references instead of raw secrets or generic placeholders.
7. **Context Pointer Stub Generator:** Standardized creation of contextual `README.md` and `AGENTS.md` docs to point agents to their canonical context.
8. **Skills Inventory Generator:** Generates an `INVENTORY.md` of an agent's registered capabilities.
9. **Generated/Runtime No-Edit Guard:** Injects headers and strict policies warning developers not to edit generated artifacts.
10. **Validation Test Scaffold Generator:** Automatically scaffolds `tests/` directories for agents based on their capabilities.
11. **Healthcheck Generation:** Exports healthcheck endpoints and infrastructure configurations natively.
12. **Deployment README Generator:** Includes environment expectations, rollback notes, and deployment strategies.
13. **Receipt/Logging Convention Generator:** A standard output schema contract for CI operations (e.g. `repo=... status=...`).
14. **Multi-Agent Batch Export Command:** A feature to discover and batch-export multiple agents sequentially if modified (`ossa batch-export`).

## Planned Commands

- `ossa validate ./agent.ossa.yaml`
- `ossa export ./agent.ossa.yaml --platform claude-agent-sdk -o ./runtime/claude-sdk`
- `ossa export ./agent.ossa.yaml --platform docker -o ./exports/docker`
- `ossa export ./agent.ossa.yaml --platform gitlab -o ./exports/gitlab`
- `ossa install-local ./agent.ossa.yaml --name blu --shell zsh --dry-run`
- `ossa inventory-skills ./agent.ossa.yaml -o ./skills/INVENTORY.md`
- `ossa scaffold-context ./agent.ossa.yaml --platform bluefly -o ./context/platform`
- `ossa batch-export ./agents-root --platform claude-agent-sdk --changed-only`
- `ossa deploy-plan ./agent.ossa.yaml --target gitlab --url https://agents.blueflyagents.com`
