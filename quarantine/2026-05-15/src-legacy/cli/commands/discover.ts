/**
 * OSSA Discover Command - Search for agents in the agent-protocol registry
 *
 * Usage:
 *   ossa discover [query]
 *   ossa discover "machine learning" --capability nlp
 *   ossa discover --org <your-org> --min-trust 0.8
 *   ossa discover --json
 */

import { DuadpClient } from '@bluefly/duadp';
import chalk from 'chalk';
import Table from 'cli-table3';
import { Command } from 'commander';
import {
  addRegistryOptions,
  resolveRegistryUrl,
} from '../utils/standard-options.js';

/**
 * Agent search result from agent-protocol API
 */
interface AgentSearchResult {
  gaid: string;
  name: string;
  organization?: string;
  capabilities: string[];
  trustLevel?: number;
  trustTier?: string;
  description?: string;
  verified?: boolean;
}

/**
 * Search filters for agent discovery
 */
interface SearchFilters {
  query?: string;
  capability?: string;
  org?: string;
  minTrust?: number;
  limit?: number;
}

/**
 * Agent Protocol Client for interacting with UADP registry
 */
class AgentProtocolClient {
  private client: DuadpClient;

  constructor(config?: { baseUrl?: string; apiKey?: string }) {
    const baseUrl =
      config?.baseUrl ||
      process.env.OSSA_REGISTRY_URL ||
      'https://uadp.blueflyagents.com';
    this.client = new DuadpClient(baseUrl, {
      token:
        config?.apiKey ||
        process.env.AGENT_PROTOCOL_TOKEN ||
        process.env.GITLAB_PRIVATE_TOKEN,
    });
  }

  /**
   * Search for agents in the registry using UADP
   */
  async searchAgents(
    query?: string,
    filters?: Omit<SearchFilters, 'query'>
  ): Promise<AgentSearchResult[]> {
    try {
      const response = await this.client.listAgents({
        search: query,
        limit: filters?.limit,
      });

      // Map UADP OssaAgent to AgentSearchResult
      return response.data
        .map((agent: any) => {
          // Handle variations in agent schema mapping
          const capabilities: any[] = agent.spec?.capabilities || [];
          const mappedCapabilities = capabilities.map((c: any) =>
            typeof c === 'string' ? c : c.name || 'unknown'
          );

          // Map Tier 1 to 4 to a trust score 0-1
          let trustLevel = 0.5;
          const tier = agent.security?.tier;
          if (tier === 'tier_4_system_admin') trustLevel = 1.0;
          else if (tier === 'tier_3_write_elevated') trustLevel = 0.8;
          else if (tier === 'tier_2_write_limited') trustLevel = 0.6;
          else if (tier === 'tier_1_read') trustLevel = 0.4;

          return {
            gaid:
              (agent.metadata?.catalog as any)?.catalog_id ||
              `uadp://${(this.client as any).nodeInfo?.node_id || 'remote'}/${agent.metadata?.name}`,
            name: agent.metadata?.name || 'unknown',
            organization:
              (agent.metadata?.identity as any)?.namespace || 'community',
            capabilities: mappedCapabilities,
            trustLevel: trustLevel,
            trustTier: tier || 'unverified',
            description: agent.metadata?.description || '',
            verified: !!(agent.metadata?.identity as any)?.publisher?.pgp_key,
          };
        })
        .filter((a: AgentSearchResult) => {
          if (filters?.minTrust && (a.trustLevel || 0) < filters.minTrust)
            return false;
          if (filters?.org && a.organization !== filters.org) return false;
          if (
            filters?.capability &&
            !a.capabilities.includes(filters.capability)
          )
            return false;
          return true;
        });
    } catch (error: any) {
      throw new Error(`UADP search failed: ${error.message}`);
    }
  }
}

/**
 * Display search results in table format
 */
function displayTable(results: AgentSearchResult[]): void {
  const table = new Table({
    head: [
      chalk.cyan('Name'),
      chalk.cyan('GAID'),
      chalk.cyan('Capabilities'),
      chalk.cyan('Trust Level'),
    ],
    colWidths: [25, 30, 35, 15],
    wordWrap: true,
  });

  for (const agent of results) {
    const capabilities = agent.capabilities.slice(0, 3).join(', ');
    const capDisplay =
      agent.capabilities.length > 3
        ? `${capabilities}... (+${agent.capabilities.length - 3})`
        : capabilities;

    const trustDisplay = agent.trustLevel
      ? `${(agent.trustLevel * 100).toFixed(0)}%`
      : agent.trustTier || 'N/A';

    table.push([
      agent.name,
      chalk.gray(agent.gaid),
      capDisplay || chalk.gray('None'),
      trustDisplay,
    ]);
  }

  console.log(table.toString());
}

/**
 * Main discover command
 */
export const discoverCommand = new Command('discover')
  .description('Search for agents in the agent-protocol registry')
  .argument('[query]', 'Search query')
  .option('--capability <capability>', 'Filter by capability')
  .option('--org <organization>', 'Filter by organization')
  .option('--min-trust <level>', 'Minimum trust level (0.0 - 1.0)', parseFloat)
  .option('--json', 'Output JSON format')
  .option('--limit <number>', 'Maximum results', '10');

addRegistryOptions(discoverCommand);

discoverCommand.action(
  async (
    query: string | undefined,
    options: {
      capability?: string;
      org?: string;
      minTrust?: number;
      json?: boolean;
      limit?: string;
      registry?: string;
      apiKey?: string;
    }
  ) => {
    console.error(`DEPRECATED_COMMAND
old=ossa discover
replacement=duadp discover
proxy_allowed=false
reason=OSSA does not own runtime discovery or publication`);
    process.exit(2);

  }
);
