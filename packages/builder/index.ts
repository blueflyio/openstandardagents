import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import schemaV04 from '../../spec/v0.4/agent.schema.json';
import { parse, stringify } from 'yaml';
import type { OssaAgent } from '../types/index.js';
import {
  AUTONOMY_LEVELS,
  BUILDER_TEMPLATES,
  COMPLIANCE_FRAMEWORKS,
  LLM_PROVIDERS,
  QUICK_BUILDER_STEPS,
  TOOL_PRESETS,
} from './constants.js';
import type {
  BuilderManifestInput,
  BuilderManifest,
  BuilderScoreBreakdown,
  BuilderScoreResult,
  BuilderState,
  BuilderStepDefinition,
  BuilderTemplate,
  BuilderValidationMessage,
  BuilderValidationOptions,
  BuilderValidationResult,
} from './types.js';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

export {
  AUTONOMY_LEVELS,
  BUILDER_TEMPLATES,
  COMPLIANCE_FRAMEWORKS,
  LLM_PROVIDERS,
  QUICK_BUILDER_STEPS,
  TOOL_PRESETS,
};
export type * from './types.js';

export function getBuilderSchema(version = '0.4'): Record<string, unknown> {
  if (!version.startsWith('0.4')) {
    return schemaV04 as Record<string, unknown>;
  }
  return schemaV04 as Record<string, unknown>;
}

export function getBuilderStepDefinitions(mode: string = 'quick'): readonly BuilderStepDefinition[] {
  if (mode === 'quick' || mode === 'guided') {
    return QUICK_BUILDER_STEPS;
  }
  return QUICK_BUILDER_STEPS;
}

export function getBuilderTemplates(): readonly BuilderTemplate[] {
  return BUILDER_TEMPLATES;
}

export function getDefaultBuilderState(templateId: BuilderState['template'] = 'minimal'): BuilderState {
  const template = BUILDER_TEMPLATES.find((entry) => entry.id === templateId) ?? BUILDER_TEMPLATES[0];
  return {
    template: template.id,
    name: '',
    namespace: 'default',
    version: '0.1.0',
    description: '',
    llmProvider: 'anthropic',
    llmModel: 'claude-sonnet-4-5-20250514',
    temperature: 0.7,
    maxTokens: 4096,
    fallbackProvider: '',
    fallbackModel: '',
    costTracking: false,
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
    resourceLimits: { cpu: '1', memory: '512Mi' },
    ...template.defaults,
  };
}

export function applyBuilderTemplate(
  state: BuilderState,
  templateId: BuilderState['template'],
): BuilderState {
  const defaults = getDefaultBuilderState(templateId);
  return {
    ...defaults,
    name: state.name,
    namespace: state.namespace,
    version: state.version,
    description: state.description,
  };
}

export function generateManifestFromBuilderState(state: BuilderState): BuilderManifest {
  const manifest: BuilderManifest = {
    apiVersion: 'ossa/v0.4',
    kind: 'Agent',
    metadata: {
      name: state.name || 'my-agent',
      version: state.version || '0.1.0',
      description: state.description || 'An OSSA agent',
      labels: state.namespace ? { namespace: state.namespace } : {},
      annotations: {},
    },
    spec: {
      role: state.description || 'You are a helpful AI assistant.',
      llm: {
        provider: state.llmProvider,
        model: state.llmModel,
        temperature: state.temperature,
        maxTokens: state.maxTokens,
      },
    },
  };

  if (state.fallbackProvider && state.fallbackModel) {
    manifest.spec!.llm!.fallback = {
      provider: state.fallbackProvider,
      model: state.fallbackModel,
    };
  }

  if (state.costTracking) {
    manifest.spec!.llm!.costTracking = true;
  }

  if (state.tools.length > 0) {
    manifest.spec!.tools = state.tools.map((tool) => ({
      name: tool.name,
      type: tool.type,
      description: tool.description,
      ...(tool.uri ? { uri: tool.uri } : {}),
    }));
  }

  if (state.contentFiltering || state.piiDetection || (state.guardrails?.length ?? 0) > 0) {
    manifest.spec!.safety = {
      ...(state.contentFiltering ? { contentFiltering: true } : {}),
      ...(state.piiDetection ? { piiDetection: true } : {}),
      ...((state.guardrails?.length ?? 0) > 0 ? { guardrails: state.guardrails } : {}),
    };
  }

  if ((state.complianceFrameworks?.length ?? 0) > 0) {
    manifest.spec!.compliance = {
      frameworks: state.complianceFrameworks,
    };
  }

  if (state.autonomyLevel > 0) {
    manifest.spec!.autonomy = {
      level: state.autonomyLevel,
      ...(state.requireApproval ? { requireApproval: true } : {}),
      ...((state.approvalActions?.length ?? 0) > 0 ? { approvalActions: state.approvalActions } : {}),
    };
  }

  if ((state.maxCostPerTask ?? 0) > 0 || (state.maxExecutionTime ?? 0) > 0 || state.resourceLimits?.cpu || state.resourceLimits?.memory) {
    manifest.spec!.constraints = {
      ...((state.maxCostPerTask ?? 0) > 0 ? { maxCostPerTask: state.maxCostPerTask } : {}),
      ...((state.maxExecutionTime ?? 0) > 0 ? { maxExecutionTime: state.maxExecutionTime } : {}),
      ...(state.resourceLimits?.cpu || state.resourceLimits?.memory
        ? {
            resourceLimits: {
              ...(state.resourceLimits?.cpu ? { cpu: state.resourceLimits.cpu } : {}),
              ...(state.resourceLimits?.memory ? { memory: state.resourceLimits.memory } : {}),
            },
          }
        : {}),
    };
  }

  if (state.template === 'enterprise') {
    manifest.spec!.observability = {
      tracing: true,
      metrics: true,
      logging: true,
    };
  }

  return manifest;
}

