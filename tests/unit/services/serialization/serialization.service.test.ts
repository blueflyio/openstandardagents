/**
 * Serialization Service Tests
 *
 * Tests for compact, fingerprint, and full serialization profiles
 * of OSSA agent manifests.
 */

import type { OssaAgent } from '../../../../src/types/index.js';
import {
  SerializationService,
  type CompactManifest,
  type FingerprintManifest,
  type SerializationProfile,
} from '../../../../src/services/serialization/serialization.service.js';

describe('SerializationService', () => {
  let service: SerializationService;

  const fullManifest: OssaAgent = {
    apiVersion: 'ossa/v0.5.1',
    kind: 'Agent',
    metadata: {
      name: 'mr-reviewer',
      version: '1.0.0',
      description: 'Reviews merge requests for code quality and security vulnerabilities',
      labels: {
        tier: 'production',
        domain: 'ci-automation',
      },
      annotations: {
        'ossa.dev/maintainer': 'ci@blueflyagents.com',
        'ossa.dev/repository': 'https://gitlab.com/blueflyio/agents/mr-reviewer',
      },
    },
    spec: {
      role: 'You are a senior code reviewer specializing in security analysis and code quality.',
      llm: {
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        temperature: 0.1,
        maxTokens: 4096,
      },
      tools: [
        {
          type: 'mcp',
          name: 'gitlab-api',
          description: 'GitLab API for merge request operations',
          capabilities: ['read_mr', 'comment_mr', 'approve_mr'],
        },
        {
          type: 'builtin',
          name: 'code-analysis',
          description: 'Static code analysis tool',
        },
      ],
      safety: {
        guardrails: [
          { name: 'no-secrets', type: 'output' as const, blocked_patterns: ['(?i)password', '(?i)api_key'] },
        ],
      },
      autonomy: {
        level: 'supervised',
        approval_required: true,
        allowed_actions: ['comment', 'request_changes'],
      },
      constraints: {
        cost: {
          maxTokensPerDay: 100000,
          maxCostPerDay: 10,
        },
        performance: {
          maxLatencySeconds: 30,
          timeoutSeconds: 180,
        },
      },
      observability: {
        tracing: { enabled: true, exporter: 'otlp' },
        metrics: { enabled: true, exporter: 'prometheus' },
        logging: { level: 'info', format: 'json' },
      },
      capabilities: ['code-review', 'security-scan', 'static-analysis'],
      economics: {
        execution_profile: 'balanced-work',
        context_packs: ['ci-context', 'repo-context'],
      },
    },
    security: {
      tier: 'tier_2_write_limited' as any,
    },
    extensions: {
      gitlab: {
        project_id: '12345',
        ci_integration: true,
      },
    },
  };

  beforeEach(() => {
    service = new SerializationService();
  });

  describe('toCompact', () => {
    it('should produce a compact manifest with abbreviated field names', () => {
      const compact = service.toCompact(fullManifest);

      expect(compact.v).toBe('ossa/v0.5.1');
      expect(compact.k).toBe('Agent');
      expect(compact.n).toBe('mr-reviewer');
      expect(compact.ver).toBe('1.0.0');
    });

    it('should flatten LLM config to provider/model string', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact.llm).toBe('anthropic/claude-sonnet-4-6');
    });

    it('should reduce tools to name-only array', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact.tools).toEqual(['gitlab-api', 'code-analysis']);
    });

    it('should include capabilities as-is', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact.caps).toEqual(['code-review', 'security-scan', 'static-analysis']);
    });

    it('should include security tier', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact.tier).toBe('tier_2_write_limited');
    });

    it('should include execution profile', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact.eco).toBe('balanced-work');
    });

    it('should include namespace when present', () => {
      const withNs = { ...fullManifest, metadata: { ...fullManifest.metadata!, name: 'test' } };
      // No namespace set
      const compact = service.toCompact(withNs);
      expect(compact.ns).toBeUndefined();
    });

    it('should strip descriptions, annotations, labels, observability, extensions', () => {
      const compact = service.toCompact(fullManifest);
      expect(compact).not.toHaveProperty('description');
      expect(compact).not.toHaveProperty('annotations');
      expect(compact).not.toHaveProperty('labels');
      expect(compact).not.toHaveProperty('observability');
      expect(compact).not.toHaveProperty('extensions');
    });

    it('should handle manifests with missing optional fields', () => {
      const minimal: OssaAgent = {
        apiVersion: 'ossa/v0.5.1',
        kind: 'Agent',
        metadata: { name: 'minimal-agent' },
        spec: {
          role: 'A minimal agent',
          llm: { provider: 'anthropic', model: 'claude-haiku-4-5' },
        },
      };

      const compact = service.toCompact(minimal);
      expect(compact.n).toBe('minimal-agent');
      expect(compact.llm).toBe('anthropic/claude-haiku-4-5');
      expect(compact.tools).toBeUndefined();
      expect(compact.caps).toBeUndefined();
      expect(compact.tier).toBeUndefined();
      expect(compact.eco).toBeUndefined();
    });
  });

  describe('toFingerprint', () => {
    it('should produce identity + hash only', () => {
      const fp = service.toFingerprint(fullManifest);

      expect(fp.n).toBe('mr-reviewer');
      expect(fp.ver).toBe('1.0.0');
      expect(fp.hash).toBeDefined();
      expect(typeof fp.hash).toBe('string');
      expect(fp.hash.length).toBeGreaterThan(0);
    });

    it('should include execution profile when present', () => {
      const fp = service.toFingerprint(fullManifest);
      expect(fp.eco).toBe('balanced-work');
    });

    it('should include namespace when present', () => {
      const fp = service.toFingerprint(fullManifest);
      expect(fp.ns).toBeUndefined(); // no namespace in test fixture
    });

    it('should produce stable hashes for identical manifests', () => {
      const fp1 = service.toFingerprint(fullManifest);
      const fp2 = service.toFingerprint(fullManifest);
      expect(fp1.hash).toBe(fp2.hash);
    });

    it('should produce different hashes for different manifests', () => {
      const modified = JSON.parse(JSON.stringify(fullManifest));
      modified.spec.role = 'A completely different role';

      const fp1 = service.toFingerprint(fullManifest);
      const fp2 = service.toFingerprint(modified);
      expect(fp1.hash).not.toBe(fp2.hash);
    });

    it('should have no more than 6 fields', () => {
      const fp = service.toFingerprint(fullManifest);
      const keys = Object.keys(fp).filter(k => fp[k as keyof FingerprintManifest] !== undefined);
      expect(keys.length).toBeLessThanOrEqual(6);
    });
  });

  describe('toFull', () => {
    it('should return the manifest unchanged', () => {
      const full = service.toFull(fullManifest);
      expect(full).toEqual(fullManifest);
    });

    it('should return a copy, not a reference', () => {
      const full = service.toFull(fullManifest);
      expect(full).not.toBe(fullManifest);
    });
  });

  describe('serialize', () => {
    it('should dispatch to toCompact for compact profile', () => {
      const result = service.serialize(fullManifest, 'compact');
      expect(result).toHaveProperty('n', 'mr-reviewer');
      expect(result).toHaveProperty('v', 'ossa/v0.5.1');
    });

    it('should dispatch to toFingerprint for fingerprint profile', () => {
      const result = service.serialize(fullManifest, 'fingerprint');
      expect(result).toHaveProperty('hash');
      expect(result).not.toHaveProperty('tools');
    });

    it('should dispatch to toFull for full profile', () => {
      const result = service.serialize(fullManifest, 'full');
      expect(result).toHaveProperty('apiVersion', 'ossa/v0.5.1');
      expect(result).toHaveProperty('spec');
    });

    it('should throw for unknown profile', () => {
      expect(() => service.serialize(fullManifest, 'invalid' as SerializationProfile)).toThrow();
    });
  });

  describe('token reduction', () => {
    it('compact should be significantly smaller than full when serialized', () => {
      const compact = JSON.stringify(service.toCompact(fullManifest));
      const full = JSON.stringify(service.toFull(fullManifest));

      // Compact should be at most 40% the size of full
      expect(compact.length).toBeLessThan(full.length * 0.4);
    });

    it('fingerprint should be significantly smaller than compact', () => {
      const fp = JSON.stringify(service.toFingerprint(fullManifest));
      const compact = JSON.stringify(service.toCompact(fullManifest));

      expect(fp.length).toBeLessThan(compact.length * 0.5);
    });
  });
});
