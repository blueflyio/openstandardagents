import { describe, it, expect } from '@jest/globals';
import {
  buildMessageCreateParams,
  buildCachedSystemBlocks,
} from '../../../src/adapters/anthropic/request-builder.js';

describe('buildMessageCreateParams', () => {
  const baseInput = {
    model: 'claude-sonnet-4-6',
    maxTokens: 1024,
    messages: [{ role: 'user' as const, content: 'hi' }],
  };

  it('builds a minimal request body', () => {
    const params = buildMessageCreateParams(baseInput);
    expect(params).toEqual({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: 'hi' }],
    });
  });

  it('includes systemPrompt as plain string when caching disabled', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      systemPrompt: 'You are helpful.',
    });
    expect(params.system).toBe('You are helpful.');
  });

  it('omits system when systemPrompt is undefined', () => {
    const params = buildMessageCreateParams(baseInput);
    expect('system' in params).toBe(false);
  });

  it('omits system when systemPrompt is empty string', () => {
    const params = buildMessageCreateParams({ ...baseInput, systemPrompt: '' });
    expect('system' in params).toBe(false);
  });

  it('emits cache_control:ephemeral block array when cacheSystemPrompt is true', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      systemPrompt: 'cached system',
      cacheSystemPrompt: true,
    });
    expect(params.system).toEqual([
      {
        type: 'text',
        text: 'cached system',
        cache_control: { type: 'ephemeral' },
      },
    ]);
  });

  it('omits cache_control when cacheSystemPrompt is false', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      systemPrompt: 'plain system',
      cacheSystemPrompt: false,
    });
    expect(params.system).toBe('plain system');
  });

  it('omits tools when array is empty', () => {
    const params = buildMessageCreateParams({ ...baseInput, tools: [] });
    expect('tools' in params).toBe(false);
  });

  it('omits stop_sequences when array is empty', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      stopSequences: [],
    });
    expect('stop_sequences' in params).toBe(false);
  });

  it('passes tools and stopSequences through when populated', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      tools: [
        {
          name: 't',
          description: 'd',
          input_schema: { type: 'object', properties: {} },
        },
      ],
      stopSequences: ['STOP'],
    });
    expect(params.tools).toHaveLength(1);
    expect(params.stop_sequences).toEqual(['STOP']);
  });

  it('strips temperature/top_p/top_k for claude-opus-4-7', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      model: 'claude-opus-4-7',
      temperature: 0.5,
      topP: 0.9,
      topK: 40,
    });
    expect('temperature' in params).toBe(false);
    expect('top_p' in params).toBe(false);
    expect('top_k' in params).toBe(false);
  });

  it('on Claude 4+ keeps temperature and drops top_p when both supplied', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      model: 'claude-sonnet-4-6',
      temperature: 0.5,
      topP: 0.9,
    });
    expect(params.temperature).toBe(0.5);
    expect('top_p' in params).toBe(false);
  });

  it('on pre-Claude-4 passes temperature and top_p both', () => {
    const params = buildMessageCreateParams({
      ...baseInput,
      model: 'claude-3-5-sonnet-20241022',
      temperature: 0.5,
      topP: 0.9,
    });
    expect(params.temperature).toBe(0.5);
    expect((params as { top_p?: number }).top_p).toBe(0.9);
  });
});

describe('buildCachedSystemBlocks', () => {
  it('produces a single ephemeral cache_control text block', () => {
    expect(buildCachedSystemBlocks('s')).toEqual([
      { type: 'text', text: 's', cache_control: { type: 'ephemeral' } },
    ]);
  });
});
