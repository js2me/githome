import type { AiForgeAccess } from "../../../src/shared/lib/ai/types";
import type { ForgeProvider } from "../../../src/shared/api/forge/contracts";
import type { AgentProxyUpstream } from "../upstream";

const conflictingParameters = new Set([
  "destination_project", "destination_project_id", "destination_repo", "destination_repository", "fork_project_id",
  "head_repo", "head_repository", "namespace", "namespace_id", "new_owner", "owner", "project",
  "project_id", "repo", "repository", "repository_id", "source_project", "source_project_id",
  "source_repo", "source_repository", "start_project", "target_project", "target_project_id", "target_repo", "target_repository",
  "to_project_id", "workspace",
]);
const sourceBranchDeletion = new Set([
  "close_source_branch", "delete_source_branch", "force_remove_source_branch",
  "remove_source_branch", "should_remove_source_branch",
]);
const writeManagementRoutes = new Set([
  "access_requests", "access-tokens", "access_tokens", "archive", "collaborators", "deploy-keys", "deploy_keys",
  "deploy_tokens", "fork", "forks", "groups", "hooks", "import", "imports", "integrations", "invitations",
  "members", "mirror", "mirrors", "move", "permissions-config", "project-access-tokens",
  "remote_mirrors", "share", "teams", "transfer", "transfer-requests", "transfer_requests", "unarchive",
]);
const namespaceChangingRoutes = new Set(["fork", "forks", "import", "imports", "move", "transfer"]);
const quickActionFields = new Set(["body", "content", "description", "note"]);
const quickAction = /(?:^|[\r\n])[^\S\r\n]*\/[a-z][\w-]*(?=\s|$)/i;

