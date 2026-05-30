/**
 * Anthropic Runtime Safety Helpers
 *
 * Shared, pure helpers used by `services/runtime/anthropic.adapter.ts` and
 * `services/runtime/claude/claude-adapter.ts` to:
 *
 * 1. Refuse non-streaming requests whose `max_tokens` exceeds the
 *    Anthropic-documented safe ceiling for non-streaming, so they don't
 *    silently time out.
 * 2. Classify a Claude `Message` terminal `stop_reason` into a
 *    discriminated `ChatResult` so callers can distinguish refusal,
 *    context-window-exceeded, max_tokens, and end-of-turn outcomes.
 *
 * Internal — not re-exported from `src/adapters/anthropic/index.ts`.
 */

import type { ContentBlock } from '@anthropic-ai/sdk/resources/messages';

/**
 * Output-token ceiling above which Anthropic recommends streaming. The
 * non-streaming endpoint can time out before completing a long generation.
 *
 * Source: Anthropic SDK / API guidance: requests with `max_tokens` above
 * this value should use `messages.stream` (or batches).
 */
export const MAX_NON_STREAMING_OUTPUT_TOKENS = 21333;

/**
 * Thrown by `ensureMaxTokensWithinNonStreaming` to fail-closed instead of
 * letting a non-streaming request silently time out.
 */
export class MaxTokensTooHighForNonStreamingError extends Error {
  readonly code = 'max_tokens_too_high_for_non_streaming';
  constructor(
    public readonly maxTokens: number,
    public readonly limit: number = MAX_NON_STREAMING_OUTPUT_TOKENS
  ) {
    super(
      `max_tokens=${maxTokens} exceeds the non-streaming safe ceiling of ${limit}. ` +
        `Use the streaming path (chatStream / messages.stream) or lower max_tokens.`
    );
    this.name = 'MaxTokensTooHighForNonStreamingError';
  }
}

/**
 * Throws `MaxTokensTooHighForNonStreamingError` if a non-streaming request
 * would exceed the safe ceiling. Streaming callers must not invoke this.
 */
export function ensureMaxTokensWithinNonStreaming(
  maxTokens: number,
  limit: number = MAX_NON_STREAMING_OUTPUT_TOKENS
): void {
  if (maxTokens > limit) {
    throw new MaxTokensTooHighForNonStreamingError(maxTokens, limit);
  }
}

/**
 * Discriminated result returned by typed `chatResult()` paths so callers
 * can distinguish substantive text from refusals or platform-side
 * truncation.
 *
 * Block-level metadata (e.g. thinking blocks) is preserved on the
 * conversation history; this type captures only terminal classification.
 */
export type ChatResult =
  | { type: 'text'; text: string }
  | { type: 'empty' }
  | { type: 'max_tokens' }
  | { type: 'stop_sequence' }
  | { type: 'refusal'; text: string }
  | { type: 'context_window_exceeded' }
  | { type: 'pause_turn_unbounded' }
  | { type: 'max_turns_reached' };

/**
 * Stop-reason values that the Anthropic API may emit but which are not in
 * the SDK's typed `StopReason` union (because the SDK release predates the
 * value). Compared as strings.
 */
const UNTYPED_STOP_REASONS = {
  modelContextWindowExceeded: 'model_context_window_exceeded',
} as const;

/**
 * Extract concatenated text from content blocks (text-block only).
 */
export function extractText(content: ContentBlock[]): string {
  return content
    .filter(
      (block): block is ContentBlock & { type: 'text'; text: string } =>
        block.type === 'text'
    )
    .map((block) => block.text)
    .join('\n');
}

/**
 * Classify a terminal SDK response into a `ChatResult`.
 *
 * Caller is responsible for the agent loop (tool execution, pause_turn
 * continuation). This function is invoked only when the loop has decided
 * the turn is over — either because there are no tool_use blocks left or
 * because a non-continuable terminal stop_reason has been observed.
 */
export function classifyTerminalStopReason(
  stopReason: string | null,
  content: ContentBlock[]
): ChatResult {
  // Refusal and context-window-exceeded must be observable as a discriminated
  // result type. Refusal text (if any) rides along on the result so legacy
  // string callers still see the explanation Claude returned.
  if (stopReason === 'refusal') {
    return { type: 'refusal', text: extractText(content) };
  }
  if (stopReason === UNTYPED_STOP_REASONS.modelContextWindowExceeded) {
    return { type: 'context_window_exceeded' };
  }

  // For non-refusal terminal reasons: prefer returning text when the model
  // produced any, matching legacy `chat()` behavior. Truncation markers are
  // only emitted when the response is empty.
  const text = extractText(content);
  if (text) {
    return { type: 'text', text };
  }

  if (stopReason === 'max_tokens') return { type: 'max_tokens' };
  if (stopReason === 'stop_sequence') return { type: 'stop_sequence' };
  return { type: 'empty' };
}

/**
 * Returns true when the SDK stop_reason indicates the model paused
 * mid-turn and the caller should resend the same conversation to let it
 * continue. Bounded by the surrounding loop's turn budget.
 */
export function shouldContinueOnPauseTurn(stopReason: string | null): boolean {
  return stopReason === 'pause_turn';
}

/**
 * Render a `ChatResult` as a string for back-compat callers that bind to
 * the legacy `chat(): Promise<string>` shape. Refusal and
 * context-window-exceeded surfaces are tagged so they remain
 * distinguishable in logs.
 */
export function chatResultToString(result: ChatResult): string {
  switch (result.type) {
    case 'text':
      return result.text;
    case 'empty':
      return '';
    case 'max_tokens':
    case 'stop_sequence':
      return '[Response truncated due to length limit]';
    case 'refusal':
      return result.text || '[Response withheld by safety classifier]';
    case 'context_window_exceeded':
      return '[Conversation exceeds the model context window]';
    case 'pause_turn_unbounded':
      return '[Max turns reached while model was still paused mid-turn]';
    case 'max_turns_reached':
      return '[Max turns reached without completion]';
  }
}
