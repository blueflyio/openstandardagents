/**
 * Anthropic Adapter Configuration
 * Configuration management for Claude/Anthropic runtime
 */

/**
 * Anthropic model options
 *
 * Current GA aliases (recommended) come first. Legacy aliases (still active)
 * follow. Retired/dated IDs are kept in the union and pricing tables below for
 * backwards compatibility with stored manifests and cost calculations against
 * historical data — they will return 404 if used in a live API call.
 */
export type AnthropicModel =
  // Current GA (use these by default)
  | 'claude-opus-4-7'
  | 'claude-opus-4-6'
  | 'claude-sonnet-4-6'
  | 'claude-haiku-4-5'
  // Legacy (still active)
  | 'claude-opus-4-5'
  | 'claude-opus-4-1'
  | 'claude-opus-4-0'
  | 'claude-sonnet-4-5'
  | 'claude-sonnet-4-0'
  // Retired/deprecated (kept for round-trip and legacy cost calc)
  | 'claude-3-5-sonnet-20241022'
  | 'claude-3-5-haiku-20241022'
  | 'claude-3-opus-20240229'
  | 'claude-3-sonnet-20240229'
  | 'claude-3-haiku-20240307'
  | 'claude-2.1'
  | 'claude-2.0'
  | 'claude-instant-1.2';

/**
 * Default models by category. Aliases resolve to the latest dated snapshot
 * for that family on the API side.
 */
export const DEFAULT_MODELS = {
  /** Highest intelligence, best for complex tasks */
  opus: 'claude-opus-4-7' as AnthropicModel,
  /** Balanced performance and cost (recommended general-purpose default) */
  sonnet: 'claude-sonnet-4-6' as AnthropicModel,
  /** Fastest, most cost-effective */
  haiku: 'claude-haiku-4-5' as AnthropicModel,
  /** Default model */
  default: 'claude-sonnet-4-6' as AnthropicModel,
} as const;

/**
 * Model pricing per 1M tokens (USD).
 *
 * Retired/deprecated entries retained for `calculateCost` against historical
 * usage data. Source: platform.claude.com/docs/en/about-claude/models/overview
 */
export const MODEL_PRICING = {
  // Current GA
  'claude-opus-4-7': { input: 5.0, output: 25.0 },
  'claude-opus-4-6': { input: 5.0, output: 25.0 },
  'claude-sonnet-4-6': { input: 3.0, output: 15.0 },
  'claude-haiku-4-5': { input: 1.0, output: 5.0 },
  // Legacy (still active)
  'claude-opus-4-5': { input: 5.0, output: 25.0 },
  'claude-opus-4-1': { input: 15.0, output: 75.0 },
  'claude-opus-4-0': { input: 15.0, output: 75.0 },
  'claude-sonnet-4-5': { input: 3.0, output: 15.0 },
  'claude-sonnet-4-0': { input: 3.0, output: 15.0 },
  // Retired/deprecated
  'claude-3-5-sonnet-20241022': { input: 3.0, output: 15.0 },
  'claude-3-5-haiku-20241022': { input: 0.8, output: 4.0 },
  'claude-3-opus-20240229': { input: 15.0, output: 75.0 },
  'claude-3-sonnet-20240229': { input: 3.0, output: 15.0 },
  'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
  'claude-2.1': { input: 8.0, output: 24.0 },
  'claude-2.0': { input: 8.0, output: 24.0 },
  'claude-instant-1.2': { input: 0.8, output: 2.4 },
} as const;

/**
 * Model context windows (tokens).
 *
 * Opus 4.7 / 4.6 and Sonnet 4.6 are 1M at standard pricing. Older Claude 4.x
 * is 200K. Sonnet 4.5 supports 1M via beta header but is 200K by default.
 */