function unfold(value: string) {
  for (let i = 0; i < 8; i++) {
    const decoded = value.replace(/%([\da-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
    if (decoded === value) break;
    value = decoded;
  }
  return value;
}

const parameterName = (key: string) => unfold(key).trim().replace(/([a-z\d])([A-Z])/g, "$1_$2").toLowerCase().replaceAll("-", "_");
const isOwnedPair = (actual: string, expected: string) => unfold(actual).toLowerCase() === expected.toLowerCase();
const classifySections = (path: string) => unfold(path).split("/").map((part) =>
  part.trim().split(/[;?]/, 1)[0].toLowerCase().replace(/\.(?:json|xml)$/, ""),
).filter(Boolean);
const requestQuery = (target: URL) => new URLSearchParams(target.search.replaceAll(";", "&"));

export function normalizeReviewCommentBody(body: string) {
  return body.replace(/\r\n?/g, "\n").trim();
}

export function getCurrentGitlabReviewComment(target: URL, basePath: string, reviewNumber: number, body?: object) {
  const native = target.pathname.slice(basePath.length).split("/");
  const sections = classifySections(native.slice(5).join("/"));
  if (sections.length !== 3 || sections[0] !== "merge_requests" ||
    !/^\d+$/.test(sections[1]) || Number(sections[1]) !== reviewNumber ||
    !["discussions", "notes"].includes(sections[2])) return;

  let positioned = false;
  let invalidBody = false;
  const bodies = new Set<string>();
  for (const [rawKey, value] of [...requestQuery(target), ...Object.entries(body ?? {})]) {
    const key = parameterName(rawKey).split(/[.\[\]]/, 1)[0];
    if (key === "position") positioned = true;
    if (key !== "body") continue;
    if (typeof value !== "string") invalidBody = true;
    else bodies.add(normalizeReviewCommentBody(value));
  }

  return { positioned, body: !invalidBody && bodies.size === 1 ? [...bodies][0] : undefined };
}

function validRepo(repository: string, provider: ForgeProvider) {
  const parts = repository.split("/");
  if (parts.length < 2 || (provider !== "gitlab" && parts.length !== 2) ||
    parts.some((part) => !/^[\w.-]{1,255}$/.test(part) || part === "." || part === "..")) return;
  return parts;
}

function targetParametersAllowed(
  entries: Iterable<[string, unknown]>,
  provider: ForgeProvider,
  write: boolean,
  depth = 0,
): boolean {
  if (depth > 16) return false;
  for (const [rawKey, value] of entries) {
    const keys = parameterName(rawKey).split(/[.\[\]]/).filter(Boolean);
    const key = keys.at(-1);
    if (!key) continue;
    if (keys.some((name) => conflictingParameters.has(name))) return false;
    if (keys.some((name) => sourceBranchDeletion.has(name)) && value !== false && value !== "false" && value !== "0") return false;
    if (provider === "github" && (key === "head" || key === "base") && typeof value === "string" && value.includes(":")) return false;
    if (provider === "gitlab" && write && quickActionFields.has(key) && typeof value === "string" &&
      (value.includes("\0") || quickAction.test(value))) return false;
    if (value && typeof value === "object" && (key === "source" || key === "destination" || (depth === 0 && /^\d+$/.test(key)))) {
      if (!targetParametersAllowed(Object.entries(value), provider, write, depth + 1)) return false;
    }
  }
  return true;
}

function secretRoute(provider: ForgeProvider, sections: string[]) {
  const [first, second, third] = sections;
  if (!first) return false;
  if (provider === "gitlab") {
    return ["access_tokens", "deploy_tokens", "integrations", "hooks", "triggers", "variables"].includes(first) ||
      ((first === "pipelines" || first === "pipeline_schedules") && third === "variables");
  }
  if (provider === "github") {
    return (first === "actions" && ["secrets", "variables", "oidc"].includes(second)) ||
      (first === "actions" && second === "runners" && ["registration-token", "remove-token", "generate-jitconfig"].includes(third)) ||
      (first === "environments" && ["secrets", "variables"].includes(third)) ||
      (["codespaces", "dependabot"].includes(first) && second === "secrets") || first === "hooks";
  }
  return ["access-tokens", "project-access-tokens", "hooks"].includes(first) ||
    (["deployment-config", "deployments_config", "pipelines", "pipelines_config"].includes(first) && sections.includes("variables"));
}

export function createRepositoryScope(access: AiForgeAccess, upstream: AgentProxyUpstream) {
  const provider = upstream.provider;
  const repoParts = validRepo(access.repository, provider);
  const projectId = Number.isSafeInteger(access.projectId) && Number(access.projectId) > 0
    ? String(access.projectId)
    : undefined;
  if (!repoParts && !(provider === "gitlab" && projectId)) return;

  return (path: string, write: boolean, body?: object): string | undefined => {
    const target = upstream.resolve(path);
    if (!target) return;
    const parts = target.pathname.slice(upstream.basePath.length).split("/");
    let end: number;
    if (provider === "gitlab") {
      if (parts[1] !== "api" || parts[2] !== "v4" || parts[3] !== "projects" ||
        !parts[4] || (parts[4] !== projectId && (!repoParts || unfold(parts[4]) !== access.repository))) return;
      if (projectId) parts[4] = projectId;
      end = 5;
    } else {
      const [owner, repository] = repoParts!;
      const offset = provider === "github" ? 2 : 3;
      if ((provider === "github" && parts[1] !== "repos") ||
        (provider === "bitbucket" && (parts[1] !== "2.0" || parts[2] !== "repositories")) ||
        !parts[offset] || !parts[offset + 1] ||
        !isOwnedPair(parts[offset], owner) || !isOwnedPair(parts[offset + 1], repository)) return;
      parts[offset] = encodeURIComponent(owner);
      parts[offset + 1] = encodeURIComponent(repository);
      end = offset + 2;
    }

    const rest = unfold(parts.slice(end).join("/"));
    const sections = classifySections(parts.slice(end).join("/"));
    if (secretRoute(provider, sections)) return;
    if (provider === "github" && sections[0] === "compare" && rest.includes(":")) return;
    const changesIssueNamespace = ["issues", "merge_requests", "pulls", "pullrequests"].includes(sections[0]) &&
      /^\d+$/.test(sections[1]) && namespaceChangingRoutes.has(sections[2]);
    if (write && (!sections.length || writeManagementRoutes.has(sections[0]) || changesIssueNamespace)) return;

    // Match the same legacy query separators as the HTTP upstream guard.
    const query = requestQuery(target);
    if (!targetParametersAllowed(query, provider, write) ||
      (body && !targetParametersAllowed(Object.entries(body), provider, write))) return;
    return `${parts.join("/")}${target.search}`;
  };
}
