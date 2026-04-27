import { describe, it, expect } from '@jest/globals';
import {
  buildSamplingParams,
  isClaude4OrLater,
  modelRemovesSamplingParams,
  DEFAULT_MODELS,
} from '../../../src/adapters/anthropic/config.js';

describe('buildSamplingParams (P0)', () => {
  it('omits all sampling on Opus 4.7', () => {
    expect(
      buildSamplingParams('claude-opus-4-7', {
        temperature: 0.7,
        topP: 0.9,
        topK: 40,
      })
    ).toEqual({});
  });

  it('omits all sampling on a future Opus 4.7 dated snapshot', () => {
    expect(
      buildSamplingParams('claude-opus-4-7-20260115', { temperature: 0.7 })
    ).toEqual({});
  });

  it('on Claude 4+ prefers temperature over top_p when both are set', () => {
    expect(
      buildSamplingParams('claude-sonnet-4-6', { temperature: 0.5, topP: 0.9 })
    ).toEqual({ temperature: 0.5 });
  });

  it('on Claude 4+ falls back to top_p when only top_p is set', () => {
    expect(buildSamplingParams('claude-sonnet-4-6', { topP: 0.9 })).toEqual({
      top_p: 0.9,
    });
  });

  it('on Claude 4+ passes top_k through', () => {
    expect(
      buildSamplingParams('claude-haiku-4-5', { temperature: 0.5, topK: 40 })
    ).toEqual({ temperature: 0.5, top_k: 40 });
  });

  it('pre-Claude-4 passes temperature AND top_p both', () => {
    expect(
      buildSamplingParams('claude-3-5-sonnet-20241022', {
        temperature: 0.5,
        topP: 0.9,
      })
    ).toEqual({ temperature: 0.5, top_p: 0.9 });
  });

  it('omits undefined fields', () => {
    expect(buildSamplingParams('claude-sonnet-4-6', {})).toEqual({});
  });
});

describe('isClaude4OrLater', () => {
  it.each([
    ['claude-opus-4-7', true],
    ['claude-opus-4-6', true],
    ['claude-sonnet-4-6', true],
    ['claude-haiku-4-5', true],
    ['claude-opus-4-1', true],
    ['claude-sonnet-4-5-20250929', true],
    ['claude-3-5-sonnet-20241022', false],
    ['claude-3-opus-20240229', false],
    ['claude-2.1', false],
  ])('%s -> %s', (model, expected) => {
    expect(isClaude4OrLater(model)).toBe(expected);
  });
});

describe('modelRemovesSamplingParams', () => {
  it.each([
    ['claude-opus-4-7', true],
    ['claude-opus-4-7-20260115', true],
    ['claude-opus-4-6', false],
    ['claude-sonnet-4-6', false],
    ['claude-haiku-4-5', false],
    ['claude-3-5-sonnet-20241022', false],
  ])('%s -> %s', (model, expected) => {
    expect(modelRemovesSamplingParams(model)).toBe(expected);
  });
});

describe('DEFAULT_MODELS (P0)', () => {
  it('default is not retired claude-3-5-sonnet-20241022', () => {
    expect(DEFAULT_MODELS.default).not.toBe('claude-3-5-sonnet-20241022');
  });
  it('opus is current GA Opus 4.7', () => {
    expect(DEFAULT_MODELS.opus).toBe('claude-opus-4-7');
  });
  it('sonnet is current GA Sonnet 4.6', () => {
    expect(DEFAULT_MODELS.sonnet).toBe('claude-sonnet-4-6');
  });
  it('haiku is current GA Haiku 4.5', () => {
    expect(DEFAULT_MODELS.haiku).toBe('claude-haiku-4-5');
  });
});
