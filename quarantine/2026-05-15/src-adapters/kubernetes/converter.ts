/**
 * Kubernetes CRD Converter
 * Converts OSSA manifest to Kubernetes Custom Resource Definitions
 *
 * Generates KAgent-compatible (kagent.dev) agent definitions:
 * - Agent CRD (v1alpha2 Declarative Agent)
 * - ModelConfig companion resource
 * - MCP server tool references
 * - Full k8s deployment bundle (Deployment, Service, ConfigMap, RBAC)
 */

import type { OssaAgent } from '../../types/index.js';

export interface KAgentCRD {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    namespace: string;
    labels: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec: Record<string, unknown>;
}

export interface KAgentModelConfig {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    namespace: string;
  };
  spec: {
    provider: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  };
}

export interface K8sDeploymentBundle {
  agent: KAgentCRD;
  modelConfig: KAgentModelConfig;
  deployment: Record<string, unknown>;
  service: Record<string, unknown>;
  configMap: Record<string, unknown>;
  serviceAccount: Record<string, unknown>;
}

export class KubernetesConverter {
  /**
   * Convert OSSA manifest to KAgent v1alpha2 Agent CRD
   */
  convert(
    manifest: OssaAgent,
    options?: { namespace?: string }
  ): { agent: KAgentCRD; modelConfig: KAgentModelConfig } {
    const meta = manifest.metadata || { name: 'agent', version: '0.0.0' };
    const spec = manifest.spec as Record<string, unknown>;
    const llm = spec.llm as
      | {
          provider?: string;
          model?: string;
          temperature?: number;
          maxTokens?: number;
        }
      | undefined;

    const namespace = options?.namespace || 'kagent';
    const agentName = this.sanitizeName(meta.name);

    // Map OSSA tools to kagent McpServer tool format
    const ossaTools = (spec.tools || []) as Array<Record<string, unknown>>;
    const kagentTools = ossaTools.map((t) => {
      if (t.type === 'mcp') {
        return {
          type: 'McpServer',
          mcpServer: {
            name: (t.server as string) || (t.name as string) || 'tool-server',
            kind: 'RemoteMCPServer',
            ...(t.toolNames ? { toolNames: t.toolNames } : {}),
          },
        };
      }
      return {
        type: 'McpServer',
        mcpServer: {
          name: (t.name as string) || 'tool-server',
          kind: 'RemoteMCPServer',
        },
      };
    });

    // Build the v1alpha2 Agent CRD
    const agent: KAgentCRD = {
      apiVersion: 'kagent.dev/v1alpha2',
      kind: 'Agent',
      metadata: {
        name: agentName,
        namespace,
        labels: {
          'ossa.dev/name': meta.name,
          'ossa.dev/version': meta.version || '0.0.0',
          'app.kubernetes.io/managed-by': 'ossa',
        },
        annotations: {
          'ossa.dev/api-version': manifest.apiVersion || 'ossa/v0.4',
          'ossa.dev/kind': manifest.kind || 'Agent',
        },
      },
      spec: {
        description: meta.description || '',
        type: 'Declarative',
        declarative: {
          modelConfig: `${agentName}-model-config`,
          systemMessage: (spec.role as string) || '',
          tools: kagentTools,
        },
      },
    };

    // Build the ModelConfig companion resource
    const modelConfig: KAgentModelConfig = {
      apiVersion: 'kagent.dev/v1alpha2',
      kind: 'ModelConfig',
      metadata: {
        name: `${agentName}-model-config`,
        namespace,
      },
      spec: {
        provider: llm?.provider || 'openai',
        model: llm?.model || 'gpt-4',
        ...(llm?.temperature != null ? { temperature: llm.temperature } : {}),
        ...(llm?.maxTokens != null ? { maxTokens: llm.maxTokens } : {}),
      },
    };

    return { agent, modelConfig };
  }

  /**
   * Convert OSSA manifest to a full Kubernetes deployment bundle
   */
  convertFullBundle(
    manifest: OssaAgent,
    options?: { namespace?: string; image?: string; replicas?: number }
  ): K8sDeploymentBundle {
    const { agent, modelConfig } = this.convert(manifest, options);
    const meta = manifest.metadata || { name: 'agent', version: '0.0.0' };
    const namespace = options?.namespace || 'kagent';
    const agentName = this.sanitizeName(meta.name);
    const image =
      options?.image || `ossa/${agentName}:${meta.version || 'latest'}`;
    const replicas = options?.replicas || 1;

    const labels = {
      app: agentName,
      'app.kubernetes.io/name': agentName,
      'app.kubernetes.io/managed-by': 'ossa',
    };

    const deployment = {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: agentName,
        namespace,
        labels,
      },
      spec: {
        replicas,
        selector: { matchLabels: { app: agentName } },
        template: {
          metadata: { labels },
          spec: {
            serviceAccountName: agentName,
            containers: [
              {
                name: agentName,
                image,
                ports: [{ containerPort: 8080, name: 'http' }],
                env: [
                  {
                    name: 'AGENT_NAME',
                    value: meta.name,
                  },
                  {
                    name: 'LLM_PROVIDER',
                    value: manifest.spec?.llm?.provider || 'openai',
                  },
                  {
                    name: 'LLM_MODEL',
                    value: manifest.spec?.llm?.model || 'gpt-4',
                  },
                ],
                resources: {
                  requests: { cpu: '100m', memory: '128Mi' },
                  limits: { cpu: '500m', memory: '512Mi' },
                },
                livenessProbe: {
                  httpGet: { path: '/healthz', port: 'http' },
                  initialDelaySeconds: 10,
                  periodSeconds: 30,
                },
                readinessProbe: {
                  httpGet: { path: '/readyz', port: 'http' },
                  initialDelaySeconds: 5,
                  periodSeconds: 10,
                },
              },
            ],
          },
        },
      },
    };

    const service = {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: {
        name: agentName,
        namespace,
        labels,
      },
      spec: {
        selector: { app: agentName },
        ports: [{ port: 80, targetPort: 'http', protocol: 'TCP' }],
        type: 'ClusterIP',
      },
    };

    const configMap = {
      apiVersion: 'v1',
      kind: 'ConfigMap',
      metadata: {
        name: `${agentName}-config`,
        namespace,
        labels,
      },
      data: {
        'agent.ossa.yaml': JSON.stringify(manifest, null, 2),
        AGENT_NAME: meta.name,
        AGENT_VERSION: meta.version || '0.0.0',
      },
    };

    const serviceAccount = {
      apiVersion: 'v1',
      kind: 'ServiceAccount',
      metadata: {
        name: agentName,
        namespace,
        labels,
      },
    };

    return {
      agent,
      modelConfig,
      deployment,
      service,
      configMap,
      serviceAccount,
    };
  }

  /**
   * Sanitize name for Kubernetes resource naming (lowercase, alphanumeric, hyphens)
   */
  private sanitizeName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 63);
  }
}
