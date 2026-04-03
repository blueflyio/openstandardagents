/**
 * Token Class → Compression/Budget Mapping
 *
 * Maps OSSA execution profile intent classes to their default compression policies,
 * token budgets, cost ceilings, and latency targets.
 *
 * Fills the gap: ai.json declares 7 token classes but only 4 have economics profiles.
 * This module provides the complete mapping.
 */

import type { ExecutionProfile } from '../../types/index.js';

export interface TokenClassProfile {
  compression_policy: NonNullable<ExecutionProfile['compression_policy']>;
  max_input_tokens: number;
  max_output_tokens: number;
  cost_ceiling_satoshis: number;
  latency_target_ms: number;
  model_ceiling?: string;
}

type IntentClass = NonNullable<ExecutionProfile['intent_class']>;

/**
 * Complete mapping for all 7 OSSA intent classes.
 *
 * The first 4 (micro-audit, fast-route, balanced-work, deep-reason) align with
 * ai.json execution_economics.profiles. The last 3 (long-context, strict-structured,
 * human-gated) fill the gap — they were declared as token_classes but had no
 * cost_ceiling or latency_target.
 */
export const TOKEN_CLASS_PROFILES: Record<IntentClass, TokenClassProfile> = {
  'micro-audit': {
    compression_policy: 'extractive',
    max_input_tokens: 4096,
    max_output_tokens: 1024,
    cost_ceiling_satoshis: 50,
    latency_target_ms: 500,
    model_ceiling: 'haiku',
  },
  'fast-route': {
    compression_policy: 'schema-projection',
    max_input_tokens: 8192,
    max_output_tokens: 2048,
    cost_ceiling_satoshis: 100,
    latency_target_ms: 1000,
    model_ceiling: 'haiku',
  },
  'balanced-work': {
    compression_policy: 'semantic-brief',
    max_input_tokens: 32768,
    max_output_tokens: 4096,
    cost_ceiling_satoshis: 500,
    latency_target_ms: 5000,
    model_ceiling: 'sonnet',
  },
  'deep-reason': {
    compression_policy: 'none',
    max_input_tokens: 200000,
    max_output_tokens: 16384,
    cost_ceiling_satoshis: 2000,
    latency_target_ms: 30000,
    model_ceiling: 'opus',
  },
  'long-context': {
    compression_policy: 'diff-only',
    max_input_tokens: 1000000,
    max_output_tokens: 8192,
    cost_ceiling_satoshis: 5000,
    latency_target_ms: 60000,
    model_ceiling: 'opus',
  },
  'strict-structured': {
    compression_policy: 'schema-projection',
    max_input_tokens: 16384,
    max_output_tokens: 4096,
    cost_ceiling_satoshis: 300,
    latency_target_ms: 5000,
    model_ceiling: 'sonnet',
  },
  'human-gated': {
    compression_policy: 'evidence-only',
    max_input_tokens: 32768,
    max_output_tokens: 8192,
    cost_ceiling_satoshis: 1000,
    latency_target_ms: 120000,  // 2 minutes — includes human wait time
    model_ceiling: 'sonnet',
  },
};

/**
 * Resolve the full token class profile for an intent class.
 * Falls back to balanced-work for unknown classes.
 * Allows partial overrides (e.g., override compression_policy while keeping base budget).
 */
export function resolveTokenClass(
  intentClass: string,
  overrides?: Partial<TokenClassProfile>,
): TokenClassProfile {
  const base = TOKEN_CLASS_PROFILES[intentClass as IntentClass]
    ?? TOKEN_CLASS_PROFILES['balanced-work'];

  if (!overrides) return { ...base };

  return { ...base, ...overrides };
}
