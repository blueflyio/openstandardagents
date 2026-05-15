/**
 * OpenAI Assistants Converter
 * Converts OSSA manifest to OpenAI Assistants API create payload
 *
 * Generates:
 * - Assistant creation payload (tools as function definitions)
 * - Thread/message creation helpers
 * - Python and TypeScript client code
 */

import type { OssaAgent } from '../../types/index.js';

export interface OpenAIAssistantConfig {
  model: string;
  name: string;
  description: string;
  instructions: string;
  tools: OpenAIToolDefinition[];
  metadata: Record<string, string>;
  temperature?: number;
  top_p?: number;
}

export interface OpenAIToolDefinition {
  type: 'function' | 'code_interpreter' | 'file_search';
  function?: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export class OpenAIAssistantsConverter {
  /**
   * Convert OSSA agent to OpenAI Assistants API create payload
   */
  convert(manifest: OssaAgent): OpenAIAssistantConfig {
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          model?: string;
          temperature?: number;
          topP?: number;
        }
      | undefined;

    const tools = this.convertTools(spec.tools);
    const capabilities = (spec.capabilities || []) as string[];

    // Add code_interpreter if capabilities suggest code execution
    if (
      capabilities.some((c) =>
        ['code', 'code-execution', 'code-interpreter'].includes(c)
      )
    ) {
      tools.push({ type: 'code_interpreter' });
    }

    // Add file_search if capabilities suggest retrieval
    if (
      capabilities.some((c) =>
        ['retrieval', 'file-search', 'rag', 'knowledge-base'].includes(c)
      )
    ) {
      tools.push({ type: 'file_search' });
    }

    return {
      model: llm?.model || 'gpt-4',
      name: manifest.metadata?.name || 'assistant',
      description: manifest.metadata?.description || '',
      instructions: (spec.role as string) || '',
      tools,
      metadata: {
        ossa_version: manifest.apiVersion || 'ossa/v0.4',
        ossa_name: manifest.metadata?.name || '',
      },
      ...(llm?.temperature != null ? { temperature: llm.temperature } : {}),
      ...(llm?.topP != null ? { top_p: llm.topP } : {}),
    };
  }

  /**
   * Generate Python code for OpenAI Assistants API usage
   */
  generatePythonCode(manifest: OssaAgent): string {
    const config = this.convert(manifest);
    const toolHandlers = (config.tools || [])
      .filter((t) => t.type === 'function' && t.function)
      .map(
        (t) => `
def handle_${this.sanitizeName(t.function!.name)}(arguments: dict) -> str:
    """Handle ${t.function!.name} tool call."""
    # Implement tool logic here
    return json.dumps({"result": "ok", "tool": "${t.function!.name}", "input": arguments})`
      )
      .join('\n');

    const toolDispatch = (config.tools || [])
      .filter((t) => t.type === 'function' && t.function)
      .map(
        (t) =>
          `        "${t.function!.name}": handle_${this.sanitizeName(t.function!.name)},`
      )
      .join('\n');

    return `"""
OpenAI Assistant: ${config.name}
Generated from OSSA manifest

Uses the OpenAI Assistants API v2.
"""

import json
import time
from openai import OpenAI

client = OpenAI()

# Tool handlers
${toolHandlers || '# No function tools defined'}

tool_handlers = {
${toolDispatch || '    # No function tools'}
}

# Create assistant
assistant = client.beta.assistants.create(
    model="${config.model}",
    name="${config.name}",
    description="${config.description}",
    instructions="""${config.instructions}""",
    tools=${JSON.stringify(config.tools, null, 4)},
    metadata=${JSON.stringify(config.metadata)},${config.temperature != null ? `\n    temperature=${config.temperature},` : ''}
)

print(f"Created assistant: {assistant.id}")


def run_assistant(user_message: str) -> str:
    """Run the assistant with a user message and handle tool calls."""
    thread = client.beta.threads.create()
    client.beta.threads.messages.create(
        thread_id=thread.id,
        role="user",
        content=user_message,
    )

    run = client.beta.threads.runs.create(
        thread_id=thread.id,
        assistant_id=assistant.id,
    )

    # Poll for completion
    while True:
        run = client.beta.threads.runs.retrieve(
            thread_id=thread.id,
            run_id=run.id,
        )

        if run.status == "completed":
            break
        elif run.status == "requires_action":
            tool_outputs = []
            for call in run.required_action.submit_tool_outputs.tool_calls:
                handler = tool_handlers.get(call.function.name)
                if handler:
                    args = json.loads(call.function.arguments)
                    output = handler(args)
                else:
                    output = json.dumps({"error": f"Unknown tool: {call.function.name}"})
                tool_outputs.append({"tool_call_id": call.id, "output": output})

            client.beta.threads.runs.submit_tool_outputs(
                thread_id=thread.id,
                run_id=run.id,
                tool_outputs=tool_outputs,
            )
        elif run.status in ("failed", "cancelled", "expired"):
            return f"Run {run.status}: {run.last_error}"
        else:
            time.sleep(1)

    # Get messages
    messages = client.beta.threads.messages.list(thread_id=thread.id)
    for msg in messages.data:
        if msg.role == "assistant":
            for block in msg.content:
                if block.type == "text":
                    return block.text.value
    return ""


if __name__ == "__main__":
    result = run_assistant("Hello! What can you help me with?")
    print(result)
`;
  }

