
import { resolveModel } from '../../../src/utils/model-resolver.js';

describe('OSSA Model Resolver', () => {
  describe('Anthropic Models', () => {
    it('resolves sonnet appropriately to claude-sonnet-4-6', () => {
      expect(resolveModel({ provider: 'anthropic', model: 'sonnet' })).toBe('claude-sonnet-4-6');
      expect(resolveModel({ provider: 'anthropic', model: 'claude-sonnet' })).toBe('claude-sonnet-4-6');
      // Fixes the old hardcoded 20250514 ID
      expect(resolveModel({ provider: 'anthropic', model: 'claude-sonnet-4-20250514' })).toBe('claude-sonnet-4-6');
    });

    it('resolves opus appropriately to claude-opus-4-7', () => {
      expect(resolveModel({ provider: 'anthropic', model: 'opus' })).toBe('claude-opus-4-7');
      expect(resolveModel({ provider: 'anthropic', model: 'claude-opus-4-20250514' })).toBe('claude-opus-4-7');
    });

    it('resolves haiku appropriately to claude-haiku-4-5-20251001', () => {
      expect(resolveModel({ provider: 'anthropic', model: 'haiku' })).toBe('claude-haiku-4-5-20251001');
    });

    it('accepts explicit overrides if they are in the allowlist', () => {
      expect(resolveModel({ provider: 'anthropic', model: 'claude-3-7-sonnet-20250219' })).toBe('claude-3-7-sonnet-20250219');
    });

    it('throws error on unknown claude models', () => {
      expect(() => resolveModel({ provider: 'anthropic', model: 'claude-unknown-model-fake' })).toThrow(/Unknown or deprecated Anthropic model ID requested/);
    });

    it('returns default model if undefined', () => {
      expect(resolveModel(undefined)).toBe('claude-sonnet-4-6');
      expect(resolveModel({ provider: 'anthropic' })).toBe('claude-sonnet-4-6');
    });
  });

  describe('Other Providers', () => {
    it('returns raw model string for other providers', () => {
      expect(resolveModel({ provider: 'openai', model: 'gpt-4o' })).toBe('gpt-4o');
    });

    it('throws if other provider but no model specified', () => {
      expect(() => resolveModel({ provider: 'openai' })).toThrow(/Unknown model configuration for provider: openai/);
    });
  });
});
