/**
 * Anthropic Request Builder
 *
 * Shared construction of `messages.create` / `messages.stream` parameters.
 * Internal helper used by both runtime adapters
 * (`services/runtime/anthropic.adapter.ts` and
 * `services/runtime/claude/claude-adapter.ts`) so request shape, sampling
 * policy, and (later) caching live in one place.
 *
 * Not part of the package's public export surface. Runtime adapters import
 * directly; consumers of `@bluefly/openstandardagents` continue to use
 * `AnthropicClient` and friends from `./index.js`.
 */
import type {
  MessageCreateParamsNonStreaming,
  MessageParam,
  TextBlockParam,
  Tool,
} from '@anthropic-ai/sdk/resources/messages';

import { buildSamplingParams } from './config.js';

export interface BuildMessageCreateParamsInput {
  model: string;
  /** System prompt text. Empty/undefined → no system field on the request. */
  systemPrompt?: string;
  /**
   * When true, system prompt is sent as a `TextBlockParam` array with
   * `cache_control: { type: 'ephemeral' }` so Anthropic caches the system
   * block. Caller must opt in; default behavior is unchanged.
   */
  cacheSystemPrompt?: boolean;
  maxTokens: number;
  temperature?: number;
  topP?: number;
  topK?: number;
  messages: MessageParam[];
  tools?: Tool[];
  stopSequences?: string[];
}

/**
 * Build `MessageCreateParams` for `client.messages.create` /
 * `client.messages.stream`. Encapsulates:
 *
 * - model-aware sampling policy via `buildSamplingParams`
 * - optional ephemeral cache_control on the system prompt
 * - omission of `tools` and `stop_sequences` when empty
 *
 * Returns a value that is also valid for `messages.stream` (callers add
 * `stream: true` themselves where required).
 */
export function buildMessageCreateParams(
  input: BuildMessageCreateParamsInput
): MessageCreateParamsNonStreaming {
  const params: MessageCreateParamsNonStreaming = {
    model: input.model,
    max_tokens: input.maxTokens,
    messages: input.messages,
    ...buildSamplingParams(input.model, {
      temperature: input.temperature,
      topP: input.topP,
      topK: input.topK,
    }),
  };

  if (input.systemPrompt) {
    params.system = input.cacheSystemPrompt
      ? buildCachedSystemBlocks(input.systemPrompt)
      : input.systemPrompt;
  }

  if (input.tools && input.tools.length > 0) {
    params.tools = input.tools;
  }

  if (input.stopSequences && input.stopSequences.length > 0) {
    params.stop_sequences = input.stopSequences;
  }

  return params;
}

/**
 * Wrap a system prompt string as a `TextBlockParam[]` carrying
 * `cache_control: { type: 'ephemeral' }`. The block array form is required
 * because the plain string form does not accept cache_control.
 */
export function buildCachedSystemBlocks(
  systemPrompt: string
): TextBlockParam[] {
  return [
    {
      type: 'text',
      text: systemPrompt,
      cache_control: { type: 'ephemeral' },
    },
  ];
}
