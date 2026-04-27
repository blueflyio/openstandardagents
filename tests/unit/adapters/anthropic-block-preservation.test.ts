import { describe, it, expect } from '@jest/globals';
import {
  convertToAnthropicMessages,
  convertFromAnthropicMessage,
} from '../../../src/adapters/anthropic/messages.js';
import type { MessageParam } from '@anthropic-ai/sdk/resources/messages';

describe('content block preservation (round-trip)', () => {
  it('thinking block round-trips with its signature', () => {
    const thinkingBlock = {
      type: 'thinking',
      thinking: 'let me reason about this carefully',
      signature: 'sig-abc-123',
    };
    const sdkMessage: MessageParam = {
      role: 'assistant',
      // SDK output blocks are pushed onto MessageParam.content for the
      // next turn — represent that here as the runtime adapters do.
      content: [
        thinkingBlock,
        { type: 'text', text: 'final answer' },
      ] as MessageParam['content'],
    };

    const ossa = convertFromAnthropicMessage(sdkMessage);
    expect(Array.isArray(ossa.content)).toBe(true);
    const blocks = ossa.content as Array<{
      type: string;
      blockType?: string;
      original?: unknown;
    }>;
    expect(blocks[0]).toEqual({
      type: 'passthrough',
      blockType: 'thinking',
      original: thinkingBlock,
    });
    expect(blocks[1]).toMatchObject({ type: 'text', text: 'final answer' });

    // Round-trip back to SDK shape.
    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages).toHaveLength(1);
    const backContent = back.messages[0].content as Array<{
      type: string;
      thinking?: string;
      signature?: string;
    }>;
    expect(backContent[0]).toEqual(thinkingBlock);
    // Signature is preserved verbatim — required for Anthropic to validate
    // the thinking trace on the next turn.
    expect(backContent[0].signature).toBe('sig-abc-123');
  });

  it('redacted_thinking block round-trips with its data field', () => {
    const redacted = { type: 'redacted_thinking', data: 'opaque-blob' };
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [redacted] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{
      blockType?: string;
      original?: unknown;
    }>;
    expect(blocks[0].blockType).toBe('redacted_thinking');
    expect(blocks[0].original).toEqual(redacted);

    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages[0].content).toEqual([redacted]);
  });

  it('server_tool_use block round-trips', () => {
    const serverToolUse = {
      type: 'server_tool_use',
      id: 'srv_1',
      name: 'web_search',
      input: { query: 'OSSA' },
    };
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [serverToolUse] as MessageParam['content'],
    });
    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages[0].content).toEqual([serverToolUse]);
  });

  it('web_search_tool_result block round-trips', () => {
    const wstr = {
      type: 'web_search_tool_result',
      tool_use_id: 'srv_1',
      content: [{ type: 'web_search_result', url: 'https://example' }],
    };
    const ossa = convertFromAnthropicMessage({
      role: 'user',
      content: [wstr] as MessageParam['content'],
    });
    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages[0].content).toEqual([wstr]);
  });

  it('an unknown future block type round-trips unchanged', () => {
    const future = {
      type: 'mystery_block_type_2027',
      payload: { anything: 'goes' },
      nested: { signature: 'do-not-drop-me' },
    };
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [future] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{ type: string; blockType?: string }>;
    expect(blocks[0].type).toBe('passthrough');
    expect(blocks[0].blockType).toBe('mystery_block_type_2027');

    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages[0].content).toEqual([future]);
  });

  it('a block with no type at all is captured as passthrough with blockType="unknown"', () => {
    const weird = { foo: 'bar' };
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [weird] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{ type: string; blockType?: string }>;
    expect(blocks[0]).toEqual({
      type: 'passthrough',
      blockType: 'unknown',
      original: weird,
    });
  });

  it('mixed text/tool_use/passthrough block array preserves order and contents', () => {
    const thinking = {
      type: 'thinking',
      thinking: 'reasoning',
      signature: 's',
    };
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [
        thinking,
        { type: 'text', text: 'hi' },
        { type: 'tool_use', id: 't1', name: 'calc', input: { x: 1 } },
      ] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{ type: string }>;
    expect(blocks.map((b) => b.type)).toEqual([
      'passthrough',
      'text',
      'tool_use',
    ]);

    const back = convertToAnthropicMessages([ossa]);
    expect(back.messages[0].content).toEqual([
      thinking,
      { type: 'text', text: 'hi' },
      { type: 'tool_use', id: 't1', name: 'calc', input: { x: 1 } },
    ]);
  });
});

describe('content block preservation does not regress existing behavior', () => {
  it('plain text user message stays a string', () => {
    const ossa = convertFromAnthropicMessage({ role: 'user', content: 'hi' });
    expect(ossa).toEqual({ role: 'user', content: 'hi' });
  });

  it('tool_use is still a first-class OSSA type (not passthrough)', () => {
    const ossa = convertFromAnthropicMessage({
      role: 'assistant',
      content: [
        { type: 'tool_use', id: 'a', name: 'b', input: { c: 'd' } },
      ] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{ type: string }>;
    expect(blocks[0].type).toBe('tool_use');
  });

  it('tool_result is still a first-class OSSA type', () => {
    const ossa = convertFromAnthropicMessage({
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 'a', content: 'result' },
      ] as MessageParam['content'],
    });
    const blocks = ossa.content as Array<{ type: string }>;
    expect(blocks[0].type).toBe('tool_result');
  });
});
