/**
 * AutoGen Converter
 * Converts OSSA manifest to Microsoft AutoGen agent definition
 *
 * Generates AutoGen v0.4+ AssistantAgent config with:
 * - System message from OSSA role
 * - LLM config with model routing
 * - Tool definitions mapped from OSSA tools
 * - Multi-agent team support from workflow steps
 */

import type { OssaAgent } from '../../types/index.js';

export interface AutoGenAgentConfig {
  name: string;
  description: string;
  system_message: string;
  llm_config: {
    config_list: Array<{
      model: string;
      api_type: string;
      api_key?: string;
    }>;
    temperature?: number;
    max_tokens?: number;
  };
  tools?: AutoGenToolConfig[];
  code_execution_config?: {
    work_dir: string;
    use_docker: boolean;
  };
}

export interface AutoGenToolConfig {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export interface AutoGenTeamConfig {
  agents: AutoGenAgentConfig[];
  group_chat?: {
    max_round: number;
    admin_name?: string;
    speaker_selection_method?: 'auto' | 'round_robin' | 'random';
  };
}

export class AutoGenConverter {
  /**
   * Convert OSSA agent to AutoGen agent config
   */
  convert(manifest: OssaAgent): AutoGenAgentConfig {
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          provider?: string;
          model?: string;
          temperature?: number;
          maxTokens?: number;
        }
      | undefined;

    const tools = this.convertTools(spec.tools);

    return {
      name: manifest.metadata?.name || 'agent',
      description: manifest.metadata?.description || '',
      system_message: (spec.role as string) || '',
      llm_config: {
        config_list: [
          {
            model: llm?.model || 'gpt-4',
            api_type:
              llm?.provider === 'anthropic' ? 'anthropic' : 'openai',
          },
        ],
        ...(llm?.temperature != null ? { temperature: llm.temperature } : {}),
        ...(llm?.maxTokens != null ? { max_tokens: llm.maxTokens } : {}),
      },
      ...(tools.length > 0 ? { tools } : {}),
    };
  }

  /**
   * Convert OSSA manifest to AutoGen multi-agent team config
   */
  convertTeam(manifest: OssaAgent): AutoGenTeamConfig {
    const spec = manifest.spec as Record<string, unknown>;
    const workflow = spec.workflow as
      | {
          steps?: Array<{
            id?: string;
            name?: string;
            agent?: string;
            description?: string;
          }>;
        }
      | undefined;

    const agents: AutoGenAgentConfig[] = [];

    if (workflow?.steps && workflow.steps.length > 0) {
      for (const step of workflow.steps) {
        const stepName = step.name || step.id || 'agent';
        agents.push({
          name: this.sanitizeName(stepName),
          description: step.description || stepName,
          system_message: `You are ${step.agent || stepName}. ${step.description || ''}`,
          llm_config: this.convert(manifest).llm_config,
        });
      }
    }

    if (agents.length === 0) {
      agents.push(this.convert(manifest));
    }

    return {
      agents,
      group_chat:
        agents.length > 1
          ? {
              max_round: agents.length * 3,
              speaker_selection_method: 'auto',
            }
          : undefined,
    };
  }

