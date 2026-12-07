import { type CodexRpc, toolResult } from "../rpc";
import { commitReviewChangesTool, type ReviewCommitter } from "./commit-review-changes";
import { type ReviewDataRead, readDiscussionsTool, readPipelineTool } from "./read-review-data";
import {
  publishReviewCommentTool,
  readReviewCommentBody,
  type ReviewCommentPublisher,
} from "./review-comment";

export interface CodexHostTools {
  publishReviewComment?: ReviewCommentPublisher;
  commitReviewChanges?: ReviewCommitter;
  readPipeline?: ReviewDataRead["read"];
  readDiscussions?: ReviewDataRead["read"];
}

export function listHostTools({ publishReviewComment, commitReviewChanges, readPipeline, readDiscussions }: CodexHostTools) {
  return [
    ...(publishReviewComment ? [publishReviewCommentTool] : []),
    ...(commitReviewChanges ? [commitReviewChangesTool] : []),
    ...(readPipeline ? [readPipelineTool] : []),
    ...(readDiscussions ? [readDiscussionsTool] : []),
  ];
}

type ToolResult = ReturnType<typeof toolResult>;
type ExecuteTool = (signal: AbortSignal) => ReturnType<ReviewCommitter>;

function readToolCall(params: unknown, threadId: string) {
  if (!params || typeof params !== "object") return;
  const call = params as Record<string, unknown>;
  if (
    call.threadId !== threadId ||
    call.namespace != null ||
    typeof call.turnId !== "string" ||
    typeof call.callId !== "string" ||
    !call.callId
  ) return;
  return { turnId: call.turnId, callId: call.callId, tool: call.tool, args: call.arguments };
}

export function bindTurnTools(rpc: CodexRpc, threadId: string, tools: CodexHostTools) {
  const { publishReviewComment, commitReviewChanges, readPipeline, readDiscussions } = tools;
  if (!publishReviewComment && !commitReviewChanges && !readPipeline && !readDiscussions) return;

  const abort = new AbortController();
  let turnId: string | undefined;
  let notifyTurnReady: () => void = () => {};
  const turnReady = new Promise<void>((resolve) => { notifyTurnReady = resolve; });
  let submission: { callId: string; result: Promise<ToolResult> } | undefined;
  const commitCalls = new Map<string, Promise<ToolResult>>();
  let pipelineResult: Promise<ToolResult> | undefined;
  let discussionsResult: Promise<ToolResult> | undefined;

  const execute = (call: ExecuteTool, failure: string) =>
    Promise.resolve().then(async () => {
      if (abort.signal.aborted) return toolResult(false, "The turn was cancelled.");
      const response = await call(abort.signal);
      return toolResult(response.success, response.message);
    }).catch(() => toolResult(false, failure));

  const unsubscribe = rpc.subscribeToolCalls((params) => {
    const call = readToolCall(params, threadId);
    if (!call) return;

    if (call.tool === readDiscussionsTool.name && readDiscussions) {
      return turnReady.then(() => {
        if (abort.signal.aborted || call.turnId !== turnId)
          return toolResult(false, "Discussion data is unavailable for this turn.");
        return discussionsResult ??= execute(readDiscussions, "GitHome could not read the discussions.");
      });
    }

    if (call.tool === readPipelineTool.name && readPipeline) {
      return turnReady.then(() => {
        if (abort.signal.aborted || call.turnId !== turnId)
          return toolResult(false, "Pipeline data is unavailable for this turn.");
        return pipelineResult ??= execute(readPipeline, "GitHome could not read the pipeline.");
      });
    }

    if (call.tool === publishReviewCommentTool.name && publishReviewComment) {
      return turnReady.then(() => {
        if (abort.signal.aborted || call.turnId !== turnId)
          return toolResult(false, "Publication is unavailable for this turn.");
        const body = readReviewCommentBody(call.args);
        if (!body)
          return toolResult(false, "Provide a valid Markdown comment body without GitLab quick actions.");
        if (submission) {
          return call.callId === submission.callId
            ? submission.result
            : toolResult(false, "This turn has already attempted to publish a comment. Do not retry.");
        }

        const result = execute(
          (signal) => publishReviewComment(body, signal),
          "GitHome could not publish the comment.",
        );
        submission = { callId: call.callId, result };
        return result;
      });
    }

    if (call.tool === commitReviewChangesTool.name && commitReviewChanges) {
      return turnReady.then(() => {
        if (abort.signal.aborted || call.turnId !== turnId)
          return toolResult(false, "Git writes are unavailable for this turn.");
        const existing = commitCalls.get(call.callId);
        if (existing) return existing;
        if (commitCalls.size)
          return toolResult(false, "This turn has already attempted a Git write. Verify the outcome before retrying.");
        const result = execute(
          (signal) => commitReviewChanges(call.args, signal),
          "GitHome could not complete the Git operation.",
        );
        commitCalls.set(call.callId, result);
        return result;
      });
    }
  });

  return {
    start(id: string) {
      turnId = id;
      notifyTurnReady();
    },
    abort() {
      abort.abort();
      notifyTurnReady();
    },
    async dispose() {
      unsubscribe();
      abort.abort();
      notifyTurnReady();
      await Promise.allSettled(commitCalls.values());
    },
  };
}
