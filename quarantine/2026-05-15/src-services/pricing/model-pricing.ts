/**
 * Unified Model Pricing — Single Source of Truth
 *
 * All prices in USD per 1M tokens.
 * This replaces the duplicate pricing in:
 *   - src/services/cost-estimation/pricing.ts (per 1M)
 *   - src/services/validation/cost-estimator.ts (per 1K — different unit!)
 *
 * Both consumers should import from here.
 */

export interface UnifiedModelPricing {
  provider: string;
  model: string;
  inputPer1M: number;
  outputPer1M: number;
  contextWindow: number;
  description?: string;
}

export const MODEL_PRICING_UNIFIED: Record<string, UnifiedModelPricing> = {
  // Anthropic
  'claude-opus-4': {
    provider: 'anthropic',
    model: 'claude-opus-4',
    inputPer1M: 15.0,
    outputPer1M: 75.0,
    contextWindow: 200000,
  },
  'claude-sonnet-4': {
    provider: 'anthropic',
    model: 'claude-sonnet-4',
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    contextWindow: 200000,
  },
  'claude-haiku-4': {
    provider: 'anthropic',
    model: 'claude-haiku-4',
    inputPer1M: 0.80,
    outputPer1M: 4.0,
    contextWindow: 200000,
  },
  'claude-3-opus': {
    provider: 'anthropic',
    model: 'claude-3-opus-20240229',
    inputPer1M: 15.0,
    outputPer1M: 75.0,
    contextWindow: 200000,
  },
  'claude-3-sonnet': {
    provider: 'anthropic',
    model: 'claude-3-sonnet-20240229',
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    contextWindow: 200000,
  },
  'claude-3-haiku': {
    provider: 'anthropic',
    model: 'claude-3-haiku-20240307',
    inputPer1M: 0.25,
    outputPer1M: 1.25,
    contextWindow: 200000,
  },

  // OpenAI
  'gpt-4o': {
    provider: 'openai',
    model: 'gpt-4o',
    inputPer1M: 2.50,
    outputPer1M: 10.0,
    contextWindow: 128000,
  },
  'gpt-4o-mini': {
    provider: 'openai',
    model: 'gpt-4o-mini',
    inputPer1M: 0.15,
    outputPer1M: 0.60,
    contextWindow: 128000,
  },
  'gpt-4-turbo': {
    provider: 'openai',
    model: 'gpt-4-turbo',
    inputPer1M: 10.0,
    outputPer1M: 30.0,
    contextWindow: 128000,
  },
  'gpt-4': {
    provider: 'openai',
    model: 'gpt-4',
    inputPer1M: 30.0,
    outputPer1M: 60.0,
    contextWindow: 8192,
  },
  'gpt-3.5-turbo': {
    provider: 'openai',
    model: 'gpt-3.5-turbo',
    inputPer1M: 0.50,
    outputPer1M: 1.50,
    contextWindow: 16385,
  },
  'o1-preview': {
    provider: 'openai',
    model: 'o1-preview',
    inputPer1M: 15.0,
    outputPer1M: 60.0,
    contextWindow: 128000,
  },
  'o1-mini': {
    provider: 'openai',
    model: 'o1-mini',
    inputPer1M: 3.0,
    outputPer1M: 12.0,
    contextWindow: 128000,
  },

  // Google
  'gemini-1.5-pro': {
    provider: 'google',
    model: 'gemini-1.5-pro',
    inputPer1M: 1.25,
    outputPer1M: 5.0,
    contextWindow: 1000000,
  },
  'gemini-1.5-flash': {
    provider: 'google',
    model: 'gemini-1.5-flash',
    inputPer1M: 0.075,
    outputPer1M: 0.30,
    contextWindow: 1000000,
  },
  'gemini-pro': {
    provider: 'google',
    model: 'gemini-pro',
    inputPer1M: 0.50,
    outputPer1M: 1.50,
    contextWindow: 32000,
  },

  // Cohere
  'command-r-plus': {
    provider: 'cohere',
    model: 'command-r-plus',
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    contextWindow: 128000,
  },
  'command-r': {
    provider: 'cohere',
    model: 'command-r',
    inputPer1M: 0.50,
    outputPer1M: 1.50,
    contextWindow: 128000,
  },

  // Mistral
  'mistral-large': {
    provider: 'mistral',
    model: 'mistral-large',
    inputPer1M: 4.0,
    outputPer1M: 12.0,
    contextWindow: 128000,
  },
  'mistral-small': {
    provider: 'mistral',
    model: 'mistral-small',
    inputPer1M: 1.0,
    outputPer1M: 3.0,
    contextWindow: 128000,
  },

  // AWS Bedrock (same underlying models, listed for provider matching)
  'bedrock-claude-3-opus': {
    provider: 'aws-bedrock',
    model: 'anthropic.claude-3-opus',
    inputPer1M: 15.0,
    outputPer1M: 75.0,
    contextWindow: 200000,
  },
  'bedrock-claude-3-sonnet': {
    provider: 'aws-bedrock',
    model: 'anthropic.claude-3-sonnet',
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    contextWindow: 200000,
  },
};

/**
 * Find pricing for a model (case-insensitive, fuzzy matching).
 * Handles version suffixes like claude-sonnet-4-20250514.
 */
export function findPricing(modelName: string): UnifiedModelPricing | null {
  const normalized = modelName.toLowerCase().trim();

  // Exact match
  if (MODEL_PRICING_UNIFIED[normalized]) {
    return MODEL_PRICING_UNIFIED[normalized];
  }

  // Strip date suffix (e.g., -20250514, -20240229)
  const withoutDate = normalized.replace(/-20\d{6}$/, '');
  if (MODEL_PRICING_UNIFIED[withoutDate]) {
    return MODEL_PRICING_UNIFIED[withoutDate];
  }

  // Fuzzy: check if any key is a substring of the input or vice versa
  for (const [key, pricing] of Object.entries(MODEL_PRICING_UNIFIED)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return pricing;
    }
  }

  return null;
}

/**
 * Get all models for a given provider.
 */
export function getProviderModels(provider: string): UnifiedModelPricing[] {
  const normalized = provider.toLowerCase().trim();
  return Object.values(MODEL_PRICING_UNIFIED).filter(
    p => p.provider.toLowerCase() === normalized,
  );
}

/**
 * Get the default (recommended) model for a provider.
 */
export function getDefaultModel(provider: string): UnifiedModelPricing | null {
  const defaults: Record<string, string> = {
    openai: 'gpt-4o',
    anthropic: 'claude-sonnet-4',
    google: 'gemini-1.5-flash',
    'aws-bedrock': 'bedrock-claude-3-sonnet',
    cohere: 'command-r-plus',
    mistral: 'mistral-large',
  };

  const key = defaults[provider.toLowerCase().trim()];
  return key ? MODEL_PRICING_UNIFIED[key] ?? null : null;
}

/**
 * Convert per-1M pricing to per-1K (for backward compatibility with cost-estimator.ts).
 */
export function toPer1K(pricing: UnifiedModelPricing): { input: number; output: number } {
  return {
    input: pricing.inputPer1M / 1000,
    output: pricing.outputPer1M / 1000,
  };
}