export function serializeManifest(manifest: OssaAgent, format: 'yaml' | 'json' = 'yaml'): string {
  if (format === 'json') {
    return JSON.stringify(manifest, null, 2);
  }
  return stringify(manifest, {
    indent: 2,
    lineWidth: 120,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
  });
}

export function validateManifest(
  manifestOrYaml: BuilderManifestInput,
  options: BuilderValidationOptions = {},
): BuilderValidationResult {
  const manifest = normalizeManifest(manifestOrYaml);
  const schema = options.schema ?? getBuilderSchema();
  const validate = ajv.compile(schema);
  const valid = validate(manifest);

  const errors: BuilderValidationMessage[] = (validate.errors ?? []).map((error) => ({
    path: error.instancePath || '/',
    message: error.message || 'Unknown validation error',
    severity: 'error',
  }));

  const score = buildScore(manifest).score;

  return {
    valid,
    errors,
    score,
    ...(valid ? { manifest } : {}),
  };
}

export function scoreManifest(manifestOrYaml: BuilderManifestInput): BuilderScoreResult {
  const manifest = normalizeManifest(manifestOrYaml);
  return buildScore(manifest);
}

function normalizeManifest(input: BuilderManifestInput): BuilderManifest {
  if (typeof input === 'string') {
    const parsed = parse(input);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Manifest must parse to an object');
    }
    return parsed as BuilderManifest;
  }
  return input;
}

function buildScore(manifest: BuilderManifest): BuilderScoreResult {
  const metadata = manifest.metadata;
  const spec = manifest.spec;
  const breakdown: Record<string, BuilderScoreBreakdown> = {
    metadata: {
      label: 'Metadata',
      max: 20,
      score: metadata?.name && metadata.version && metadata.description ? 20 : metadata?.name ? 10 : 0,
    },
    llm: {
      label: 'LLM',
      max: 15,
      score: spec?.llm ? 15 : 0,
    },
    tools: {
      label: 'Tools',
      max: 15,
      score: Array.isArray(spec?.tools) && spec.tools.length > 0 ? 15 : 0,
    },
    safety: {
      label: 'Safety',
      max: 15,
      score: spec?.safety ? 15 : 0,
    },
    autonomy: {
      label: 'Autonomy',
      max: 10,
      score: spec?.autonomy ? 10 : 0,
    },
    observability: {
      label: 'Observability',
      max: 10,
      score: spec?.observability ? 10 : 0,
    },
    compliance: {
      label: 'Compliance',
      max: 10,
      score: spec?.compliance ? 10 : 0,
    },
    constraints: {
      label: 'Constraints',
      max: 5,
      score: spec?.constraints ? 5 : 0,
    },
  };

  const score = Object.values(breakdown).reduce((total, section) => total + section.score, 0);
  const suggestions: string[] = [];
  if (!spec?.tools || spec.tools.length === 0) {
    suggestions.push('Add at least one tool or MCP integration.');
  }
  if (!spec?.safety) {
    suggestions.push('Add safety guardrails or content filtering.');
  }
  if (!spec?.compliance) {
    suggestions.push('Declare compliance frameworks if the agent handles sensitive work.');
  }

  return {
    score,
    max: 100,
    breakdown,
    suggestions,
  };
}
