/**
 * Anthropic Tools Converter
 * Converts OSSA manifest to Anthropic Messages API tool_use format
 *
 * Generates:
 * - Anthropic tool definitions with input_schema (JSON Schema)
 * - Messages API create payload
 * - Python and TypeScript client code
 */

import type { OssaAgent } from '../../types/index.js';

export interface AnthropicAgentConfig {
  model: string;
  system: string;
  tools: AnthropicToolDefinition[];
  max_tokens: number;
  temperature?: number;
  metadata?: Record<string, string>;
}

export interface AnthropicToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export class AnthropicToolsConverter {
  /**
   * Convert OSSA agent to Anthropic Messages API payload format
   */
  convert(manifest: OssaAgent): AnthropicAgentConfig {
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          model?: string;
          temperature?: number;
          maxTokens?: number;
        }
      | undefined;

    const tools = this.convertTools(spec.tools);

    return {
      model: llm?.model || 'claude-sonnet-4-20250514',
      system: (spec.role as string) || '',
      tools,
      max_tokens: llm?.maxTokens || 4096,
      ...(llm?.temperature != null ? { temperature: llm.temperature } : {}),
      metadata: {
        ossa_version: manifest.apiVersion || 'ossa/v0.4',
        ossa_name: manifest.metadata?.name || '',
      },
    };
  }

  /**
   * Generate Python code for Anthropic tool_use
   */
  generatePythonCode(manifest: OssaAgent): string {
    const config = this.convert(manifest);

    const toolHandlers = config.tools
      .map(
        (tool) => `
def handle_${this.sanitizeName(tool.name)}(input_data: dict) -> str:
    """Handle ${tool.name} tool call."""
    # Implement tool logic here
    return json.dumps({"result": "ok", "tool": "${tool.name}", "input": input_data})`
      )
      .join('\n');

    const toolDispatch = config.tools
      .map(
        (t) =>
          `        "${t.name}": handle_${this.sanitizeName(t.name)},`
      )
      .join('\n');

    return `"""
Anthropic Agent: ${manifest.metadata?.name || 'agent'}
Generated from OSSA manifest

Uses the Anthropic Messages API with tool_use.
"""

import json
import anthropic

client = anthropic.Anthropic()

# Tool definitions
tools = ${JSON.stringify(config.tools, null, 4)}

# Tool handlers
${toolHandlers || '# No tools defined'}

tool_handlers = {
${toolDispatch || '    # No tools'}
}


def run_agent(user_message: str) -> str:
    """Run the agent with tool use loop."""
    messages = [{"role": "user", "content": user_message}]

    while True:
        response = client.messages.create(
            model="${config.model}",
            max_tokens=${config.max_tokens},
            system="""${config.system}""",
            tools=tools,
            messages=messages,${config.temperature != null ? `\n            temperature=${config.temperature},` : ''}
        )

        # Check if we need to handle tool calls
        if response.stop_reason == "tool_use":
            # Add assistant message
            messages.append({"role": "assistant", "content": response.content})

            # Process tool calls
            tool_results = []
            for block in response.content:
                if block.type == "tool_use":
                    handler = tool_handlers.get(block.name)
                    if handler:
                        result = handler(block.input)
                    else:
                        result = json.dumps({"error": f"Unknown tool: {block.name}"})
                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": result,
                    })

            messages.append({"role": "user", "content": tool_results})
        else:
            # Extract text response
            for block in response.content:
                if hasattr(block, "text"):
                    return block.text
            return ""


if __name__ == "__main__":
    result = run_agent("Hello! What can you help me with?")
    print(result)
`;
  }

  /**
   * Generate TypeScript code for Anthropic tool_use
   */
  generateTypeScriptCode(manifest: OssaAgent): string {
    const config = this.convert(manifest);

    return `/**
 * Anthropic Agent: ${manifest.metadata?.name || 'agent'}
 * Generated from OSSA manifest
 *
 * Uses the Anthropic Messages API with tool_use.
 */

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

/**
 * Tool definitions
 */
const tools: Anthropic.Tool[] = ${JSON.stringify(config.tools, null, 2)};

/**
 * Tool handlers
 */
const toolHandlers: Record<string, (input: Record<string, unknown>) => Promise<string>> = {
${config.tools
  .map(
    (t) =>
      `  '${t.name}': async (input) => {
    // Implement tool logic here
    return JSON.stringify({ result: 'ok', tool: '${t.name}', input });
  },`
  )
  .join('\n')}
};

/**
 * Run agent with tool use loop
 */
async function runAgent(userMessage: string): Promise<string> {
  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: userMessage },
  ];

  while (true) {
    const response = await client.messages.create({
      model: '${config.model}',
      max_tokens: ${config.max_tokens},
      system: \`${config.system}\`,
      tools,
      messages,${config.temperature != null ? `\n      temperature: ${config.temperature},` : ''}
    });

    if (response.stop_reason === 'tool_use') {
      // Add assistant message
      messages.push({ role: 'assistant', content: response.content });

      // Process tool calls
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          const handler = toolHandlers[block.name];
          const result = handler
            ? await handler(block.input as Record<string, unknown>)
            : JSON.stringify({ error: \`Unknown tool: \${block.name}\` });
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: result,
          });
        }
      }

      messages.push({ role: 'user', content: toolResults });
    } else {
      // Extract text response
      for (const block of response.content) {
        if (block.type === 'text') return block.text;
      }
      return '';
    }
  }
}

async function main() {
  const result = await runAgent('Hello! What can you help me with?');
  console.log(result);
}

main().catch(console.error);
`;
  }

  /**
   * Convert OSSA tools to Anthropic tool definitions
   */
  private convertTools(tools: unknown): AnthropicToolDefinition[] {
    if (!tools || !Array.isArray(tools)) {
      return [];
    }

    return tools
      .map((tool): AnthropicToolDefinition | null => {
        if (typeof tool === 'string') {
          return {
            name: tool,
            description: `Tool: ${tool}`,
            input_schema: { type: 'object', properties: {} },
          };
        }

        if (tool && typeof tool === 'object') {
          const toolObj = tool as Record<string, unknown>;
          const schema =
            (toolObj.inputSchema as Record<string, unknown>) ||
            (toolObj.input_schema as Record<string, unknown>) ||
            (toolObj.parameters as Record<string, unknown>) ||
            {};

          return {
            name: (toolObj.name as string) || 'unknown',
            description:
              (toolObj.description as string) || `Tool: ${toolObj.name}`,
            input_schema: {
              type: 'object',
              properties:
                (schema.properties as Record<string, unknown>) || {},
              ...(Array.isArray(schema.required)
                ? { required: schema.required }
                : {}),
            },
          };
        }

        return null;
      })
      .filter((t): t is AnthropicToolDefinition => t !== null);
  }

  /**
   * Sanitize a name for Python identifier use
   */
  private sanitizeName(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^[0-9]/, '_$&')
      .toLowerCase();
  }
}
