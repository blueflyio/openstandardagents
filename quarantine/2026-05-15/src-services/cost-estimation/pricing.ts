/**
 * OSSA Cost Estimation - Pricing Database
 *
 * Re-exports from the unified pricing source of truth.
 * This file exists for backward compatibility — new code should import from
 * src/services/pricing/model-pricing.ts directly.
 */

import {
  MODEL_PRICING_UNIFIED,
  findPricing,
  getProviderModels,
  getDefaultModel as getDefaultModelUnified,
  type UnifiedModelPricing,
} from '../pricing/model-pricing.js';

export interface ModelPricing {
  provider: string;
  model: string;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  contextWindow: number;
  description?: string;
}

/** Adapts unified pricing to the legacy ModelPricing shape */
function toLegacy(u: UnifiedModelPricing): ModelPricing {
  return {
    provider: u.provider,
    model: u.model,
    inputPricePerMillion: u.inputPer1M,
    outputPricePerMillion: u.outputPer1M,
    contextWindow: u.contextWindow,
    description: u.description,
  };
}

export const MODEL_PRICING: Record<string, ModelPricing> = Object.fromEntries(
  Object.entries(MODEL_PRICING_UNIFIED).map(([k, v]) => [k, toLegacy(v)])
);

export function findModelPricing(modelName: string): ModelPricing | null {
  const result = findPricing(modelName);
  return result ? toLegacy(result) : null;
}

export function getModelsByProvider(provider: string): ModelPricing[] {
  return getProviderModels(provider).map(toLegacy);
}

export function getDefaultModel(provider: string): ModelPricing | null {
  const result = getDefaultModelUnified(provider);
  return result ? toLegacy(result) : null;
}
