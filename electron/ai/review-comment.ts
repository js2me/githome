import { randomUUID } from "node:crypto";
import {
  type AiReviewCommentResult,
  isAiReviewCommentBody,
} from "../../src/shared/lib/ai/types";
import { normalizeReviewCommentBody } from "../agent-proxy/embedded";

const outcomes = {
  published: { success: true, message: "GitHome published the comment on the selected diff." },
  unavailable: { success: false, message: "GitHome could not use the selected review target. Do not retry automatically." },
  failed: { success: false, message: "GitHome could not confirm publication in GitLab. Do not retry automatically." },
} satisfies Record<AiReviewCommentResult, { success: boolean; message: string }>;

export function createReviewCommentReservation() {
  const attempted = new Set<string>();
  return (body: string) => {
    const key = normalizeReviewCommentBody(body);
    if (attempted.has(key)) return false;
    attempted.add(key);
    return true;
  };
}

export class ReviewCommentPublication {
  private started = false;
  private pending?: { id: string; finish: (result: AiReviewCommentResult) => void };

  constructor(
    private readonly send: (callId: string, body: string) => boolean,
    private readonly reserve?: (body: string) => boolean,
  ) {}

  readonly publish = (body: string, signal: AbortSignal) => {
    if (!isAiReviewCommentBody(body)) {
      return Promise.resolve({ success: false, message: "Provide a plain review comment without GitLab quick actions." });
    }
    if (signal.aborted || this.started) return Promise.resolve(outcomes.unavailable);
    if (this.reserve && !this.reserve(body)) {
      return Promise.resolve({ success: false, message: "This comment has already been attempted in this turn. Do not retry it." });
    }
    this.started = true;

    return new Promise<{ success: boolean; message: string }>((resolve) => {
      const id = randomUUID();
      const finish = (result: AiReviewCommentResult) => {
        if (this.pending?.id !== id) return;
        this.pending = undefined;
        signal.removeEventListener("abort", abort);
        resolve(outcomes[result]);
      };
      const abort = () => finish("unavailable");
      this.pending = { id, finish };
      signal.addEventListener("abort", abort, { once: true });
      try {
        if (!this.send(id, body.trim())) finish("unavailable");
      } catch {
        finish("unavailable");
      }
    });
  };

  finish(id: string, result: AiReviewCommentResult) {
    if (this.pending?.id === id) this.pending.finish(result);
  }

  close() {
    this.pending?.finish("unavailable");
  }
}