export const MODEL_CONTEXT_WINDOWS = {
  // Current GA
  'claude-opus-4-7': 1000000,
  'claude-opus-4-6': 1000000,
  'claude-sonnet-4-6': 1000000,
  'claude-haiku-4-5': 200000,
  // Legacy (still active)
  'claude-opus-4-5': 200000,
  'claude-opus-4-1': 200000,
  'claude-opus-4-0': 200000,
  'claude-sonnet-4-5': 200000,
  'claude-sonnet-4-0': 200000,
  // Retired/deprecated
  'claude-3-5-sonnet-20241022': 200000,
  'claude-3-5-haiku-20241022': 200000,
  'claude-3-opus-20240229': 200000,
  'claude-3-sonnet-20240229': 200000,
  'claude-3-haiku-20240307': 200000,
  'claude-2.1': 200000,
  'claude-2.0': 100000,
  'claude-instant-1.2': 100000,
} as const;

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  /** Requests per minute */
  requestsPerMinute?: number;
  /** Tokens per minute */
  tokensPerMinute?: number;
  /** Tokens per day */
  tokensPerDay?: number;
  /** Enable automatic retry with backoff */
  enableRetry?: boolean;
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Initial retry delay (ms) */
  initialRetryDelay?: number;
  /** Maximum retry delay (ms) */
  maxRetryDelay?: number;
}

/**
 * Default rate limits (tier 1)
 */
export const DEFAULT_RATE_LIMITS: Required<RateLimitConfig> = {
  requestsPerMinute: 50,
  tokensPerMinute: 40000,
  tokensPerDay: 1000000,
  enableRetry: true,
  maxRetries: 3,
  initialRetryDelay: 1000,
  maxRetryDelay: 60000,
};

/**
 * Prompt caching configuration. Opt-in only — the Anthropic API charges a
 * one-time write cost on the first request that creates the cache entry, so
 * caching is off by default. Recommended for long stable system prompts.
 */
export interface CachingConfig {
  /**
   * When true, the system prompt is sent with `cache_control: ephemeral` so
   * subsequent requests within the cache window read it back without paying
   * the full input-token cost. Tracked on `Usage` as
   * `cache_creation_input_tokens` / `cache_read_input_tokens`.
   */
  systemPrompt?: boolean;
}

/**
 * Anthropic adapter configuration
 */
export interface AnthropicConfig {
  /** API key (or use ANTHROPIC_API_KEY env var) */
  apiKey?: string;
  /** Model to use */
  model?: AnthropicModel;
  /** Temperature (0-1) */
  temperature?: number;
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Top P sampling */
  topP?: number;
  /** Stop sequences */
  stopSequences?: string[];
  /** Rate limiting configuration */
  rateLimit?: RateLimitConfig;
  /** Enable streaming responses */
  streaming?: boolean;
  /** Custom base URL (for proxy/testing) */
  baseURL?: string;
  /** Request timeout (ms) */
  timeout?: number;
  /** Enable debug logging */
  debug?: boolean;
  /** Opt-in prompt caching. Off by default. */
  caching?: CachingConfig;
}

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: Required<
  Omit<AnthropicConfig, 'apiKey' | 'baseURL'>
> = {
  model: DEFAULT_MODELS.default,
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1.0,
  stopSequences: [],
  rateLimit: DEFAULT_RATE_LIMITS,
  streaming: false,
  timeout: 120000, // 2 minutes
  debug: false,
  caching: { systemPrompt: false },
};

/**
 * Merge user config with defaults
 */
export function mergeConfig(
  userConfig?: AnthropicConfig
): Required<AnthropicConfig> {
  return {
    apiKey: userConfig?.apiKey || process.env.ANTHROPIC_API_KEY || '',
    model: userConfig?.model || DEFAULT_CONFIG.model,
    temperature: userConfig?.temperature ?? DEFAULT_CONFIG.temperature,
    maxTokens: userConfig?.maxTokens ?? DEFAULT_CONFIG.maxTokens,
    topP: userConfig?.topP ?? DEFAULT_CONFIG.topP,
    stopSequences: userConfig?.stopSequences || DEFAULT_CONFIG.stopSequences,
    rateLimit: {
      ...DEFAULT_RATE_LIMITS,
      ...userConfig?.rateLimit,
    },
    streaming: userConfig?.streaming ?? DEFAULT_CONFIG.streaming,
    baseURL: userConfig?.baseURL || 'https://api.anthropic.com',
    timeout: userConfig?.timeout ?? DEFAULT_CONFIG.timeout,
    debug: userConfig?.debug ?? DEFAULT_CONFIG.debug,
    caching: {
      ...DEFAULT_CONFIG.caching,
      ...userConfig?.caching,
    },
  };
}

/**
 * Validate configuration
 */
