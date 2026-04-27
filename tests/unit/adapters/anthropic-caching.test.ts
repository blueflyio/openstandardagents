import { describe, it, expect } from '@jest/globals';
import { AnthropicClient } from '../../../src/adapters/anthropic/client.js';
import {
  mergeConfig,
  DEFAULT_CONFIG,
} from '../../../src/adapters/anthropic/config.js';
import { ManifestParser } from '../../../src/services/runtime/claude/manifest-parser.js';
import { API_VERSION } from '../../../src/version.js';
import type { OssaManifestWithAnthropic } from '../../../src/services/runtime/claude/types.js';

describe('AnthropicConfig caching', () => {
  it('defaults caching.systemPrompt to false', () => {
    expect(DEFAULT_CONFIG.caching).toEqual({ systemPrompt: false });
  });

  it('mergeConfig preserves opt-in', () => {
    const merged = mergeConfig({
      apiKey: 'k',
      caching: { systemPrompt: true },
    });
    expect(merged.caching).toEqual({ systemPrompt: true });
  });

  it('mergeConfig keeps default when caching is omitted', () => {
    const merged = mergeConfig({ apiKey: 'k' });
    expect(merged.caching).toEqual({ systemPrompt: false });
  });
});

describe('AnthropicClient caching stats', () => {
  it('initializes cache token counters at zero', () => {
    const client = new AnthropicClient({ apiKey: 'k' });
    const stats = client.getStats();
    expect(stats.totalCacheCreationInputTokens).toBe(0);
    expect(stats.totalCacheReadInputTokens).toBe(0);
  });

  it('resetStats clears cache token counters', () => {
    const client = new AnthropicClient({ apiKey: 'k' });
    client.resetStats();
    const stats = client.getStats();
    expect(stats.totalCacheCreationInputTokens).toBe(0);
    expect(stats.totalCacheReadInputTokens).toBe(0);
  });

  it('exposes caching config through getConfig', () => {
    const client = new AnthropicClient({
      apiKey: 'k',
      caching: { systemPrompt: true },
    });
    expect(client.getConfig().caching).toEqual({ systemPrompt: true });
  });
});

describe('ManifestParser caching extension', () => {
  const baseManifest: OssaManifestWithAnthropic = {
    apiVersion: API_VERSION,
    kind: 'Agent',
    metadata: { name: 'cache-test', version: '1.0.0' },
    spec: { role: 'helper' },
  };

  it('returns undefined when extensions.anthropic.caching is absent', () => {
    const parser = new ManifestParser(baseManifest);
    expect(parser.getCaching()).toBeUndefined();
  });

  it('returns the caching block verbatim when present', () => {
    const parser = new ManifestParser({
      ...baseManifest,
      extensions: { anthropic: { caching: { systemPrompt: true } } },
    });
    expect(parser.getCaching()).toEqual({ systemPrompt: true });
  });
});
