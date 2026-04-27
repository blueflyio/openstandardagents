import { describe, it, expect } from '@jest/globals';
import type { ContentBlock } from '@anthropic-ai/sdk/resources/messages';
import {
  MAX_NON_STREAMING_OUTPUT_TOKENS,
  MaxTokensTooHighForNonStreamingError,
  ensureMaxTokensWithinNonStreaming,
  classifyTerminalStopReason,
  shouldContinueOnPauseTurn,
  chatResultToString,
} from '../../../src/adapters/anthropic/runtime-safety.js';

const textBlock = (text: string): ContentBlock => ({
  type: 'text',
  text,
  citations: null,
});

describe('ensureMaxTokensWithinNonStreaming', () => {
  it('does not throw at the threshold', () => {
    expect(() =>
      ensureMaxTokensWithinNonStreaming(MAX_NON_STREAMING_OUTPUT_TOKENS)
    ).not.toThrow();
  });

  it('does not throw below the threshold', () => {
    expect(() => ensureMaxTokensWithinNonStreaming(4096)).not.toThrow();
  });

  it('throws MaxTokensTooHighForNonStreamingError above the threshold', () => {
    const tooHigh = MAX_NON_STREAMING_OUTPUT_TOKENS + 1;
    expect(() => ensureMaxTokensWithinNonStreaming(tooHigh)).toThrow(
      MaxTokensTooHighForNonStreamingError
    );
  });

  it('error carries machine-checkable code and the offending value', () => {
    try {
      ensureMaxTokensWithinNonStreaming(99999);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(MaxTokensTooHighForNonStreamingError);
      expect((e as MaxTokensTooHighForNonStreamingError).code).toBe(
        'max_tokens_too_high_for_non_streaming'
      );
      expect((e as MaxTokensTooHighForNonStreamingError).maxTokens).toBe(99999);
      expect((e as MaxTokensTooHighForNonStreamingError).limit).toBe(
        MAX_NON_STREAMING_OUTPUT_TOKENS
      );
    }
  });
});

describe('classifyTerminalStopReason', () => {
  it('refusal yields a refusal result with the model text', () => {
    expect(
      classifyTerminalStopReason('refusal', [textBlock('I can not help.')])
    ).toEqual({ type: 'refusal', text: 'I can not help.' });
  });

  it('refusal with no text still yields a refusal result', () => {
    expect(classifyTerminalStopReason('refusal', [])).toEqual({
      type: 'refusal',
      text: '',
    });
  });

  it('model_context_window_exceeded yields its own type', () => {
    expect(
      classifyTerminalStopReason('model_context_window_exceeded', [
        textBlock('partial'),
      ])
    ).toEqual({ type: 'context_window_exceeded' });
  });

  it('end_turn with text returns text result', () => {
    expect(
      classifyTerminalStopReason('end_turn', [textBlock('hello')])
    ).toEqual({ type: 'text', text: 'hello' });
  });

  it('end_turn with no text returns empty', () => {
    expect(classifyTerminalStopReason('end_turn', [])).toEqual({
      type: 'empty',
    });
  });

  it('max_tokens with text prefers the text result (legacy back-compat)', () => {
    expect(
      classifyTerminalStopReason('max_tokens', [textBlock('partial reply')])
    ).toEqual({ type: 'text', text: 'partial reply' });
  });

  it('max_tokens with no text returns max_tokens marker', () => {
    expect(classifyTerminalStopReason('max_tokens', [])).toEqual({
      type: 'max_tokens',
    });
  });

  it('stop_sequence with no text returns stop_sequence marker', () => {
    expect(classifyTerminalStopReason('stop_sequence', [])).toEqual({
      type: 'stop_sequence',
    });
  });

  it('null stop_reason with text returns text result', () => {
    expect(classifyTerminalStopReason(null, [textBlock('streamed')])).toEqual({
      type: 'text',
      text: 'streamed',
    });
  });
});

describe('shouldContinueOnPauseTurn', () => {
  it('returns true for pause_turn', () => {
    expect(shouldContinueOnPauseTurn('pause_turn')).toBe(true);
  });

  it('returns false for every other stop_reason', () => {
    for (const r of [
      'end_turn',
      'max_tokens',
      'stop_sequence',
      'tool_use',
      'refusal',
      'model_context_window_exceeded',
      null,
    ]) {
      expect(shouldContinueOnPauseTurn(r as string | null)).toBe(false);
    }
  });
});

describe('chatResultToString back-compat', () => {
  it('text result returns the text', () => {
    expect(chatResultToString({ type: 'text', text: 'ok' })).toBe('ok');
  });

  it('empty result returns empty string (legacy end_turn behavior)', () => {
    expect(chatResultToString({ type: 'empty' })).toBe('');
  });

  it('max_tokens marker matches legacy truncation string', () => {
    expect(chatResultToString({ type: 'max_tokens' })).toBe(
      '[Response truncated due to length limit]'
    );
  });

  it('stop_sequence marker matches legacy truncation string', () => {
    expect(chatResultToString({ type: 'stop_sequence' })).toBe(
      '[Response truncated due to length limit]'
    );
  });

  it('refusal returns the model text when present', () => {
    expect(chatResultToString({ type: 'refusal', text: 'no.' })).toBe('no.');
  });

  it('refusal with no text returns a sentinel string', () => {
    expect(chatResultToString({ type: 'refusal', text: '' })).toBe(
      '[Response withheld by safety classifier]'
    );
  });

  it('context_window_exceeded returns its sentinel', () => {
    expect(chatResultToString({ type: 'context_window_exceeded' })).toBe(
      '[Conversation exceeds the model context window]'
    );
  });

  it('max_turns_reached preserves legacy string', () => {
    expect(chatResultToString({ type: 'max_turns_reached' })).toBe(
      '[Max turns reached without completion]'
    );
  });

  it('pause_turn_unbounded distinguishes itself from max_turns_reached', () => {
    expect(chatResultToString({ type: 'pause_turn_unbounded' })).toBe(
      '[Max turns reached while model was still paused mid-turn]'
    );
  });
});