  /**
   * Generate TypeScript code for OpenAI Assistants API usage
   */
  generateTypeScriptCode(manifest: OssaAgent): string {
    const config = this.convert(manifest);

    return `/**
 * OpenAI Assistant: ${config.name}
 * Generated from OSSA manifest
 */

import OpenAI from 'openai';

const openai = new OpenAI();

/**
 * Create the assistant
 */
async function createAssistant() {
  return openai.beta.assistants.create({
    model: '${config.model}',
    name: '${config.name}',
    description: '${config.description}',
    instructions: \`${config.instructions}\`,
    tools: ${JSON.stringify(config.tools, null, 4)},
    metadata: ${JSON.stringify(config.metadata)},${config.temperature != null ? `\n    temperature: ${config.temperature},` : ''}
  });
}

/**
 * Tool handlers
 */
const toolHandlers: Record<string, (args: Record<string, unknown>) => Promise<string>> = {
${(config.tools || [])
  .filter((t) => t.type === 'function' && t.function)
  .map(
    (t) =>
      `  '${t.function!.name}': async (args) => {
    // Implement tool logic here
    return JSON.stringify({ result: 'ok', tool: '${t.function!.name}', input: args });
  },`
  )
  .join('\n')}
};

/**
 * Run assistant with a message
 */
async function runAssistant(assistantId: string, userMessage: string): Promise<string> {
  const thread = await openai.beta.threads.create();

  await openai.beta.threads.messages.create(thread.id, {
    role: 'user',
    content: userMessage,
  });

  let run = await openai.beta.threads.runs.create(thread.id, {
    assistant_id: assistantId,
  });

  while (true) {
    run = await openai.beta.threads.runs.retrieve(thread.id, run.id);

    if (run.status === 'completed') break;

    if (run.status === 'requires_action') {
      const toolCalls = run.required_action?.submit_tool_outputs?.tool_calls || [];
      const toolOutputs = await Promise.all(
        toolCalls.map(async (call) => {
          const handler = toolHandlers[call.function.name];
          const args = JSON.parse(call.function.arguments);
          const output = handler
            ? await handler(args)
            : JSON.stringify({ error: \`Unknown tool: \${call.function.name}\` });
          return { tool_call_id: call.id, output };
        })
      );

      await openai.beta.threads.runs.submitToolOutputs(thread.id, run.id, {
        tool_outputs: toolOutputs,
      });
    } else if (['failed', 'cancelled', 'expired'].includes(run.status)) {
      throw new Error(\`Run \${run.status}: \${run.last_error?.message}\`);
    } else {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  const messages = await openai.beta.threads.messages.list(thread.id);
  for (const msg of messages.data) {
    if (msg.role === 'assistant') {
      for (const block of msg.content) {
        if (block.type === 'text') return block.text.value;
      }
    }
  }
  return '';
}

async function main() {
  const assistant = await createAssistant();
  console.log('Created assistant:', assistant.id);

  const result = await runAssistant(assistant.id, 'Hello! What can you help me with?');
  console.log(result);
}

main().catch(console.error);
`;
  }

  /**
   * Convert OSSA tools to OpenAI function definitions
   */
  private convertTools(tools: unknown): OpenAIToolDefinition[] {
    if (!tools || !Array.isArray(tools)) {
      return [];
    }

    return tools
      .map((tool): OpenAIToolDefinition | null => {
        if (typeof tool === 'string') {
          return {
            type: 'function',
            function: {
              name: tool,
              description: `Tool: ${tool}`,
              parameters: { type: 'object', properties: {} },
            },
          };
        }

        if (tool && typeof tool === 'object') {
          const toolObj = tool as Record<string, unknown>;
          return {
            type: 'function',
            function: {
              name: (toolObj.name as string) || 'unknown',
              description:
                (toolObj.description as string) || `Tool: ${toolObj.name}`,
              parameters: (toolObj.inputSchema as Record<string, unknown>) ||
                (toolObj.input_schema as Record<string, unknown>) ||
                (toolObj.parameters as Record<string, unknown>) || {
                  type: 'object',
                  properties: {},
                },
            },
          };
        }

        return null;
      })
      .filter((t): t is OpenAIToolDefinition => t !== null);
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