export function validateConfig(config: Required<AnthropicConfig>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  // Validate API key
  if (!config.apiKey || config.apiKey.trim() === '') {
    errors.push(
      'API key is required. Set ANTHROPIC_API_KEY env var or pass apiKey in config'
    );
  }

  // Validate temperature
  if (config.temperature < 0 || config.temperature > 1) {
    errors.push('Temperature must be between 0 and 1');
  }

  // Validate maxTokens
  if (config.maxTokens < 1) {
    errors.push('maxTokens must be at least 1');
  }

  const contextWindow = MODEL_CONTEXT_WINDOWS[config.model];
  if (config.maxTokens > contextWindow) {
    errors.push(
      `maxTokens (${config.maxTokens}) exceeds model context window (${contextWindow})`
    );
  }

  // Validate topP
  if (config.topP < 0 || config.topP > 1) {
    errors.push('topP must be between 0 and 1');
  }

  // Validate timeout
  if (config.timeout < 1000) {
    errors.push('timeout must be at least 1000ms');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Calculate estimated cost for a request
 */
export function calculateCost(
  model: AnthropicModel,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_PRICING[model];
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return inputCost + outputCost;
}

/**
 * Get recommended model for a task
 */
export function getRecommendedModel(options: {
  complexity?: 'low' | 'medium' | 'high';
  speed?: 'fast' | 'balanced' | 'quality';
  budget?: 'low' | 'medium' | 'high';
}): AnthropicModel {
  const {
    complexity = 'medium',
    speed = 'balanced',
    budget = 'medium',
  } = options;

  // High complexity always needs Opus
  if (complexity === 'high') {
    return DEFAULT_MODELS.opus;
  }

  // Low complexity can use Haiku
  if (complexity === 'low') {
    return DEFAULT_MODELS.haiku;
  }

  // Medium complexity - consider speed and budget
  if (speed === 'fast' || budget === 'low') {
    return DEFAULT_MODELS.haiku;
  }

  if (budget === 'high' || speed === 'quality') {
    return DEFAULT_MODELS.opus;
  }

  // Default to Sonnet for balanced performance
  return DEFAULT_MODELS.sonnet;
}

/**
 * Returns true for Claude 4.x and later model IDs (opus-4-*, sonnet-4-*,
 * haiku-4-*). Matches both alias form (`claude-opus-4-7`) and dated snapshots.
 * Older Claude 3.x and Claude 2.x return false.
 */
export function isClaude4OrLater(model: string): boolean {
  return /^claude-(opus|sonnet|haiku)-4-/.test(model);
}

/**
 * Returns true if the model removes sampling parameters
 * (`temperature`/`top_p`/`top_k`). Currently: Opus 4.7 only. Sending any of
 * those to such a model returns 400 invalid_request_error.
 */
export function modelRemovesSamplingParams(model: string): boolean {
  return model === 'claude-opus-4-7' || model.startsWith('claude-opus-4-7-');
}

/**
 * Sampling parameters in Anthropic SDK wire shape (snake_case).
 */
export interface SamplingParams {
  temperature?: number;
  top_p?: number;
  top_k?: number;
}

/**
 * Build the sampling parameter subset to send to `messages.create` /
 * `messages.stream` for a given model. Encodes the model-family rules:
 *
 * - **Opus 4.7 (and later snapshots)**: returns `{}` — sampling parameters
 *   were removed and the API returns 400 if any are sent.
 * - **Other Claude 4.x**: sends only one of `temperature` *or* `top_p`
 *   (preferring `temperature` when both are set on the input config — the
 *   API rejects both being present). `top_k` passes through.
 * - **Pre-Claude 4 (3.x, 2.x)**: passes whatever is configured.
 *
 * `undefined` fields in the input are omitted from the output.
 */
export function buildSamplingParams(
  model: string,
  config: { temperature?: number; topP?: number; topK?: number }
): SamplingParams {
  if (modelRemovesSamplingParams(model)) {
    return {};
  }

  const out: SamplingParams = {};

  if (isClaude4OrLater(model)) {
    // Claude 4.x rejects both temperature AND top_p in the same request.
    // Prefer temperature when present; fall back to top_p only if temperature
    // was not configured.
    if (config.temperature !== undefined) {
      out.temperature = config.temperature;
    } else if (config.topP !== undefined) {
      out.top_p = config.topP;
    }
    if (config.topK !== undefined) {
      out.top_k = config.topK;
    }
    return out;
  }

  // Pre-Claude 4: pass whatever is set, as before.
  if (config.temperature !== undefined) out.temperature = config.temperature;
  if (config.topP !== undefined) out.top_p = config.topP;
  if (config.topK !== undefined) out.top_k = config.topK;
  return out;
}
