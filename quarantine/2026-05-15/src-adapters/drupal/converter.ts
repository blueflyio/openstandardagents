/**
 * Drupal AI Converter
 * Converts OSSA manifest to Drupal AI Agent config entity YAML
 *
 * Generates:
 * - Config entity YAML (ai_agents.agent.{name}.yml)
 * - Config install YAML for module
 * - Tool plugin mapping from OSSA tools to Drupal AI Tools
 */

import type { OssaAgent } from '../../types/index.js';

export interface DrupalAiAgentConfig {
  langcode: string;
  status: boolean;
  dependencies: {
    module: string[];
    config?: string[];
  };
  id: string;
  label: string;
  description: string;
  plugin_id: string;
  provider: string;
  model: string;
  system_prompt: string;
  tools: DrupalAiToolConfig[];
  settings: Record<string, unknown>;
}

export interface DrupalAiToolConfig {
  plugin_id: string;
  label: string;
  description: string;
  weight: number;
  configuration: Record<string, unknown>;
}

export class DrupalAiConverter {
  /**
   * Convert OSSA agent to Drupal AI Agent config entity YAML
   */
  convert(manifest: OssaAgent): DrupalAiAgentConfig {
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          provider?: string;
          model?: string;
          temperature?: number;
          maxTokens?: number;
        }
      | undefined;

    const agentId = this.sanitizeMachineName(
      manifest.metadata?.name || 'ossa_agent'
    );

    const tools = this.convertTools(spec.tools);
    const moduleDeps = ['ai', 'ai_agents'];

    // Add provider modules based on LLM provider
    const provider = llm?.provider || 'openai';
    if (provider === 'anthropic') {
      moduleDeps.push('ai_provider_anthropic');
    } else if (provider === 'openai') {
      moduleDeps.push('ai_provider_openai');
    }

    return {
      langcode: 'en',
      status: true,
      dependencies: {
        module: moduleDeps,
      },
      id: agentId,
      label: manifest.metadata?.name || agentId,
      description:
        manifest.metadata?.description || 'OSSA-generated AI agent',
      plugin_id: agentId,
      provider: this.mapProvider(provider),
      model: llm?.model || 'gpt-4',
      system_prompt: (spec.role as string) || '',
      tools,
      settings: {
        temperature: llm?.temperature ?? 0.7,
        max_tokens: llm?.maxTokens ?? 4096,
        ossa_version: manifest.apiVersion || 'ossa/v0.4',
        ossa_kind: manifest.kind || 'Agent',
      },
    };
  }

  /**
   * Generate config install YAML content for a Drupal module
   */
  generateConfigYaml(manifest: OssaAgent): string {
    const config = this.convert(manifest);
    return this.toYaml(config as unknown as Record<string, unknown>);
  }

  /**
   * Generate a complete config entity YAML file
   * Outputs ai_agents.agent.{id}.yml format
   */
  generateConfigEntityFile(manifest: OssaAgent): {
    filename: string;
    content: string;
  } {
    const config = this.convert(manifest);
    return {
      filename: `ai_agents.agent.${config.id}.yml`,
      content: this.toYaml(config as unknown as Record<string, unknown>),
    };
  }

  /**
   * Convert OSSA tools to Drupal AI Tool plugin references
   */
  private convertTools(tools: unknown): DrupalAiToolConfig[] {
    if (!tools || !Array.isArray(tools)) {
      return [];
    }

    return tools.map((tool, index) => {
      if (typeof tool === 'string') {
        return {
          plugin_id: this.sanitizeMachineName(tool),
          label: tool,
          description: `Tool: ${tool}`,
          weight: index,
          configuration: {},
        };
      }

      if (tool && typeof tool === 'object') {
        const toolObj = tool as Record<string, unknown>;
        const name = (toolObj.name as string) || 'unknown';
        return {
          plugin_id: this.sanitizeMachineName(name),
          label: name,
          description: (toolObj.description as string) || `Tool: ${name}`,
          weight: index,
          configuration: this.extractToolConfig(toolObj),
        };
      }

      return {
        plugin_id: 'unknown',
        label: 'Unknown',
        description: 'Unknown tool',
        weight: index,
        configuration: {},
      };
    });
  }

  /**
   * Extract tool configuration from OSSA tool definition
   */
  private extractToolConfig(
    toolObj: Record<string, unknown>
  ): Record<string, unknown> {
    const config: Record<string, unknown> = {};

    if (toolObj.type) config.type = toolObj.type;
    if (toolObj.server) config.mcp_server = toolObj.server;
    if (toolObj.inputSchema || toolObj.input_schema) {
      config.input_schema =
        (toolObj.inputSchema as Record<string, unknown>) ||
        (toolObj.input_schema as Record<string, unknown>);
    }

    return config;
  }

  /**
   * Map OSSA LLM provider to Drupal AI provider plugin ID
   */
  private mapProvider(provider: string): string {
    const providerMap: Record<string, string> = {
      openai: 'openai',
      anthropic: 'anthropic',
      google: 'google_ai',
      cohere: 'cohere',
      ollama: 'ollama',
      huggingface: 'huggingface',
    };
    return providerMap[provider] || provider;
  }

  /**
   * Sanitize name for Drupal machine name (snake_case, alpha + underscore only)
   */
  private sanitizeMachineName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  /**
   * Simple YAML serializer for config entity output
   * Avoids dependency on external yaml library in converter
   */
  private toYaml(obj: Record<string, unknown>, indent = 0): string {
    const lines: string[] = [];
    const prefix = '  '.repeat(indent);

    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) {
        lines.push(`${prefix}${key}: null`);
      } else if (typeof value === 'boolean') {
        lines.push(`${prefix}${key}: ${value}`);
      } else if (typeof value === 'number') {
        lines.push(`${prefix}${key}: ${value}`);
      } else if (typeof value === 'string') {
        // Multi-line strings
        if (value.includes('\n')) {
          lines.push(`${prefix}${key}: |`);
          for (const line of value.split('\n')) {
            lines.push(`${prefix}  ${line}`);
          }
        } else if (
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
            const subLines = this.toYaml(
              item as Record<string, unknown>,
              indent + 2
            );
            const firstLine = subLines.split('\n')[0];
            const restLines = subLines.split('\n').slice(1);
            lines.push(`${prefix}  - ${firstLine.trim()}`);
            lines.push(...restLines);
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
