/**
 * Docker Compose Converter
 * Converts OSSA manifest to docker-compose service definitions
 *
 * Generates:
 * - docker-compose.yml with agent service
 * - Environment variable configuration
 * - Dockerfile for agent container
 * - Health check and networking config
 */

import type { OssaAgent } from '../../types/index.js';

export interface DockerComposeConfig {
  version: string;
  services: Record<string, DockerServiceConfig>;
  networks?: Record<string, unknown>;
  volumes?: Record<string, unknown>;
}

export interface DockerServiceConfig {
  image?: string;
  build?: {
    context: string;
    dockerfile: string;
  };
  container_name: string;
  environment: Record<string, string>;
  ports?: string[];
  volumes?: string[];
  labels: Record<string, string>;
  restart: string;
  healthcheck?: {
    test: string[];
    interval: string;
    timeout: string;
    retries: number;
    start_period: string;
  };
  depends_on?: Record<
    string,
    { condition: string }
  >;
  networks?: string[];
}

export class DockerComposeConverter {
  /**
   * Convert OSSA manifest to docker-compose config
   */
  convert(
    manifest: OssaAgent,
    options?: { port?: number; buildLocal?: boolean }
  ): DockerComposeConfig {
    const meta = manifest.metadata || { name: 'agent', version: '0.0.0' };
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          provider?: string;
          model?: string;
          temperature?: number;
          maxTokens?: number;
        }
      | undefined;

    const serviceName = this.sanitizeName(meta.name);
    const port = options?.port || 8080;
    const buildLocal = options?.buildLocal ?? false;

    const environment: Record<string, string> = {
      AGENT_NAME: meta.name,
      AGENT_VERSION: meta.version || '0.0.0',
      LLM_PROVIDER: llm?.provider || 'openai',
      LLM_MODEL: llm?.model || 'gpt-4',
      PORT: String(port),
    };

    if (llm?.temperature != null) {
      environment.LLM_TEMPERATURE = String(llm.temperature);
    }
    if (llm?.maxTokens != null) {
      environment.LLM_MAX_TOKENS = String(llm.maxTokens);
    }

    // Add tool-related environment variables
    const tools = (spec.tools || []) as Array<Record<string, unknown>>;
    const mcpServers = tools
      .filter((t) => t.type === 'mcp' && t.server)
      .map((t) => t.server as string);
    if (mcpServers.length > 0) {
      environment.MCP_SERVERS = mcpServers.join(',');
    }

    const service: DockerServiceConfig = {
      ...(buildLocal
        ? {
            build: {
              context: '.',
              dockerfile: 'Dockerfile',
            },
          }
        : {
            image: `ossa/${serviceName}:${meta.version || 'latest'}`,
          }),
      container_name: serviceName,
      environment,
      ports: [`${port}:${port}`],
      labels: {
        'ossa.name': meta.name,
        'ossa.version': meta.version || '0.0.0',
        'ossa.kind': manifest.kind || 'Agent',
        'ossa.api-version': manifest.apiVersion || 'ossa/v0.4',
      },
      restart: 'unless-stopped',
      healthcheck: {
        test: ['CMD', 'curl', '-f', `http://localhost:${port}/healthz`],
        interval: '30s',
        timeout: '10s',
        retries: 3,
        start_period: '15s',
      },
      networks: ['agent-network'],
    };

    return {
      version: '3.8',
      services: {
        [serviceName]: service,
      },
      networks: {
        'agent-network': {
          driver: 'bridge',
        },
      },
    };
  }

  /**
   * Generate docker-compose.yml content as YAML string
   */
  generateComposeYaml(
    manifest: OssaAgent,
    options?: { port?: number; buildLocal?: boolean }
  ): string {
    const config = this.convert(manifest, options);
    return this.toYaml(config as unknown as Record<string, unknown>);
  }

  /**
   * Generate Dockerfile content for the agent
   */
  generateDockerfile(manifest: OssaAgent): string {
    const meta = manifest.metadata || { name: 'agent', version: '0.0.0' };

    return `# ${meta.name} - OSSA Agent Container
# Generated from OSSA manifest

FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --production=false

# Copy source
COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy built files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# Copy OSSA manifest for provenance
COPY agent.ossa.yaml ./

# Agent metadata labels
LABEL ossa.name="${meta.name}"
LABEL ossa.version="${meta.version || '0.0.0'}"
LABEL ossa.kind="${manifest.kind || 'Agent'}"

# Health check endpoint
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \\
  CMD wget --no-verbose --tries=1 --spider http://localhost:\${PORT:-8080}/healthz || exit 1

# Non-root user
RUN addgroup -S ossa && adduser -S ossa -G ossa
USER ossa

EXPOSE \${PORT:-8080}

CMD ["node", "dist/server.js"]
`;
  }

  /**
   * Generate .dockerignore content
   */
  generateDockerignore(): string {
    return `node_modules
dist
.git
.github
.gitlab
*.md
*.test.ts
*.spec.ts
.env
.env.*
Dockerfile
docker-compose*.yml
`;
  }

  /**
   * Sanitize name for Docker (lowercase, alphanumeric, hyphens)
   */
  private sanitizeName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  /**
   * Simple YAML serializer for docker-compose output
   */
  private toYaml(
    obj: Record<string, unknown>,
    indent = 0
  ): string {
    const lines: string[] = [];
    const prefix = '  '.repeat(indent);

    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) continue;

      if (typeof value === 'boolean') {
        lines.push(`${prefix}${key}: ${value}`);
      } else if (typeof value === 'number') {
        lines.push(`${prefix}${key}: ${value}`);
      } else if (typeof value === 'string') {
        if (
          value.includes(':') ||
          value.includes('#') ||
          value.includes("'") ||
          value.startsWith('{') ||
          value.startsWith('[')
        ) {
          lines.push(`${prefix}${key}: '${value.replace(/'/g, "''")}'`);
        } else {
          lines.push(`${prefix}${key}: ${value}`);
        }
      } else if (Array.isArray(value)) {
        lines.push(`${prefix}${key}:`);
        for (const item of value) {
          if (typeof item === 'string') {
            lines.push(`${prefix}  - ${item}`);
          } else if (typeof item === 'object' && item !== null) {
            const subYaml = this.toYaml(
              item as Record<string, unknown>,
              indent + 2
            );
            const subLines = subYaml.split('\n').filter((l) => l.trim());
            if (subLines.length > 0) {
              lines.push(`${prefix}  - ${subLines[0].trim()}`);
              for (let i = 1; i < subLines.length; i++) {
                lines.push(`${prefix}    ${subLines[i].trim()}`);
              }
            }
          }
        }
      } else if (typeof value === 'object') {
        lines.push(`${prefix}${key}:`);
        lines.push(
          this.toYaml(value as Record<string, unknown>, indent + 1)
        );
      }
    }

    return lines.join('\n');
  }
}
