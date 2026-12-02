import type { ForgeConnection } from '../../api/forge/connection';
import type { ForgeProvider } from '../../api/forge/contracts';

export type AgentProxyMode = 'read' | 'write';

export interface AgentProxyConnectionRevision {
  id: string;
  credentialsRevision?: string;
}

export interface AgentProxyGrant {
  id: string;
  connectionId: string;
  provider: ForgeProvider;
  label: string;
  mode: AgentProxyMode;
  baseUrl: string;
}

export interface AgentProxyCredential {
  grant: AgentProxyGrant;
  token: string;
}

export interface GitHomeAgentProxyApi {
  list(): Promise<AgentProxyGrant[]>;
  create(
    connection: ForgeConnection,
    mode: AgentProxyMode,
  ): Promise<AgentProxyCredential>;
  revoke(id: string): Promise<void>;
  syncConnections(connections: AgentProxyConnectionRevision[]): Promise<void>;
}

declare global {
  interface Window {
    githomeAgentProxy?: GitHomeAgentProxyApi;
  }
}
