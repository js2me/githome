import {
  AI_REVIEW_COMMENT_LIMIT,
  isAiReviewCommentBody,
} from "../../../../src/shared/lib/ai/types";

export type ReviewCommentPublisher = (
  body: string,
  signal: AbortSignal,
) => Promise<{ success: boolean; message: string }>;

const TOOL_NAME = "publish_review_comment";

export const publishReviewCommentTool = {
  type: "function",
  name: TOOL_NAME,
  description:
    "Publish one Markdown comment to the current merge request at the location selected by the reviewer. Provide only the final comment, without an intro or code fence around the whole comment.",
  inputSchema: {
    type: "object",
    properties: {
      body: { type: "string", minLength: 1, maxLength: AI_REVIEW_COMMENT_LIMIT },
    },
    required: ["body"],
    additionalProperties: false,
  },
} as const;

export function readReviewCommentBody(args: unknown) {
  const body = args && typeof args === "object" && !Array.isArray(args) &&
    Object.keys(args).length === 1 && "body" in args && typeof args.body === "string"
    ? args.body.trim()
    : "";
  return isAiReviewCommentBody(body) ? body : undefined;
}
