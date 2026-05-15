/**
 * AutoGen Platform Adapter
 * Exports OSSA agent manifests to Microsoft AutoGen format (Python)
 *
 * Generates a complete AutoGen project with:
 * - Python agent file (single or multi-agent group chat)
 * - Requirements.txt
 * - JSON config for programmatic use
 *
 * SOLID: Single Responsibility - AutoGen export only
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
import { AutoGenConverter } from './converter.js';

export class AutoGenAdapter extends BaseExporter {
  readonly platform = 'autogen';
  readonly displayName = 'AutoGen';
  readonly description = 'Microsoft AutoGen multi-agent framework (Python)';
  readonly status = 'beta' as const;
  readonly supportedVersions = ['v0.4', 'v{{VERSION}}'];

  private converter = new AutoGenConverter();

  /**
   * Platform-specific validation for AutoGen compatibility
   */
  protected platformValidate(manifest: OssaAgent): {
    errors: ValidationError[];
    warnings: ValidationWarning[];
  } {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (!manifest.spec?.role) {
      warnings.push({
        message:
          'No role defined; AutoGen agent will have an empty system_message',
        path: 'spec.role',
        suggestion: 'Add spec.role with agent instructions',
      });
    }

    return { errors, warnings };
  }

  /**
   * Generate AutoGen-specific files
   */
  protected async generateFiles(
    manifest: OssaAgent,
    _options?: ExportOptions
  ): Promise<ExportFile[]> {
    const agentName = this.getAgentName(manifest, 'autogen-agent');
    const prefix = `autogen/${agentName}`;
    const files: ExportFile[] = [];

    // Generate Python agent file
    const pythonCode = this.converter.generatePythonCode(manifest);
    files.push(
      this.createFile(`${prefix}/${agentName}.py`, pythonCode, 'code', 'python')
    );

    // Generate JSON config
    const config = this.converter.convert(manifest);
    files.push(
      this.createFile(
        `${prefix}/${agentName}.autogen.json`,
        JSON.stringify(config, null, 2),
        'config',
        'json'
      )
    );

    // Generate requirements.txt
    files.push(
      this.createFile(
        `${prefix}/requirements.txt`,
        this.generateRequirements(),
        'config'
      )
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
        installation: `pip install -r requirements.txt\npython ${agentName}.py`,
        usage: `python ${agentName}.py`,
        additional: toolsList
          ? [{ title: 'Tools', content: toolsList }]
          : undefined,
      })
    );

    return files;
  }

  /**
   * Get example AutoGen-optimized manifest
   */
  getExample(): OssaAgent {
    return {
      apiVersion: 'ossa/v{{VERSION}}',
      kind: 'Agent',
      metadata: {
        name: 'autogen-code-reviewer',
        version: '1.0.0',
        description:
          'AutoGen multi-agent code review team with assistant and executor',
      },
      spec: {
        role: 'You are a code review assistant. Analyze code for bugs, security issues, and best practices.',
        llm: {
          provider: 'openai',
          model: 'gpt-4',
          temperature: 0.3,
        },
        tools: [
          {
            type: 'function',
            name: 'analyze_code',
            description: 'Analyze code for issues and improvements',
          },
          {
            type: 'function',
            name: 'run_tests',
            description: 'Execute test suite and report results',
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
      filename: `${meta.name}.autogen.json`,
    };
  }

  /**
   * Generate Python requirements.txt
   */
  private generateRequirements(): string {
    return [
      'pyautogen>=0.4.0',
      'openai>=1.0.0',
      'python-dotenv>=1.0.0',
    ].join('\n') + '\n';
  }
}
