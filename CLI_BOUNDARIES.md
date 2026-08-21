# CLI_BOUNDARIES.md

## Owns
- OSSA manifest semantics
- create
- scaffold
- validate
- compile
- export
- convert
- schema
- manifest metadata
- OpenAPI-to-OSSA mapping
- Zod/schema generation
- runtime projection metadata

## Does Not Own
- runtime execution
- agent spawning
- memory operations
- policy decisions
- DUADP publishing
- network mesh
- deployment
- release
- test/probe execution

## Inbound Commands
- None

## Outbound Commands
- discover, register, publish -> `duadp`
- mesh -> `agent-mesh`
- memory, query, research, recommend, eval -> `context-cli`
- policy -> `contractplane-sdk`
- deploy, release -> `agent-buildkit`
- execute, spawn -> `blu-cli` / `Blu`
- probe, test -> `dragonfly`

## Compatibility Shims
- `ossa publish` -> `duadp publish` (proxy forbidden, mutates state, exit 2)
- `ossa execute` -> `blu execute` / ContractPlane (proxy forbidden, exit 2)
- `ossa eval` -> `context eval` / `dragonfly probe` (proxy forbidden, exit 2)

## Forbidden Commands
- discover, register, publish, memory, query, research, recommend, policy, deploy, release, execute, spawn, eval, probe, test, mesh

## Authority Path
- OSSA defines and exports. OSSA does not execute, publish, govern, or remember.

## Migration Status
- Phase 1 (Boundaries Frozen)
