/**
 * OpenClaw Converter
 *
 * Projects an OSSA agent manifest into the subset of OpenClaw's runtime
 * config (openclaw.json / `openclaw config set --batch-json`) that OpenClaw
 * itself consumes as desired state.
 *
 * This is a PROJECTION, not another agent definition: the OSSA manifest
 * remains the single source of truth. Only fields OpenClaw actually owns
 * as runtime configuration are mapped here -- everything else in the OSSA
 * manifest (governance, separation-of-duties, access, autonomy, etc.) is
 * Bluefly/Cedar/ContractPlane authority and is intentionally NOT projected,
 * since OpenClaw has no equivalent runtime surface for it.
 *
 * Ported from feature/openclaw-export-projection (f225c1d), which was
 * written against the quarantined src/ architecture. This is the same
 * logic, re-homed onto the canonical packages/cli.
 */

export interface OssaAgentManifest {
  metadata?: Record<string, unknown>;
  spec?: Record<string, unknown>;
}

export interface OpenClawProjection {
  agents: {
    [runtimeAgentId: string]: {
      name: string;
      model: {
        primary: string;
      };
      skills?: string[];
      tools?: {
        mcp?: string[];
      };
      /**
       * OSSA identity provenance, embedded per-agent (not only at the
       * top-level projection object) so it survives a downstream
       * transform that only picks `projection.agents[id]` -- e.g. an
       * agent-docker `config set --batch-json` op scoped to that one
       * path. `machine_name` (runtimeAgentId, the object key above) is
       * a runtime-safe alias the OSSA manifest itself declares
       * (metadata.machine_name) -- it is NOT a rename of the canonical
       * identity. canonicalAgentId/gaid always come from
       * metadata.name/metadata.gaid, verbatim.
       */
      ossa: {
        canonicalAgentId: string;
        gaid?: string;
        version?: string;
      };
    };
  };
  mcp?: {
    servers?: Array<{ uri: string; description?: string }>;
  };
  diagnostics?: {
    otel?: {
      endpoint?: string;
    };
  };
  _provenance: {
    ossaManifest: string;
    ossaVersion: string;
    ossaGaid?: string;
    generatedAt: string;
  };
}

export class OpenClawConverter {
  /**
   * Convert an OSSA agent manifest to an OpenClaw runtime-config projection.
   */
  convert(manifest: OssaAgentManifest): OpenClawProjection {
    const spec = (manifest.spec || {}) as Record<string, unknown>;
    const metadata = (manifest.metadata || {}) as Record<string, unknown>;

    if (!metadata.name) {
      throw new Error(
        'openclaw export: manifest metadata.name is required - refusing to ' +
          'generate a projection with no canonical OSSA identity to preserve.',
      );
    }
    const canonicalAgentId = String(metadata.name);
    const agentId = String(metadata.machine_name || canonicalAgentId);
    const gaid = metadata.gaid ? String(metadata.gaid) : undefined;
    const version = metadata.version ? String(metadata.version) : undefined;
    const llm = (spec.llm || {}) as Record<string, unknown>;
    const model = String(llm.model || '');

    const skills = Array.isArray(spec.skills)
      ? (spec.skills as Array<Record<string, unknown> | string>).map((s) =>
          typeof s === 'string' ? s : String(s.id || s.name || '')
        )
      : undefined;

    const mcpTools = (spec.tools as Record<string, unknown> | undefined)?.mcp;
    const mcpServers = Array.isArray(mcpTools)
      ? (mcpTools as Array<Record<string, unknown>>).map((m) => ({
          uri: String(m.uri || ''),
          description: m.description ? String(m.description) : undefined,
        }))
      : undefined;

    const deployment = (spec.deployment || {}) as Record<string, unknown>;
    const environment = (deployment.environment || {}) as Record<
      string,
      unknown
    >;
    const otelEndpoint = environment.OTEL_EXPORTER_OTLP_ENDPOINT
      ? String(environment.OTEL_EXPORTER_OTLP_ENDPOINT)
      : undefined;

    const projection: OpenClawProjection = {
      agents: {
        [agentId]: {
          name: canonicalAgentId,
          model: { primary: model },
          ...(skills && skills.length ? { skills } : {}),
          ...(mcpServers && mcpServers.length
            ? { tools: { mcp: mcpServers.map((m) => m.uri) } }
            : {}),
          ossa: {
            canonicalAgentId,
            ...(gaid ? { gaid } : {}),
            ...(version ? { version } : {}),
          },
        },
      },
      ...(mcpServers && mcpServers.length ? { mcp: { servers: mcpServers } } : {}),
      ...(otelEndpoint ? { diagnostics: { otel: { endpoint: otelEndpoint } } } : {}),
      _provenance: {
        ossaManifest: canonicalAgentId,
        ossaVersion: version ?? 'unknown',
        ossaGaid: gaid,
        generatedAt: new Date().toISOString(),
      },
    };

    return projection;
  }

  /**
   * Generate the projection as a JSON string.
   */
  generateJSON(manifest: OssaAgentManifest): string {
    return JSON.stringify(this.convert(manifest), null, 2);
  }
}
