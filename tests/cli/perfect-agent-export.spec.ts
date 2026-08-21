import { describe, it, expect } from 'vitest';
import {
  generateAgentsMd,
  generateSkillMd,
  generateAgentCardJson,
  generateMcpConfigStub,
  generatePerfectAgentFiles,
} from '../../packages/cli/src/perfect-agent-export.js';
import type { ManifestRecord } from '../../packages/cli/src/perfect-agent-export.js';

const minimalManifest: ManifestRecord = {
  metadata: { name: 'test-agent', version: '0.1.0', description: 'A test agent' },
  spec: { role: 'You are a test assistant.' },
};

const withToolsManifest: ManifestRecord = {
  metadata: { name: 'tooled-agent', version: '1.0.0', description: 'Has tools' },
  spec: {
    role: 'You use tools.',
    tools: [
      { name: 'search', type: 'mcp', description: 'Search the web' },
      { name: 'read_file', type: 'mcp', description: 'Read a file' },
    ],
  },
};

describe('generateAgentsMd', () => {
  it('returns a string', () => {
    expect(typeof generateAgentsMd(minimalManifest)).toBe('string');
  });

  it('includes agent name as heading', () => {
    expect(generateAgentsMd(minimalManifest)).toContain('# test-agent');
  });

  it('includes description', () => {
    expect(generateAgentsMd(minimalManifest)).toContain('A test agent');
  });

  it('includes role', () => {
    expect(generateAgentsMd(minimalManifest)).toContain('You are a test assistant.');
  });

  it('includes governance section', () => {
    expect(generateAgentsMd(minimalManifest)).toContain('## Governance');
  });

  it('includes tools section when tools present', () => {
    const md = generateAgentsMd(withToolsManifest);
    expect(md).toContain('## Tools');
    expect(md).toContain('search');
    expect(md).toContain('read_file');
  });

  it('does not include tools section when tools absent', () => {
    expect(generateAgentsMd(minimalManifest)).not.toContain('## Tools');
  });
});

describe('generateSkillMd', () => {
  it('returns a frontmatter yaml block', () => {
    const md = generateSkillMd(minimalManifest);
    expect(md.startsWith('---')).toBe(true);
    expect(md).toContain('name: test-agent');
    expect(md).toContain('description: A test agent');
  });

  it('includes agent name as heading', () => {
    expect(generateSkillMd(minimalManifest)).toContain('# test-agent');
  });

  it('includes role', () => {
    expect(generateSkillMd(minimalManifest)).toContain('You are a test assistant.');
  });
});

describe('generateAgentCardJson', () => {
  it('returns valid JSON', () => {
    const json = generateAgentCardJson(minimalManifest);
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('includes schema_version and name', () => {
    const card = JSON.parse(generateAgentCardJson(minimalManifest));
    expect(card.schema_version).toBe('agent-card.v1');
    expect(card.name).toBe('test-agent');
    expect(card.description).toBe('A test agent');
  });

  it('includes ossa/v0.5 in protocols', () => {
    const card = JSON.parse(generateAgentCardJson(minimalManifest));
    expect(card.protocols).toContain('ossa/v0.5');
  });
});

describe('generateMcpConfigStub', () => {
  it('returns valid JSON', () => {
    expect(() => JSON.parse(generateMcpConfigStub(minimalManifest))).not.toThrow();
  });

  it('includes agent name as server key', () => {
    const cfg = JSON.parse(generateMcpConfigStub(minimalManifest));
    expect(cfg.mcpServers['test-agent']).toBeDefined();
  });

  it('includes node command', () => {
    const cfg = JSON.parse(generateMcpConfigStub(minimalManifest));
    expect(cfg.mcpServers['test-agent'].command).toBe('node');
  });
});

describe('generatePerfectAgentFiles', () => {
  it('returns an array of file descriptors', () => {
    const files = generatePerfectAgentFiles(minimalManifest);
    expect(Array.isArray(files)).toBe(true);
    expect(files.length).toBeGreaterThan(0);
  });

  it('every file has a path and content string', () => {
    const files = generatePerfectAgentFiles(minimalManifest);
    for (const f of files) {
      expect(typeof f.path).toBe('string');
      expect(typeof f.content).toBe('string');
    }
  });

  it('includes AGENTS.md', () => {
    const paths = generatePerfectAgentFiles(minimalManifest).map((f) => f.path);
    expect(paths).toContain('AGENTS.md');
  });

  it('includes SKILL.md', () => {
    const paths = generatePerfectAgentFiles(minimalManifest).map((f) => f.path);
    expect(paths).toContain('SKILL.md');
  });

  it('includes agent-card.json', () => {
    const paths = generatePerfectAgentFiles(minimalManifest).map((f) => f.path);
    expect(paths).toContain('agent-card.json');
  });

  it('includes mcp.json', () => {
    const paths = generatePerfectAgentFiles(minimalManifest).map((f) => f.path);
    expect(paths).toContain('mcp.json');
  });

  it('includes governance/policy.json', () => {
    const paths = generatePerfectAgentFiles(minimalManifest).map((f) => f.path);
    expect(paths).toContain('governance/policy.json');
  });

  it('AGENTS.md content includes agent name', () => {
    const files = generatePerfectAgentFiles(minimalManifest);
    const agentsMd = files.find((f) => f.path === 'AGENTS.md');
    expect(agentsMd?.content).toContain('test-agent');
  });
});
