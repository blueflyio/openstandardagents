/**
 * OSSA Manifest Serialization Service
 *
 * Transforms full OSSA manifests into compact, fingerprint, or full representations.
 * Compact: abbreviated fields, tool names only, no descriptions — for agent-to-agent handoff.
 * Fingerprint: identity + content hash — for routing and discovery.
 * Full: unmodified manifest — for storage and registry.
 */

import { createHash } from 'crypto';
import type { OssaAgent } from '../../types/index.js';

export type SerializationProfile = 'compact' | 'fingerprint' | 'full';

export interface CompactManifest {
  v: string;       // apiVersion
  k: string;       // kind
  n: string;       // name
  ns?: string;     // namespace
  ver?: string;    // version
  llm: string;     // provider/model
  tools?: string[];
  caps?: string[];
  tier?: string;
  eco?: string;    // execution_profile
}

export interface FingerprintManifest {
  n: string;       // name
  ns?: string;     // namespace
  ver?: string;    // version
  hash: string;    // content hash
  eco?: string;    // execution_profile
  llm?: string;    // provider/model (useful for routing)
}

export class SerializationService {
  /**
   * Serialize a manifest to the requested profile.
   */
  serialize(
    manifest: OssaAgent,
    profile: SerializationProfile,
  ): CompactManifest | FingerprintManifest | OssaAgent {
    switch (profile) {
      case 'compact':
        return this.toCompact(manifest);
      case 'fingerprint':
        return this.toFingerprint(manifest);
      case 'full':
        return this.toFull(manifest);
      default:
        throw new Error(`Unknown serialization profile: ${profile}`);
    }
  }

  /**
   * Compact: abbreviated keys, tool names only, no descriptions/extensions/observability.
   * Target: 60-120 tokens (vs 200-400 full).
   */
  toCompact(manifest: OssaAgent): CompactManifest {
    const llm = manifest.spec?.llm || manifest.agent?.llm;
    const tools = manifest.spec?.tools || manifest.agent?.tools;
    const caps = manifest.spec?.capabilities;

    const compact: CompactManifest = {
      v: manifest.apiVersion || 'unknown',
      k: manifest.kind || 'Agent',
      n: manifest.metadata?.name || manifest.agent?.name || 'unnamed',
      llm: llm ? `${llm.provider}/${llm.model}` : 'unknown',
    };

    // Optional fields — only include when present
    const ns = manifest.metadata?.labels?.namespace
      || (manifest.metadata as any)?.namespace;
    if (ns) compact.ns = ns;

    if (manifest.metadata?.version || manifest.agent?.version) {
      compact.ver = manifest.metadata?.version || manifest.agent?.version;
    }

    if (tools?.length) {
      compact.tools = tools
        .map(t => (typeof t === 'string' ? t : t.name))
        .filter(Boolean) as string[];
    }

    if (caps?.length) {
      compact.caps = caps.map(c => typeof c === 'string' ? c : c.id);
    }

    const securityTier = (manifest.security as Record<string, unknown>)?.tier;
    if (securityTier) {
      compact.tier = String(securityTier);
    }

    if (manifest.spec?.economics?.execution_profile) {
      compact.eco = manifest.spec.economics.execution_profile;
    }

    return compact;
  }

  /**
   * Fingerprint: identity + content hash.
   * Target: 15-30 tokens.
   */
  toFingerprint(manifest: OssaAgent): FingerprintManifest {
    const llm = manifest.spec?.llm || manifest.agent?.llm;

    const fp: FingerprintManifest = {
      n: manifest.metadata?.name || manifest.agent?.name || 'unnamed',
      hash: this.computeContentHash(manifest),
    };

    const ns = manifest.metadata?.labels?.namespace
      || (manifest.metadata as any)?.namespace;
    if (ns) fp.ns = ns;

    if (manifest.metadata?.version || manifest.agent?.version) {
      fp.ver = manifest.metadata?.version || manifest.agent?.version;
    }

    if (manifest.spec?.economics?.execution_profile) {
      fp.eco = manifest.spec.economics.execution_profile;
    }

    if (llm) {
      fp.llm = `${llm.provider}/${llm.model}`;
    }

    return fp;
  }

  /**
   * Full: deep copy of the original manifest.
   */
  toFull(manifest: OssaAgent): OssaAgent {
    return JSON.parse(JSON.stringify(manifest));
  }

  /**
   * Compute a stable SHA-256 content hash of the manifest.
   * Excludes volatile fields (annotations, extensions) to keep the hash stable
   * across deployments.
   */
  private computeContentHash(manifest: OssaAgent): string {
    // Hash the semantically meaningful content: spec + security + protocols
    const hashInput = {
      apiVersion: manifest.apiVersion,
      kind: manifest.kind,
      name: manifest.metadata?.name,
      version: manifest.metadata?.version,
      spec: manifest.spec,
      security: manifest.security,
      protocols: manifest.protocols,
    };

    return createHash('sha256')
      .update(this.stableStringify(hashInput))
      .digest('hex')
      .substring(0, 16); // 16-char truncated hash — sufficient for dedup
  }

  /**
   * Deterministic JSON serialization — sorts keys at every nesting level.
   */
  private stableStringify(obj: unknown): string {
    if (obj === null || obj === undefined) return 'null';
    if (typeof obj !== 'object') return JSON.stringify(obj);
    if (Array.isArray(obj)) {
      return '[' + obj.map(item => this.stableStringify(item)).join(',') + ']';
    }
    const keys = Object.keys(obj as Record<string, unknown>).sort();
    const pairs = keys.map(k =>
      JSON.stringify(k) + ':' + this.stableStringify((obj as Record<string, unknown>)[k])
    );
    return '{' + pairs.join(',') + '}';
  }
}
