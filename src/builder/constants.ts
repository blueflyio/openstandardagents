import type {
  BuilderAutonomyLevel,
  BuilderComplianceFramework,
  BuilderProvider,
  BuilderStepDefinition,
  BuilderTemplate,
  BuilderToolPreset,
} from './types.js';

export const LLM_PROVIDERS: readonly BuilderProvider[] = [
  { id: 'anthropic', name: 'Anthropic', models: ['claude-sonnet-4-5-20250514', 'claude-opus-4-0-20250514', 'claude-haiku-4-5-20251001'] },
  { id: 'openai', name: 'OpenAI', models: ['gpt-4o', 'gpt-4o-mini', 'o1', 'o3-mini'] },
  { id: 'google', name: 'Google', models: ['gemini-2.0-flash', 'gemini-2.0-pro', 'gemini-1.5-pro'] },
  { id: 'mistral', name: 'Mistral', models: ['mistral-large-latest', 'mistral-medium-latest', 'codestral-latest'] },
  { id: 'meta', name: 'Meta (Ollama)', models: ['llama3.3:70b', 'llama3.2:8b', 'llama3.1:405b'] },
  { id: 'cohere', name: 'Cohere', models: ['command-r-plus', 'command-r'] },
] as const;

export const TOOL_PRESETS: Readonly<Record<string, BuilderToolPreset>> = {
  'web-search': {
    id: 'web-search',
    name: 'Web Search',
    tools: [{ name: 'web_search', type: 'builtin', description: 'Search the web for information' }],
  },
  'code-execution': {
    id: 'code-execution',
    name: 'Code Execution',
    tools: [{ name: 'code_interpreter', type: 'builtin', description: 'Execute code in a sandbox' }],
  },
  'file-operations': {
    id: 'file-operations',
    name: 'File Operations',
    tools: [
      { name: 'file_read', type: 'builtin', description: 'Read file contents' },
      { name: 'file_write', type: 'builtin', description: 'Write to files' },
    ],
  },
  'mcp-filesystem': {
    id: 'mcp-filesystem',
    name: 'MCP Filesystem',
    tools: [{ name: 'mcp_filesystem', type: 'mcp', description: 'MCP filesystem server', uri: 'npx @modelcontextprotocol/server-filesystem' }],
  },
  'mcp-github': {
    id: 'mcp-github',
    name: 'MCP GitHub',
    tools: [{ name: 'mcp_github', type: 'mcp', description: 'MCP GitHub integration', uri: 'npx @modelcontextprotocol/server-github' }],
  },
} as const;

export const AUTONOMY_LEVELS: readonly BuilderAutonomyLevel[] = [
  { value: 1, label: 'Supervised', description: 'Human approval required for every action' },
  { value: 2, label: 'Semi-Autonomous', description: 'Human approval for destructive actions only' },
  { value: 3, label: 'Autonomous', description: 'Agent acts independently within constraints' },
  { value: 4, label: 'Fully Autonomous', description: 'No human intervention, self-healing' },
] as const;

export const COMPLIANCE_FRAMEWORKS: readonly BuilderComplianceFramework[] = [
  { id: 'soc2', name: 'SOC 2 Type II' },
  { id: 'gdpr', name: 'GDPR' },
  { id: 'hipaa', name: 'HIPAA' },
  { id: 'iso27001', name: 'ISO 27001' },
  { id: 'pci-dss', name: 'PCI DSS' },
] as const;

export const QUICK_BUILDER_STEPS: readonly BuilderStepDefinition[] = [
  { id: 'template', label: 'Template', description: 'Pick a template and set identity' },
  { id: 'llm', label: 'LLM', description: 'Configure language model' },
  { id: 'tools', label: 'Tools', description: 'Add tools and MCP servers' },
  { id: 'safety', label: 'Safety', description: 'Content filtering and compliance' },
  { id: 'autonomy', label: 'Autonomy', description: 'Autonomy level and constraints' },
  { id: 'review', label: 'Review', description: 'Validate and export' },
] as const;

export const BUILDER_TEMPLATES: readonly BuilderTemplate[] = [
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Lean template for a basic OSSA agent.',
    defaults: {
      template: 'minimal',
      llmProvider: 'anthropic',
      llmModel: 'claude-sonnet-4-5-20250514',
      temperature: 0.7,
      maxTokens: 4096,
      tools: [],
      contentFiltering: false,
      piiDetection: false,
      guardrails: [],
      complianceFrameworks: [],
      autonomyLevel: 1,
      requireApproval: true,
      approvalActions: ['all'],
      maxCostPerTask: 0,
      maxExecutionTime: 300,
      costTracking: false,
    },
  },
  {
    id: 'full',
    name: 'Full',
    description: 'Balanced template with common tools and safety defaults.',
    defaults: {
      template: 'full',
      llmProvider: 'anthropic',
      llmModel: 'claude-sonnet-4-5-20250514',
      temperature: 0.5,
      maxTokens: 8192,
      tools: [
        { name: 'web_search', type: 'builtin', description: 'Search the web for information' },
        { name: 'code_interpreter', type: 'builtin', description: 'Execute code in a sandbox' },
      ],
      contentFiltering: true,
      piiDetection: true,
      guardrails: ['no-harmful-content', 'no-pii-leakage'],
      complianceFrameworks: [],
      autonomyLevel: 2,
      requireApproval: true,
      approvalActions: ['destructive', 'external-api'],
      maxCostPerTask: 1,
      maxExecutionTime: 600,
      costTracking: true,
    },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Highest-guardrail template with observability defaults.',
    defaults: {
      template: 'enterprise',
      llmProvider: 'anthropic',
      llmModel: 'claude-opus-4-0-20250514',
      temperature: 0.3,
      maxTokens: 16384,
      fallbackProvider: 'openai',
      fallbackModel: 'gpt-4o',
      tools: [
        { name: 'web_search', type: 'builtin', description: 'Search the web for information' },
        { name: 'code_interpreter', type: 'builtin', description: 'Execute code in a sandbox' },
        { name: 'file_read', type: 'builtin', description: 'Read file contents' },
        { name: 'file_write', type: 'builtin', description: 'Write to files' },
      ],
      contentFiltering: true,
      piiDetection: true,
      guardrails: ['no-harmful-content', 'no-pii-leakage', 'audit-all-actions', 'rate-limit-external'],
      complianceFrameworks: ['soc2'],
      autonomyLevel: 2,
      requireApproval: true,
      approvalActions: ['destructive', 'external-api', 'cost-threshold'],
      maxCostPerTask: 5,
      maxExecutionTime: 1800,
      costTracking: true,
    },
  },
] as const;
