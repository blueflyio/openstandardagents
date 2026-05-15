/**
 * OSSA Centralized Model Resolver
 * Maps OSSA manifest LLM configurations to valid provider-specific model IDs.
 */

export type ModelProvider = 'anthropic' | 'openai' | 'google' | 'mistral' | 'cohere' | 'local' | string;

export interface ModelResolutionContext {
  provider?: ModelProvider;
  model?: string;
  family?: 'sonnet' | 'opus' | 'haiku' | string;
  tier?: 'default' | 'fast' | 'reasoning' | 'cheapest' | 'fallback' | string;
}

/**
 * Valid Anthropic model allowlist
 */
export const ANTHROPIC_VALID_MODELS = [
  'claude-sonnet-4-6',
  'claude-opus-4-7',
  'claude-haiku-4-5-20251001',
  'claude-3-5-sonnet-20241022',
  'claude-3-5-sonnet-20240620',
  'claude-3-opus-20240229',
  'claude-3-haiku-20240307',
  'claude-3-5-haiku-20241022',
  'claude-3-7-sonnet-20250219'
];

/**
 * Resolves an Anthropic model ID based on the OSSA configuration.
 * Adheres to the strict 2026/future mappings required by Bluefly platform.
 */
export function resolveAnthropicModel(modelStr?: string): string {
  if (!modelStr) return 'claude-sonnet-4-6';

  // Explicit override if it's already in the valid allowlist
  if (ANTHROPIC_VALID_MODELS.includes(modelStr)) {
    return modelStr;
  }

  // Handle old/deprecated/date-pinned hardcoded IDs that shouldn't be emitted
  if (modelStr.includes('claude-sonnet-4-20250514')) return 'claude-sonnet-4-6';
  if (modelStr.includes('claude-opus-4-20250514')) return 'claude-opus-4-7';

  // Map common model patterns
  const lower = modelStr.toLowerCase();
  if (lower.includes('opus')) return 'claude-opus-4-7';
  if (lower.includes('haiku')) return 'claude-haiku-4-5-20251001';
  if (lower.includes('sonnet')) return 'claude-sonnet-4-6';
  
  // If we get an unknown model string, emit a clear error for strict validation
  // However, for pure fallback safety, we could throw an error if strict.
  // The requirements say: "emit clear error if manifest asks for unknown provider/model"
  if (lower.includes('claude')) {
    throw new Error(`Unknown or deprecated Anthropic model ID requested: "${modelStr}". Please use claude-sonnet-4-6, claude-opus-4-7, or claude-haiku-4-5-20251001.`);
  }

  // Default fallback
  return 'claude-sonnet-4-6';
}

/**
 * Main resolver function that can handle multiple providers in the future.
 */
export function resolveModel(llmConfig: Record<string, unknown> | undefined | string): string {
  if (!llmConfig) return resolveAnthropicModel();

  if (typeof llmConfig === 'string') {
    return resolveAnthropicModel(llmConfig);
  }

  const provider = (llmConfig.provider as string) || 'anthropic';
  const model = (llmConfig.model as string) || (llmConfig.primary as string);

  if (provider === 'anthropic' || provider === 'claude' || provider === 'litellm') {
    // liteLLM might wrap it, but the underlying strings typically follow Claude conventions
    return resolveAnthropicModel(model);
  }

  // Placeholder for other providers, return the string as-is or throw
  if (model) return model;
  
  throw new Error(`Unknown model configuration for provider: ${provider}`);
}
