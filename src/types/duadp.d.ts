/**
 * Ambient type declarations for @bluefly/duadp
 *
 * The DUADP client package is an optional peer dependency used by CLI commands
 * (discover, verify, publish, search, workspace). These declarations allow
 * TypeScript to compile without the package installed locally.
 *
 * When @bluefly/duadp is installed, its own typings take precedence.
 */
declare module '@bluefly/duadp' {
  export interface DuadpClientOptions {
    token?: string;
    timeout?: number;
  }

  export interface ListAgentsOptions {
    query?: string;
    search?: string;
    capability?: string;
    org?: string;
    minTrust?: number;
    limit?: number;
    offset?: number;
    [key: string]: unknown;
  }

  export interface ListAgentsResponse {
    data: unknown[];
    [key: string]: unknown;
  }

  export interface PublishResult {
    success: boolean;
    gaid?: string;
    error?: string;
    trust_verification?: { verified_tier?: string; [key: string]: unknown };
    [key: string]: unknown;
  }

  export interface SearchOptions {
    query?: string;
    limit?: number;
    [key: string]: unknown;
  }

  export interface WebFingerLink {
    rel: string;
    href?: string;
    type?: string;
    [key: string]: unknown;
  }

  export interface ResolveGaidResult {
    gaid: string;
    did?: string;
    name?: string;
    kind?: string;
    client?: DuadpClient;
    organization?: string;
    trustTier?: string;
    trustLevel?: number;
    verified?: boolean;
    capabilities?: string[];
    endpoints?: Record<string, string>;
    publicKey?: string;
    signature?: string;
    metadata?: Record<string, unknown>;
    links?: WebFingerLink[];
  }

  export class DuadpClient {
    baseUrl: string;
    [key: string]: unknown;
    constructor(baseUrl: string, options?: DuadpClientOptions);
    listAgents(options?: ListAgentsOptions): Promise<ListAgentsResponse>;
    searchAgents(query: string, options?: ListAgentsOptions): Promise<unknown[]>;
    search(options?: SearchOptions): Promise<unknown>;
    resolveGaid(gaid: string): Promise<ResolveGaidResult>;
    getAgent(name: string): Promise<unknown>;
    publishAgent(manifest: unknown): Promise<unknown>;
    publish(manifest: unknown, options?: { dryRun?: boolean }): Promise<PublishResult>;
  }

  export function resolveGaid(
    gaid: string,
    options?: { token?: string },
  ): Promise<ResolveGaidResult>;
}
