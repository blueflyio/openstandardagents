export type BuilderTemplateId = 'minimal' | 'full' | 'enterprise';

export interface BuilderToolEntry {
  name: string;
  type: 'builtin' | 'mcp';
  description: string;
  uri?: string;
}

export interface BuilderState {
  template: BuilderTemplateId;
  name: string;
  namespace: string;
  version: string;
  description: string;
  llmProvider: string;
  llmModel: string;
  temperature: number;
  maxTokens: number;
  fallbackProvider?: string;
  fallbackModel?: string;
  costTracking?: boolean;
  tools: BuilderToolEntry[];
  contentFiltering?: boolean;
  piiDetection?: boolean;
  guardrails?: string[];
  complianceFrameworks?: string[];
  autonomyLevel: number;
  requireApproval?: boolean;
  approvalActions?: string[];
  maxCostPerTask?: number;
  maxExecutionTime?: number;
  resourceLimits?: {
    cpu?: string;
    memory?: string;
  };
}

export interface BuilderManifest {
  apiVersion?: string;
  kind?: string;
  metadata?: {
    name: string;
    version?: string;
    description?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec?: {
    role: string;
    llm?: {
      provider: string;
      model: string;
      temperature?: number;
      maxTokens?: number;
      fallback?: {
        provider: string;
        model: string;
      };
      costTracking?: boolean;
    };
    tools?: BuilderToolEntry[];
    safety?: {
      contentFiltering?: boolean;
      piiDetection?: boolean;
      guardrails?: string[];
    };
    compliance?: {
      frameworks?: string[];
    };
    autonomy?: {
      level: number;
      requireApproval?: boolean;
      approvalActions?: string[];
    };
    constraints?: {
      maxCostPerTask?: number;
      maxExecutionTime?: number;
      resourceLimits?: {
        cpu?: string;
        memory?: string;
      };
    };
    observability?: {
      tracing?: boolean;
      metrics?: boolean;
      logging?: boolean;
    };
  };
}

export interface BuilderProvider {
  id: string;
  name: string;
  models: string[];
}

export interface BuilderToolPreset {
  id: string;
  name: string;
  tools: BuilderToolEntry[];
}

export interface BuilderAutonomyLevel {
  value: number;
  label: string;
  description: string;
}

export interface BuilderComplianceFramework {
  id: string;
  name: string;
}

export interface BuilderStepDefinition {
  id: string;
  label: string;
  description: string;
}

export interface BuilderTemplate {
  id: BuilderTemplateId;
  name: string;
  description: string;
  defaults: Partial<BuilderState>;
}

export interface BuilderValidationMessage {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface BuilderValidationResult {
  valid: boolean;
  errors: BuilderValidationMessage[];
  score: number;
  manifest?: BuilderManifest;
}

export interface BuilderScoreBreakdown {
  score: number;
  max: number;
  label: string;
}

export interface BuilderScoreResult {
  score: number;
  max: number;
  breakdown: Record<string, BuilderScoreBreakdown>;
  suggestions: string[];
}

export interface BuilderValidationOptions {
  schema?: Record<string, unknown>;
}

export type BuilderManifestInput = BuilderManifest | string;
