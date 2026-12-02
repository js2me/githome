import type { AiForgeAccess } from "../../../src/shared/lib/ai/types";
import { AgentProxyUpstreamInputError, createAgentProxyUpstream } from "../upstream";
import { createSecretRedactor, summarizeResponse } from "./result";
import { createRepositoryScope, getCurrentGitlabReviewComment } from "./scope";

export { normalizeReviewCommentBody } from "./scope";

const inputKeys = new Set(["method", "path", "body", "accept"]);
const readMethods = new Set(["GET", "HEAD"]);
const writeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const maxCalls = 16;
const maxConcurrent = 3;
const maxPathLength = 4096;
const maxBodyBytes = 64 * 1024;
const timeoutMs = 20_000;

type ToolResult = { success: boolean; message: string };
type ForgeCaller = (input: unknown, signal: AbortSignal) => Promise<ToolResult>;
interface EmbeddedForgeOptions {
  exactInlineReview?: number;
  reserveReviewComment?: (body: string) => boolean;
}

const fail = (message: string): ToolResult => ({ success: false, message });

function readInput(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !inputKeys.has(key))) return;
  const { method, path, body, accept } = input as Record<string, unknown>;
  if (typeof method !== "string" || !readMethods.has(method) && !writeMethods.has(method) ||
    typeof path !== "string" || !path.startsWith("/") || path.length > maxPathLength ||
    (accept !== undefined && (typeof accept !== "string" || !/^[\x20-\x7e]{1,256}$/.test(accept))) ||
    (body !== undefined && (!body || typeof body !== "object" || readMethods.has(method)))) return;
  return {
    method,
    path,
    body: body && typeof body === "object" ? body : undefined,
    accept: typeof accept === "string" ? accept : undefined,
    write: writeMethods.has(method),
  };
}

function encodeBody(body: object) {
  const json = JSON.stringify(body);
  if (!json || json.length > maxBodyBytes) return;
  const bytes = new TextEncoder().encode(json);
  if (bytes.length > maxBodyBytes) return;
  const canonicalBody: unknown = JSON.parse(json);
  if (!canonicalBody || typeof canonicalBody !== "object") return;
  return { body: canonicalBody, bytes: bytes.buffer, json };
}

export function createEmbeddedForgeCaller(
  access: AiForgeAccess,
  turnSignal?: AbortSignal,
  fetchUpstream: typeof fetch = fetch,
  options?: EmbeddedForgeOptions,
): ForgeCaller | undefined {
  if (access.mode !== "read" && access.mode !== "write") return;
  const upstream = createAgentProxyUpstream(access.connection, fetchUpstream);
  if (!upstream) return;
  const scope = createRepositoryScope(access, upstream);
  if (!scope) return;
  const redact = createSecretRedactor(access.connection);

  let calls = 0;
  let active = 0;
  const attemptedWrites = new Set<string>();
  return async (input, callSignal) => {
    if (callSignal.aborted || turnSignal?.aborted) return fail("This Forge API call was cancelled.");
    if (calls >= maxCalls) return fail("This review turn has reached its Forge API call limit.");
    calls++;
    if (active >= maxConcurrent) return fail("Wait for outstanding Forge API calls before making another request.");

    const request = readInput(input);
    if (!request) return fail("Provide a native REST method and path with at most one JSON body.");
    if (request.write && access.mode !== "write") return fail("This review turn allows read access only.");

    let encoded: ReturnType<typeof encodeBody>;
    if (request.body) {
      try {
        encoded = encodeBody(request.body);
      } catch {
        return fail("The Forge API request body must be valid JSON.");
      }
      if (!encoded) return fail("The Forge API request body is invalid or exceeds 64 KiB.");
    }

    const path = scope(request.path, request.write, encoded?.body);
    if (!path) return fail("This route or request is outside the review repository's Forge API scope.");
    const target = upstream.resolve(path);
    if (!target) return fail("This route is outside the review repository's Forge API scope.");
    if (request.write) {
      const fingerprint = JSON.stringify([request.method, path, encoded?.json]);
      if (attemptedWrites.has(fingerprint)) return fail("This write was already attempted in this review turn. Do not retry it automatically.");
      const reviewNumber = access.reviewNumber ?? options?.exactInlineReview;
      if (options && reviewNumber !== undefined && upstream.provider === "gitlab" && request.method === "POST") {
        const comment = getCurrentGitlabReviewComment(target, upstream.basePath, reviewNumber, encoded?.body);
        if (comment?.positioned && options.exactInlineReview === reviewNumber)
          return fail("Use publish_review_comment for a comment positioned on the selected diff lines.");
        if (comment && options.reserveReviewComment) {
          if (!comment.body) return fail("Provide one unambiguous Markdown body for the review comment.");
          if (!options.reserveReviewComment(comment.body))
            return fail("This review comment was already attempted in this turn. Do not post it again.");
        }
      }
      attemptedWrites.add(fingerprint);
    }

    active++;
    const signal = AbortSignal.any([callSignal, AbortSignal.timeout(timeoutMs), ...(turnSignal ? [turnSignal] : [])]);
    try {
      const response = await upstream.forward({
        method: request.method,
        path,
        headers: {
          ...(request.accept && { accept: request.accept }),
          ...(encoded && { "content-type": "application/json" }),
        },
        body: encoded?.bytes,
        signal,
      });
      const link = response.headers.get("link");
      const next = link && link.length <= 8192 && link.split(/,(?=\s*<)/).map((value) =>
        /^\s*<([^<>]+)>\s*;(?:.*;)?\s*rel="?next"?(?=\s*(?:;|$))/i.exec(value)?.[1],
      ).find(Boolean);
      let nextPath: string | undefined;
      if (next && URL.canParse(next, target)) {
        const url = new URL(next, target);
        if (url.origin === upstream.origin && !url.username && !url.password && !url.hash &&
          url.pathname.startsWith(`${upstream.basePath}/`)) {
          const candidate = url.pathname.slice(upstream.basePath.length) + url.search;
          if (candidate.length <= maxPathLength) nextPath = scope(candidate, false);
        }
      }
      return await summarizeResponse(response, redact, signal, nextPath);
    } catch (error) {
      if (error instanceof AgentProxyUpstreamInputError) return fail("The provider request was rejected before dispatch.");
      if (request.write) return fail("Could not confirm the Forge API write. Do not retry it automatically.");
      return fail(signal.aborted ? "The Forge API call was cancelled or timed out." : "Could not complete the Forge API call.");
    } finally {
      active--;
    }
  };
}
