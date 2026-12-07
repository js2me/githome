import {
  type AiTurnRequest,
  isCodexOption,
  isCodexSystemPrompt,
} from "../../src/shared/lib/ai/types";
import { isLanguage } from "../../src/shared/lib/i18n/language";

import { isAiMediaBatch } from "./media/validate";

export const isAiId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,128}$/.test(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max && !value.includes("\0");

export function readAiTurnRequest(value: unknown): AiTurnRequest {
  const request = value as Partial<AiTurnRequest> | null | undefined;
  const workspace = request?.workspace;
  const push = workspace?.push;
  if (!request ||
    !isAiId(request.requestId) ||
    (request.task !== "discuss" && request.task !== "search") ||
    (request.model !== undefined && !isCodexOption(request.model)) ||
    (request.effort !== undefined && !isCodexOption(request.effort)) ||
    (request.threadId !== undefined && !isAiId(request.threadId)) ||
    (request.fullAccess !== undefined &&
      (request.fullAccess !== true || request.task !== "discuss" || request.canPublishComment)) ||
    (request.canPublishComment !== undefined && typeof request.canPublishComment !== "boolean") ||
    (request.canEdit !== undefined && typeof request.canEdit !== "boolean") ||
    (request.canReadPipeline !== undefined && typeof request.canReadPipeline !== "boolean") ||
    (request.canReadDiscussions !== undefined && typeof request.canReadDiscussions !== "boolean") ||
    (request.canEdit && (request.task !== "discuss" || !push)) ||
    ((request.canPublishComment || request.canEdit || request.canReadPipeline || request.canReadDiscussions) && request.threadId !== undefined) ||
    !isCodexSystemPrompt(request.systemPrompt) ||
    !isLanguage(request.language) ||
    !isText(request.question, 8000) ||
    !isText(request.context, 96_000) ||
    (request.attachments !== undefined && !isAiMediaBatch(request.attachments)) ||
    !workspace ||
    !isText(workspace.repositoryUrl, 4096) ||
    !isText(workspace.revision, 64) ||
    !isText(workspace.cacheScope, 1000) ||
    (push !== undefined &&
      (!isText(push?.repositoryUrl, 4096) || !isText(push?.branch, 1024))) ||
    (workspace.fetchRef !== undefined && !isText(workspace.fetchRef, 4096)) ||
    (workspace.credentials !== undefined &&
      (!isText(workspace.credentials?.username, 1024) ||
       !isText(workspace.credentials?.token, 8192)))
  ) {
    throw new Error("Invalid Codex turn request");
  }
  return request as AiTurnRequest;
}
