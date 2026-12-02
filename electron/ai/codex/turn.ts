import type { CodexModelSelection } from "../../../src/shared/lib/ai/types";
import { readReviewCommentCall, type ReviewCommentPublisher } from "./review-comment";
import { type CodexRpc, toolResult } from "./rpc";

interface AssistantItem {
  id: string;
  type: string;
  text?: string;
}

interface Turn {
  id: string;
  status: "completed" | "interrupted" | "failed" | "inProgress";
  error?: { message?: string };
  items?: AssistantItem[];
}

interface TurnEvent {
  threadId?: string;
  turnId?: string;
  turn?: Turn;
  item?: AssistantItem;
  itemId?: string;
  delta?: string;
}

interface TurnOptions extends CodexModelSelection {
  threadId: string;
  cwd: string;
  prompt: string;
  signal?: AbortSignal;
  publishReviewComment?: ReviewCommentPublisher;
  onStarted: () => void;
  onDelta: (text: string) => void;
}

const TURN_TIMEOUT_MS = 10 * 60_000;

export const codexAbortError = () =>
  new DOMException("Codex turn cancelled.", "AbortError");

export function runCodexTurn(rpc: CodexRpc, options: TurnOptions): Promise<string> {
  const { threadId, cwd, prompt, model, effort, signal, onStarted, onDelta, publishReviewComment } = options;
  if (signal?.aborted) return Promise.reject(codexAbortError());

  return new Promise((resolve, reject) => {
    const byItem = new Map<string, string>();
    const earlyEvents: [string, TurnEvent][] = [];
    let turnId: string | undefined;
    let settled = false;
    let unsubscribe: () => void;
    let timer: NodeJS.Timeout;
    let interrupting = false;
    const toolAbort = new AbortController();
    let notifyTurnReady: () => void = () => {};
    const turnReady = new Promise<void>((resolve) => { notifyTurnReady = resolve; });
    let submission: { callId: string; result: Promise<ReturnType<typeof toolResult>> } | undefined;
    const unsubscribeToolCalls = publishReviewComment && rpc.subscribeToolCalls((params) => {
      const call = readReviewCommentCall(params, threadId);
      if (!call) return;

      return turnReady.then(() => {
        if (settled || toolAbort.signal.aborted || signal?.aborted || call.turnId !== turnId)
          return toolResult(false, "Publication is unavailable for this turn.");
        if (!call.body)
          return toolResult(false, "Provide a valid Markdown comment body without GitLab quick actions.");
        if (submission) {
          return call.callId === submission.callId
            ? submission.result
            : toolResult(false, "This turn has already attempted to publish a comment. Do not retry.");
        }

        const body = call.body;
        const result = Promise.resolve().then(async () => {
          if (toolAbort.signal.aborted)
            return toolResult(false, "The publishing turn was cancelled.");
          const response = await publishReviewComment(body, toolAbort.signal);
          return toolResult(response.success, response.message);
        }).catch(() => toolResult(false, "GitHome could not publish the comment."));
        submission = { callId: call.callId, result };
        return result;
      });
    });

    const finish = (result: string | Error) => {
      if (settled) return;
      settled = true;
      unsubscribe?.();
      unsubscribeToolCalls?.();
      toolAbort.abort();
      notifyTurnReady();
      clearTimeout(timer);
      signal?.removeEventListener("abort", interrupt);
      if (result instanceof Error) reject(result);
      else resolve(result);
    };
    const interrupt = () => {
      toolAbort.abort();
      if (!turnId || settled || interrupting) return;
      interrupting = true;
      // Don't release this thread for another turn until we receive its terminal event.
      void rpc.request("turn/interrupt", { threadId, turnId }).catch((error: Error) => {
        if (!settled) rpc.close(error);
      });
    };
    const addDelta = (itemId: string, delta: string) => {
      const existing = byItem.get(itemId);
      const separator = existing == null && byItem.size ? "\n\n" : "";
      byItem.set(itemId, (existing ?? "") + delta);
      if (!signal?.aborted) onDelta(separator + delta);
    };
    const completeItem = (item?: AssistantItem) => {
      if (item?.type !== "agentMessage" || typeof item.text !== "string" || !item.text)
        return;
      const existing = byItem.get(item.id) ?? "";
      if (item.text.startsWith(existing)) {
        const suffix = item.text.slice(existing.length);
        if (suffix) addDelta(item.id, suffix);
      } else {
        byItem.set(item.id, item.text);
      }
    };
    const applyEvent = (method: string, event: TurnEvent) => {
      if (settled || (event.turnId ?? event.turn?.id) !== turnId) return;
      if (method === "item/agentMessage/delta" && event.itemId && event.delta) {
        addDelta(event.itemId, event.delta);
      } else if (method === "item/completed") {
        completeItem(event.item);
      } else if (method === "turn/completed" && event.turn) {
        if (signal?.aborted || event.turn.status === "interrupted")
          finish(codexAbortError());
        else if (event.turn.status !== "completed") {
          finish(
            new Error(event.turn.error?.message ?? "Codex could not complete the reply."),
          );
        } else {
          for (const item of event.turn.items ?? []) completeItem(item);
          const text = [...byItem.values()].join("\n\n");
          finish(
            text.trim() ? text : new Error("Codex completed the turn without a reply."),
          );
        }
      }
    };

    unsubscribe = rpc.subscribe(
      (method, params) => {
        if (
          method !== "item/agentMessage/delta" &&
          method !== "item/completed" &&
          method !== "turn/completed"
        )
          return;
        const event = params as TurnEvent | undefined;
        if (event?.threadId !== threadId) return;
        if (!turnId) earlyEvents.push([method, event]);
        else applyEvent(method, event);
      },
      (error) => finish(signal?.aborted ? codexAbortError() : error),
    );
    if (settled) return;

    timer = setTimeout(() => {
      const error = new Error("Codex took too long to finish this reply.");
      finish(signal?.aborted ? codexAbortError() : error);
      rpc.close(error);
    }, TURN_TIMEOUT_MS);
    timer.unref();
    signal?.addEventListener("abort", interrupt, { once: true });

    void rpc
      .request<{ turn?: Turn }>("turn/start", {
        threadId,
        cwd,
        input: [{ type: "text", text: prompt, text_elements: [] }],
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
        approvalPolicy: "never",
        sandboxPolicy: { type: "readOnly", networkAccess: false },
      })
      .then((response) => {
        if (settled) return;
        turnId = response?.turn?.id;
        if (!turnId) {
          const error = new Error("Codex App Server returned no turn ID.");
          rpc.close(error);
          return;
        }
        onStarted();
        if (signal?.aborted) interrupt();
        notifyTurnReady();
        for (const [method, event] of earlyEvents) applyEvent(method, event);
        earlyEvents.length = 0;
      })
      .catch((error: Error) => finish(signal?.aborted ? codexAbortError() : error));
  });
}
