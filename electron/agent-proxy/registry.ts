import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ForgeConnection } from "../../src/shared/api/forge/connection";
import type {
  AgentProxyConnectionRevision,
  AgentProxyCredential,
  AgentProxyGrant,
  AgentProxyMode,
} from "../../src/shared/lib/agent-proxy/types";
import { createAgentProxyUpstream, type AgentProxyUpstream } from "./upstream";

const maxGrants = 32;
const authorizationPattern = /^Bearer (gh_agent_[\w-]{43})$/i;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

interface LiveGrant {
  grant: AgentProxyGrant;
  revision?: string;
  upstream: AgentProxyUpstream;
  tokenHash: string;
  controller: AbortController;
  activeRequests: number;
}

export class AgentProxyRegistry {
  private readonly grants = new Map<string, LiveGrant>();
  private readonly byToken = new Map<string, LiveGrant>();
  private revisions?: Map<string, string | undefined>;

  constructor(private readonly makeUpstream = createAgentProxyUpstream) {}

  list(): AgentProxyGrant[] {
    return [...this.grants.values()].map(({ grant }) => ({ ...grant }));
  }

  create(connection: ForgeConnection, mode: AgentProxyMode, baseUrl: string): AgentProxyCredential {
    if (this.grants.size >= maxGrants) throw new Error("Too many GitHome Agent API keys");
    if (this.revisions && (
      !this.revisions.has(connection.id) ||
      this.revisions.get(connection.id) !== connection.credentialsRevision
    )) throw new Error("The GitHome connection has changed");

    const upstream = this.makeUpstream(connection);
    if (!upstream) throw new Error("Invalid GitHome provider connection");
    const label = upstream.provider === "gitlab"
      ? new URL(upstream.origin).host + upstream.basePath
      : upstream.provider === "github" ? "GitHub" : `Bitbucket · ${connection.workspace}`;
    const grant = {
      id: randomUUID(), connectionId: connection.id, provider: upstream.provider,
      label, mode, baseUrl,
    };
    const token = `gh_agent_${randomBytes(32).toString("base64url")}`;
    const record = {
      grant, revision: connection.credentialsRevision, upstream, tokenHash: digest(token),
      controller: new AbortController(), activeRequests: 0,
    };
    this.grants.set(grant.id, record);
    this.byToken.set(record.tokenHash, record);
    return { grant: { ...grant }, token };
  }

  authenticate(authorization: string | undefined) {
    const token = authorization?.match(authorizationPattern)?.[1];
    return token ? this.byToken.get(digest(token)) : undefined;
  }

  revoke(id: string) {
    const record = this.grants.get(id);
    if (!record) return;
    this.grants.delete(id);
    this.byToken.delete(record.tokenHash);
    record.controller.abort();
  }

  syncConnections(connections: AgentProxyConnectionRevision[]) {
    const revisions = new Map(connections.map(({ id, credentialsRevision }) => [id, credentialsRevision]));
    this.revisions = revisions;
    for (const [id, { grant, revision }] of this.grants) {
      if (!revisions.has(grant.connectionId) || revisions.get(grant.connectionId) !== revision)
        this.revoke(id);
    }
  }

  close() {
    for (const id of this.grants.keys()) this.revoke(id);
  }
}