  /**
   * Generate Python code for AutoGen agent
   */
  generatePythonCode(manifest: OssaAgent): string {
    const config = this.convert(manifest);
    const team = this.convertTeam(manifest);
    const isMultiAgent = team.agents.length > 1;

    const toolRegistrations = (config.tools || [])
      .map(
        (tool) => `
@user_proxy.register_for_execution()
@${config.name}.register_for_llm(description="${tool.description}")
def ${this.sanitizeName(tool.name)}(${this.generateToolParams(tool)}):
    """${tool.description}"""
    # Implement tool logic here
    return {"result": "ok", "tool": "${tool.name}"}`
      )
      .join('\n');

    if (isMultiAgent) {
      const agentDefs = team.agents
        .map(
          (agent) => `${this.sanitizeName(agent.name)} = autogen.AssistantAgent(
    name="${agent.name}",
    system_message="""${agent.system_message}""",
    llm_config=llm_config,
)`
        )
        .join('\n\n');

      const agentNames = team.agents
        .map((a) => this.sanitizeName(a.name))
        .join(', ');

      return `"""
AutoGen Multi-Agent Team: ${manifest.metadata?.name || 'team'}
Generated from OSSA manifest
"""

import autogen

# LLM Configuration
llm_config = ${JSON.stringify(config.llm_config, null, 4)}

# User proxy agent
user_proxy = autogen.UserProxyAgent(
    name="user_proxy",
    human_input_mode="NEVER",
    max_consecutive_auto_reply=10,
    code_execution_config={"work_dir": "workspace", "use_docker": False},
)

# Define agents
${agentDefs}

# Group chat
group_chat = autogen.GroupChat(
    agents=[user_proxy, ${agentNames}],
    messages=[],
    max_round=${team.group_chat?.max_round || 12},
    speaker_selection_method="${team.group_chat?.speaker_selection_method || 'auto'}",
)

manager = autogen.GroupChatManager(
    groupchat=group_chat,
    llm_config=llm_config,
)

# Run
if __name__ == "__main__":
    user_proxy.initiate_chat(manager, message="Hello, please begin your task.")
`;
    }

    return `"""
AutoGen Agent: ${config.name}
Generated from OSSA manifest
"""

import autogen

# LLM Configuration
llm_config = ${JSON.stringify(config.llm_config, null, 4)}

# Create assistant agent
${config.name} = autogen.AssistantAgent(
    name="${config.name}",
    system_message="""${config.system_message}""",
    llm_config=llm_config,
)

# Create user proxy agent
user_proxy = autogen.UserProxyAgent(
    name="user_proxy",
    human_input_mode="NEVER",
    max_consecutive_auto_reply=10,
    code_execution_config={"work_dir": "workspace", "use_docker": False},
)
${toolRegistrations}

# Run
if __name__ == "__main__":
    user_proxy.initiate_chat(
        ${config.name},
        message="Hello! What can you help me with?",
    )
`;
  }

  /**
   * Convert OSSA tools to AutoGen tool definitions
   */
  private convertTools(tools: unknown): AutoGenToolConfig[] {
    if (!tools || !Array.isArray(tools)) {
      return [];
    }

    return tools.map((tool) => {
      if (typeof tool === 'string') {
        return {
          name: tool,
          description: `Tool: ${tool}`,
        };
      }

      if (tool && typeof tool === 'object') {
        const toolObj = tool as Record<string, unknown>;
        return {
          name: (toolObj.name as string) || 'unknown',
          description:
            (toolObj.description as string) || `Tool: ${toolObj.name}`,
          ...(toolObj.inputSchema || toolObj.input_schema || toolObj.parameters
            ? {
                parameters:
                  (toolObj.inputSchema as Record<string, unknown>) ||
                  (toolObj.input_schema as Record<string, unknown>) ||
                  (toolObj.parameters as Record<string, unknown>),
              }
            : {}),
        };
      }

      return { name: 'unknown', description: 'Unknown tool' };
    });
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

  /**
   * Generate Python function parameters from tool config
   */
  private generateToolParams(tool: AutoGenToolConfig): string {
    const params = tool.parameters;
    if (!params || typeof params !== 'object') {
      return 'input_data: str = ""';
    }

    const properties = (params as Record<string, unknown>).properties as
      | Record<string, { type?: string; description?: string }>
      | undefined;

    if (!properties) {
      return 'input_data: str = ""';
    }

    const required = new Set(
      ((params as Record<string, unknown>).required as string[]) || []
    );

    return Object.entries(properties)
      .map(([name, prop]) => {
        const pyType = this.jsonTypeToPython(prop.type);
        const isReq = required.has(name);
        return isReq ? `${name}: ${pyType}` : `${name}: ${pyType} = None`;
      })
      .join(', ');
  }

  /**
   * Map JSON Schema type to Python type hint
   */
  private jsonTypeToPython(type?: string): string {
    switch (type) {
      case 'string':
        return 'str';
      case 'integer':
        return 'int';
      case 'number':
        return 'float';
      case 'boolean':
        return 'bool';
      case 'array':
        return 'list';
      case 'object':
        return 'dict';
      default:
        return 'str';
    }
  }
}
