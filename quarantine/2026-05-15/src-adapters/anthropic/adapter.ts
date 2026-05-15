/**
 * Anthropic Platform Adapter
 * Exports OSSA agent manifests to Anthropic Messages API format
 *
 * Generates a complete Anthropic agent project with:
 * - Python client with tool_use loop
 * - TypeScript client with tool_use loop
 * - JSON config payload
 * - Requirements file
 *
 * SOLID: Single Responsibility - Anthropic export only
 * DRY: Extends BaseExporter for orchestration, uses shared converter
 */

import { BaseExporter } from '../base/base-exporter.js';
import type {
  OssaAgent,
  ExportOptions,
  ExportFile,
  ValidationError,
  ValidationWarning,
  ConfigResult,
} from '../base/adapter.interface.js';
import { AnthropicToolsConverter } from './converter.js';

export class AnthropicAdapter extends BaseExporter {
  readonly platform = 'anthropic';
  readonly displayName = 'Anthropic';
  readonly description = 'Anthropic Messages API with tool_use (Python/TypeScript)';
  readonly status = 'beta' as const;
  readonly supportedVersions = ['v0.4', 'v{{VERSION}}'];

  private converter = new AnthropicToolsConverter();

  /**
   * Platform-specific validation
   */
  protected platformValidate(manifest: OssaAgent): {
    errors: ValidationError[];
    warnings: ValidationWarning[];
  } {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // Warn if model is not Anthropic
    const provider = manifest.spec?.llm?.provider;
    if (provider && provider !== 'anthropic') {
      warnings.push({
        message: `LLM provider is '${provider}'; will use Anthropic model anyway`,
        path: 'spec.llm.provider',
        suggestion: 'Set spec.llm.provider to "anthropic" for clarity',
      });
    }

    if (!manifest.spec?.role) {
      warnings.push({
        message:
          'No role defined; Anthropic agent will have an empty system prompt',
        path: 'spec.role',
        suggestion: 'Add spec.role with system instructions',
      });
    }

    return { errors, warnings };
  }

  /**
   * Generate Anthropic-specific files
   */
  protected async generateFiles(
    manifest: OssaAgent,
    _options?: ExportOptions
  ): Promise<ExportFile[]> {
    const agentName = this.getAgentName(manifest, 'anthropic-agent');
    const prefix = `anthropic/${agentName}`;
    const files: ExportFile[] = [];

    // Generate Python client
    const pythonCode = this.converter.generatePythonCode(manifest);
    files.push(
      this.createFile(`${prefix}/${agentName}.py`, pythonCode, 'code', 'python')
    );

    // Generate TypeScript client
    const tsCode = this.converter.generateTypeScriptCode(manifest);
    files.push(
      this.createFile(`${prefix}/${agentName}.ts`, tsCode, 'code', 'typescript')
    );

    // Generate JSON config
    const config = this.converter.convert(manifest);
    files.push(
      this.createFile(
        `${prefix}/${agentName}.anthropic.json`,
        JSON.stringify(config, null, 2),
        'config',
        'json'
      )
    );

    // Generate requirements.txt
    files.push(
      this.createFile(
        `${prefix}/requirements.txt`,
        'anthropic>=0.39.0\npython-dotenv>=1.0.0\n',
        'config'
      )
    );

    // Generate package.json
    files.push(
      this.generatePackageJsonFile(manifest, prefix, {
        dependencies: {
          '@anthropic-ai/sdk': '^0.39.0',
        },
        extraKeywords: ['anthropic', 'claude', 'tool-use'],
      })
    );

    // Generate README
    const tools = this.getTools(manifest);
    const toolsList = tools
      .map(
        (t) =>
          `- **${t.name || 'unknown'}**: ${t.description || 'No description'}`
      )
      .join('\n');

    files.push(
      this.generateReadmeFile(manifest, prefix, {
        installation: `pip install -r requirements.txt\npython ${agentName}.py\n# or\nnpm install\nnpx tsx ${agentName}.ts`,
        usage: `python ${agentName}.py\n# or\nnpx tsx ${agentName}.ts`,
        additional: toolsList
          ? [{ title: 'Tools', content: toolsList }]
          : undefined,
      })
    );

    return files;
  }

  /**
   * Get example Anthropic-optimized manifest
   */
  getExample(): OssaAgent {
    return {
      apiVersion: 'ossa/v{{VERSION}}',
      kind: 'Agent',
      metadata: {
        name: 'anthropic-research-agent',
        version: '1.0.0',
        description: 'Research agent using Claude with tool_use for web search and analysis',
      },
      spec: {
        role: 'You are a research assistant. Use tools to search the web and analyze documents.',
        llm: {
          provider: 'anthropic',
          model: 'claude-sonnet-4-20250514',
          temperature: 0.7,
          maxTokens: 4096,
        },
        tools: [
          {
            type: 'function',
            name: 'web_search',
            description: 'Search the web for information',
            inputSchema: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query' },
              },
              required: ['query'],
            },
          },
          {
            type: 'function',
            name: 'analyze_document',
            description: 'Analyze a document and extract key findings',
            inputSchema: {
              type: 'object',
              properties: {
                content: { type: 'string', description: 'Document content' },
                focus: { type: 'string', description: 'Analysis focus area' },
              },
              required: ['content'],
            },
          },
        ],
      },
    };
  }

  /**
   * Produce lightweight JSON config for MCP tool responses.
   */
  async toConfig(manifest: OssaAgent): Promise<ConfigResult> {
    const meta = manifest.metadata || { name: 'agent', version: '0.0.0' };
    const config = this.converter.convert(manifest);
    return {
      config: config as unknown as Record<string, unknown>,
      filename: `${meta.name}.anthropic.json`,
    };
  }
}
