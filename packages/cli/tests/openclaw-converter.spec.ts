/**
 * Regression coverage for OpenClawConverter.
 *
 * The defect this suite exists to prevent: canonical OSSA identity
 * (metadata.name / gaid / version) was previously only carried in the
 * top-level `_provenance` object of the projection. A downstream
 * consumer that structurally forwards only `projection.agents[id]`
 * (e.g. agent-docker's `config set --batch-json` path scoped to
 * `agents.<id>`) silently dropped all OSSA identity provenance. Fixed
 * in commit 4e17d601b by embedding `ossa: { canonicalAgentId, gaid,
 * version }` inside each per-agent object directly.
 *
 * Fixture: real governed manifest for agent-blu, pinned at
 * blueflyio/agentictools/agents@f634ff13969835a42d075fc096700baeb03b1968,
 * not a synthetic-only fixture.
 */
import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { OpenClawConverter, type OssaAgentManifest } from '../src/openclaw-converter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadFixture(name: string): Promise<OssaAgentManifest> {
  const raw = await readFile(join(__dirname, 'fixtures', name), 'utf8');
  return parseYaml(raw) as OssaAgentManifest;
}

describe('OpenClawConverter — agent-blu (real governed fixture)', () => {
  it('projects the manifest into the OpenClaw agents map under the machine_name runtime key', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    expect(Object.keys(projection.agents)).toEqual(['agent_blu']);
  });

  it('preserves canonical OSSA identity inside the per-agent object, not only top-level provenance', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    // Simulate a consumer that structurally selects ONLY agents.<id> — this
    // is the exact shape agent-docker's compose step forwards.
    const scopedConsumerView = projection.agents['agent_blu'];

    expect(scopedConsumerView.name).toBe('agent-blu');
    expect(scopedConsumerView.ossa.canonicalAgentId).toBe('agent-blu');
    expect(scopedConsumerView.ossa.gaid).toBe('did:bluefly:agent:agent-blu');
    expect(scopedConsumerView.ossa.version).toBe('1.1.0');
  });

  it('keeps the runtime key (machine_name) distinct from the canonical identity source', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    const runtimeKey = Object.keys(projection.agents)[0];
    const canonicalId = projection.agents[runtimeKey].ossa.canonicalAgentId;

    expect(runtimeKey).toBe('agent_blu');
    expect(canonicalId).toBe('agent-blu');
    expect(runtimeKey).not.toBe(canonicalId);
  });

  it('preserves GAID and version in top-level provenance as well', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    expect(projection._provenance.ossaManifest).toBe('agent-blu');
    expect(projection._provenance.ossaGaid).toBe('did:bluefly:agent:agent-blu');
    expect(projection._provenance.ossaVersion).toBe('1.1.0');
  });

  it('preserves the bound skill id', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    expect(projection.agents['agent_blu'].skills).toEqual(['url-to-canvas']);
  });

  it('preserves MCP server bindings at both per-agent and top-level scope', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    expect(projection.mcp?.servers?.length).toBe(4);
    expect(projection.mcp?.servers?.map((s) => s.uri)).toContain(
      'mcp://discover.duadp.org/mcp',
    );
    expect(projection.agents['agent_blu'].tools?.mcp).toContain(
      'mcp://discover.duadp.org/mcp',
    );
  });

  it('projects the configured LLM model', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const projection = new OpenClawConverter().convert(manifest);

    expect(projection.agents['agent_blu'].model.primary).toBe('claude-sonnet-4-20250514');
  });

  it('is deterministic except for the provenance timestamp', async () => {
    const manifest = await loadFixture('agent-blu.manifest.ossa.yaml');
    const converter = new OpenClawConverter();
    const a = converter.convert(manifest);
    const b = converter.convert(manifest);

    const stripTimestamp = (p: typeof a) => ({ ...p, _provenance: { ...p._provenance, generatedAt: '' } });
    expect(stripTimestamp(a)).toEqual(stripTimestamp(b));
  });
});

describe('OpenClawConverter — identity contract (fail closed)', () => {
  it('refuses to convert a manifest with no metadata.name rather than defaulting the identity', () => {
    const manifest: OssaAgentManifest = {
      metadata: { machine_name: 'agent_blu' },
      spec: { llm: { model: 'gpt-4o' } },
    };

    expect(() => new OpenClawConverter().convert(manifest)).toThrow(
      /metadata\.name is required/,
    );
  });

  it('falls back to canonical name as the runtime key when machine_name is absent', () => {
    const manifest: OssaAgentManifest = {
      metadata: { name: 'agent-simple' },
      spec: { llm: { model: 'gpt-4o' } },
    };

    const projection = new OpenClawConverter().convert(manifest);
    expect(Object.keys(projection.agents)).toEqual(['agent-simple']);
    expect(projection.agents['agent-simple'].ossa.canonicalAgentId).toBe('agent-simple');
  });
});
