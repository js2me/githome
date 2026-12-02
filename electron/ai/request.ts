import {
  type AiForgeAccess,
  type AiReviewWorkspace,
  type AiTurnRequest,
  isCodexOption,
  isCodexSystemPrompt,
} from "../../src/shared/lib/ai/types";
import { isLanguage } from "../../src/shared/lib/i18n/language";
import { readAgentProxyConnection } from "../agent-proxy/connection";

export const isAiId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,128}$/.test(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max && !value.includes("\0");

const isPositiveNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function readForgeAccess(value: unknown, workspace: AiReviewWorkspace): AiForgeAccess {
  const access = value as Partial<AiForgeAccess> | null;
  if (!access || (access.mode !== "read" && access.mode !== "write") ||
    !isText(access.repository, 1024) ||
    (access.projectId !== undefined && !isPositiveNumber(access.projectId)) ||
    (access.reviewNumber !== undefined && !isPositiveNumber(access.reviewNumber)))
    throw new Error("Invalid Codex provider access");

  const connection = readAgentProxyConnection(access.connection);
  const expectedScope = JSON.stringify([connection.id, connection.credentialsRevision ?? null]);
  if (workspace.cacheScope !== expectedScope || workspace.credentials?.token.trim() !== connection.gitToken)
    throw new Error("The Codex provider connection does not match the review workspace");
  return {
    connection, mode: access.mode, repository: access.repository,
    projectId: access.projectId, reviewNumber: access.reviewNumber,
  };
}

export function readAiTurnRequest(value: unknown): AiTurnRequest {
  const request = value as Partial<AiTurnRequest> | null | undefined;
  const workspace = request?.workspace;
  if (!request ||
    !isAiId(request.requestId) ||
    (request.task !== "discuss" && request.task !== "search") ||
    (request.model !== undefined && !isCodexOption(request.model)) ||
    (request.effort !== undefined && !isCodexOption(request.effort)) ||
    (request.threadId !== undefined && !isAiId(request.threadId)) ||
    (request.canPublishComment !== undefined && typeof request.canPublishComment !== "boolean") ||
    ((request.canPublishComment || request.forge !== undefined) && request.threadId !== undefined) ||
    !isCodexSystemPrompt(request.systemPrompt) ||
    !isLanguage(request.language) ||
    !isText(request.question, 8000) ||
    !isText(request.context, 96_000) ||
    !workspace ||
    !isText(workspace.repositoryUrl, 4096) ||
    !isText(workspace.revision, 64) ||
    !isText(workspace.cacheScope, 1000) ||
    (workspace.fetchRef !== undefined && !isText(workspace.fetchRef, 4096)) ||
    (workspace.credentials !== undefined &&
      (!isText(workspace.credentials?.username, 1024) ||
       !isText(workspace.credentials?.token, 8192)))
  ) {
    throw new Error("Invalid Codex turn request");
  }
  const forge = request.forge === undefined ? undefined : readForgeAccess(request.forge, workspace);
  if (request.canPublishComment && forge?.mode === "read")
    throw new Error("A read-only Codex turn cannot publish comments");
  return { ...request as AiTurnRequest, forge };
}
