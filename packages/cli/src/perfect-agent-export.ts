/**
 * Minimal perfect-agent export bundle for OSSA v0.5 CLI.
 * Packet: OSSA_PERFECT_AGENT_SCHEMA_001 / OSSA_AGENT_CARD_GENERATOR_001
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export type ManifestRecord = Record<string, unknown>;

export type ExportFile = {
  path: string;
  content: string;
};

function manifestName(manifest: ManifestRecord): string {
  const metadata = manifest.metadata as Record<string, unknown> | undefined;
  return String(metadata?.name ?? 'agent');
}

function manifestDescription(manifest: ManifestRecord): string {
  const metadata = manifest.metadata as Record<string, unknown> | undefined;
  return String(metadata?.description ?? '');
}

function manifestRole(manifest: ManifestRecord): string {
  const spec = manifest.spec as Record<string, unknown> | undefined;
  return String(spec?.role ?? '');
}

export function generateAgentsMd(manifest: ManifestRecord): string {
  const name = manifestName(manifest);
  const description = manifestDescription(manifest);
  const role = manifestRole(manifest);
  const spec = manifest.spec as Record<string, unknown> | undefined;
  const tools = (spec?.tools as Array<Record<string, unknown>> | undefined) ?? [];

  const lines: string[] = [`# ${name}`, ''];
  if (description) {
    lines.push(`> ${description}`, '');
  }
  if (role) {
    lines.push('## Role', '', role, '');
  }
  if (tools.length > 0) {
    lines.push('## Tools', '');
    for (const tool of tools) {
      const toolName = String(tool.name ?? tool.type ?? 'tool');
      const toolDesc = String(tool.description ?? '');
      lines.push(`- **${toolName}**: ${toolDesc}`);
    }
    lines.push('');
  }
  lines.push('## Governance', '', '- Receipt-bound work only', '- Promotion before GovernedFact', '');
  return lines.join('\n');
}

export function generateSkillMd(manifest: ManifestRecord): string {
  const name = manifestName(manifest);
  const description = manifestDescription(manifest);
  const role = manifestRole(manifest);
  return ['---', `name: ${name}`, `description: ${description}`, '---', '', `# ${name}`, '', role].join('\n');
}

export function generateAgentCardJson(manifest: ManifestRecord): string {
  const metadata = manifest.metadata as Record<string, unknown> | undefined;
  const card = {
    schema_version: 'agent-card.v1',
    name: manifestName(manifest),
    description: manifestDescription(manifest),
    version: metadata?.version ?? '0.1.0',
    capabilities: metadata?.labels ?? {},
    protocols: ['ossa/v0.5', 'mcp', 'a2a', 'agents-md'],
  };
  return `${JSON.stringify(card, null, 2)}\n`;
}

export function generateMcpConfigStub(manifest: ManifestRecord): string {
  const name = manifestName(manifest);
  const config = {
    mcpServers: {
      [name]: {
        command: 'node',
        args: ['./dist/mcp-server.js'],
        env: {},
      },
    },
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

export function generatePerfectAgentFiles(manifest: ManifestRecord): ExportFile[] {
  return [
    { path: 'AGENTS.md', content: generateAgentsMd(manifest) },
    { path: 'SKILL.md', content: generateSkillMd(manifest) },
    { path: 'agent-card.json', content: generateAgentCardJson(manifest) },
    { path: 'mcp.json', content: generateMcpConfigStub(manifest) },
    {
      path: 'evals/clear-evals.stub.ts',
      content: `/** CLEAR eval stub for ${manifestName(manifest)} */\nexport const goldenPairs: Array<{ input: string; expected: string }> = [];\n`,
    },
    {
      path: 'governance/policy.json',
      content: `${JSON.stringify({ agent: manifestName(manifest), auditLog: true, humanInLoop: true }, null, 2)}\n`,
    },
    {
      path: 'observability/otel-config.json',
      content: `${JSON.stringify({ serviceName: manifestName(manifest), tracing: { enabled: true } }, null, 2)}\n`,
    },
  ];
}

export async function loadManifestYaml(path: string): Promise<ManifestRecord> {
  const raw = await readFile(path, 'utf8');
  const parsed = parseYaml(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Invalid manifest YAML: ${path}`);
  }
  return parsed as ManifestRecord;
}

export async function writePerfectAgentBundle(
  manifestPath: string,
  outputDir: string,
): Promise<string[]> {
  const manifest = await loadManifestYaml(manifestPath);
  const files = generatePerfectAgentFiles(manifest);
  const written: string[] = [];
  for (const file of files) {
    const target = join(outputDir, file.path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.content, 'utf8');
    written.push(target);
  }
  return written;
}
