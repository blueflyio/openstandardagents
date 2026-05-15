# Migration guide

See [docs/migration-v0.5.2.md](docs/migration-v0.5.2.md) for the v0.5.2 recovery release.

## Consumer manifests (minimal)

Pin `@bluefly/openstandardagents` in the consuming repo (e.g. agentictools/agents). After install:

```bash
pnpm exec ossa validate agents/@blu/agent.ossa.yaml
```

Optional batch (sorted globs, non-zero exit on any failure; JSON summary):

```bash
pnpm exec ossa validate --glob '**/*.ossa.yaml' --cwd . --report ossa-validate-report.json
```

Use the semver published under [npm `@bluefly/openstandardagents`](https://www.npmjs.com/package/@bluefly/openstandardagents) that matches your release gate.
