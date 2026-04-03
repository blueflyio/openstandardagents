/**
 * Unified Model Pricing Tests
 *
 * Single source of truth for LLM model pricing.
 * All prices in USD per 1M tokens.
 */

import {
  MODEL_PRICING_UNIFIED,
  findPricing,
  getProviderModels,
  getDefaultModel,
  toPer1K,
  type UnifiedModelPricing,
} from '../../../../src/services/pricing/model-pricing.js';

describe('Unified Model Pricing', () => {
  describe('MODEL_PRICING_UNIFIED', () => {
    it('should have all prices in USD per 1M tokens', () => {
      for (const [key, pricing] of Object.entries(MODEL_PRICING_UNIFIED)) {
        expect(pricing.inputPer1M).toBeGreaterThanOrEqual(0);
        expect(pricing.outputPer1M).toBeGreaterThanOrEqual(0);
        expect(typeof pricing.inputPer1M).toBe('number');
        expect(typeof pricing.outputPer1M).toBe('number');
      }
    });

    it('should include current Anthropic models', () => {
      expect(MODEL_PRICING_UNIFIED['claude-opus-4']).toBeDefined();
      expect(MODEL_PRICING_UNIFIED['claude-sonnet-4']).toBeDefined();
      expect(MODEL_PRICING_UNIFIED['claude-haiku-4']).toBeDefined();
    });

    it('should include current OpenAI models', () => {
      expect(MODEL_PRICING_UNIFIED['gpt-4o']).toBeDefined();
      expect(MODEL_PRICING_UNIFIED['gpt-4o-mini']).toBeDefined();
    });

    it('should include Google models', () => {
      expect(MODEL_PRICING_UNIFIED['gemini-1.5-pro']).toBeDefined();
      expect(MODEL_PRICING_UNIFIED['gemini-1.5-flash']).toBeDefined();
    });

    it('should have contextWindow for each model', () => {
      for (const [key, pricing] of Object.entries(MODEL_PRICING_UNIFIED)) {
        expect(pricing.contextWindow).toBeGreaterThan(0);
      }
    });

    it('should have provider for each model', () => {
      for (const [key, pricing] of Object.entries(MODEL_PRICING_UNIFIED)) {
        expect(pricing.provider).toBeTruthy();
      }
    });
  });

  describe('findPricing', () => {
    it('should find exact model match', () => {
      const result = findPricing('claude-sonnet-4');
      expect(result).toBeDefined();
      expect(result!.provider).toBe('anthropic');
    });

    it('should find case-insensitive match', () => {
      const result = findPricing('Claude-Sonnet-4');
      expect(result).toBeDefined();
      expect(result!.provider).toBe('anthropic');
    });

    it('should find fuzzy match with version suffix', () => {
      const result = findPricing('claude-sonnet-4-20250514');
      expect(result).toBeDefined();
      expect(result!.provider).toBe('anthropic');
    });

    it('should return null for unknown model', () => {
      expect(findPricing('nonexistent-model-xyz')).toBeNull();
    });
  });

  describe('getProviderModels', () => {
    it('should return all Anthropic models', () => {
      const models = getProviderModels('anthropic');
      expect(models.length).toBeGreaterThanOrEqual(3);
      expect(models.every(m => m.provider === 'anthropic')).toBe(true);
    });

    it('should be case-insensitive', () => {
      const models = getProviderModels('Anthropic');
      expect(models.length).toBeGreaterThanOrEqual(3);
    });

    it('should return empty array for unknown provider', () => {
      expect(getProviderModels('unknown-provider')).toEqual([]);
    });
  });

  describe('getDefaultModel', () => {
    it('should return sonnet for anthropic', () => {
      const model = getDefaultModel('anthropic');
      expect(model).toBeDefined();
      expect(model!.model).toContain('sonnet');
    });

    it('should return gpt-4o for openai', () => {
      const model = getDefaultModel('openai');
      expect(model).toBeDefined();
      expect(model!.model).toContain('gpt-4o');
    });

    it('should return null for unknown provider', () => {
      expect(getDefaultModel('unknown')).toBeNull();
    });
  });

  describe('toPer1K', () => {
    it('should convert per-1M pricing to per-1K', () => {
      const per1M: UnifiedModelPricing = {
        provider: 'test',
        model: 'test',
        inputPer1M: 3.0,
        outputPer1M: 15.0,
        contextWindow: 200000,
      };

      const per1K = toPer1K(per1M);
      expect(per1K.input).toBeCloseTo(0.003, 6);
      expect(per1K.output).toBeCloseTo(0.015, 6);
    });
  });
});
