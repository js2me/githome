import type { ForgeConnection } from "../../src/shared/api/forge/connection";

export const isAgentProxyId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w.-]{1,128}$/.test(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max && !!value.trim() && !/[\x00-\x1f\x7f]/.test(value);

export function readAgentProxyConnection(value: unknown): ForgeConnection {
  const connection = value as Partial<ForgeConnection> | null | undefined;
  if (!connection || !isAgentProxyId(connection.id) ||
    (connection.credentialsRevision !== undefined && !isAgentProxyId(connection.credentialsRevision)) ||
    !isText(connection.gitToken, 8192)) throw new Error("Invalid GitHome connection");

  const common = {
    id: connection.id,
    credentialsRevision: connection.credentialsRevision,
    gitToken: connection.gitToken.trim(),
  };
  switch (connection.provider) {
    case undefined:
    case "gitlab":
      if (isText(connection.gitlabUrl, 4096))
        return { ...common, provider: "gitlab", gitlabUrl: connection.gitlabUrl };
      break;
    case "github":
      return { ...common, provider: "github" };
    case "bitbucket":
      if (isText(connection.email, 1024) && isText(connection.workspace, 256))
        return { ...common, provider: "bitbucket", email: connection.email, workspace: connection.workspace };
      break;
  }
  throw new Error("Invalid GitHome connection");
}
