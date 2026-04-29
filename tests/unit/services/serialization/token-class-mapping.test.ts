/**
 * Token Class Mapping Tests
 *
 * Maps execution profile intent classes to compression policies and budget constraints.
 */

import {
  TOKEN_CLASS_PROFILES,
  resolveTokenClass,
  type TokenClassProfile,
} from '../../../../src/services/serialization/token-class-mapping.js';

describe('Token Class Mapping', () => {
  describe('TOKEN_CLASS_PROFILES', () => {
    const allClasses = [
      'micro-audit',
      'fast-route',
      'balanced-work',
      'deep-reason',
      'long-context',
      'strict-structured',
      'human-gated',
    ] as const;

    it('should have a profile for every token class', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls]).toBeDefined();
      }
    });

    it('should have compression_policy for each profile', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls].compression_policy).toBeTruthy();
      }
    });

    it('should have max_input_tokens for each profile', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls].max_input_tokens).toBeGreaterThan(0);
      }
    });

    it('should have max_output_tokens for each profile', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls].max_output_tokens).toBeGreaterThan(0);
      }
    });

    it('should have cost_ceiling_satoshis for each profile', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls].cost_ceiling_satoshis).toBeGreaterThan(0);
      }
    });

    it('should have latency_target_ms for each profile', () => {
      for (const cls of allClasses) {
        expect(TOKEN_CLASS_PROFILES[cls].latency_target_ms).toBeGreaterThan(0);
      }
    });

    it('micro-audit should have the tightest budget', () => {
      const micro = TOKEN_CLASS_PROFILES['micro-audit'];
      const deep = TOKEN_CLASS_PROFILES['deep-reason'];
      expect(micro.max_input_tokens).toBeLessThan(deep.max_input_tokens);
      expect(micro.cost_ceiling_satoshis).toBeLessThan(deep.cost_ceiling_satoshis);
    });

    it('deep-reason should allow the most tokens', () => {
      const deep = TOKEN_CLASS_PROFILES['deep-reason'];
      expect(deep.max_input_tokens).toBeGreaterThanOrEqual(200000);
    });

    it('long-context should have the highest input token allowance', () => {
      const longCtx = TOKEN_CLASS_PROFILES['long-context'];
      expect(longCtx.max_input_tokens).toBeGreaterThanOrEqual(500000);
    });
  });

  describe('resolveTokenClass', () => {
    it('should return the mapped profile for a known class', () => {
      const profile = resolveTokenClass('balanced-work');
      expect(profile.compression_policy).toBe('semantic-brief');
      expect(profile.max_input_tokens).toBeGreaterThan(0);
    });

    it('should allow overrides', () => {
      const profile = resolveTokenClass('micro-audit', {
        compression_policy: 'none',
      });
      expect(profile.compression_policy).toBe('none');
      // Other fields should still come from the base profile
      expect(profile.max_input_tokens).toBe(TOKEN_CLASS_PROFILES['micro-audit'].max_input_tokens);
    });

    it('should return balanced-work defaults for unknown class', () => {
      const profile = resolveTokenClass('nonexistent' as any);
      expect(profile).toEqual(TOKEN_CLASS_PROFILES['balanced-work']);
    });
  });
});
