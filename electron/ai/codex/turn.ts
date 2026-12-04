import type { CodexModelSelection } from "../../../src/shared/lib/ai/types";
import type { CodexRpc } from "./rpc";
import { type ApprovalPrompt, bindApproval } from "./tools/approve";
import { bindTurnTools, type CodexHostTools } from "./tools/turn-tools";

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

interface TurnOptions extends CodexModelSelection, CodexHostTools {
  threadId: string;
  fullAccess?: true;
  cwd: string;
  prompt: string;
  localImages?: string[];
  signal?: AbortSignal;
  approve?: ApprovalPrompt;
  onStarted: () => void;
  onDelta: (text: string) => void;
}

const TURN_TIMEOUT_MS = 10 * 60_000;

export const codexAbortError = () =>
  new DOMException("Codex turn cancelled.", "AbortError");

export function runCodexTurn(rpc: CodexRpc, options: TurnOptions): Promise<string> {
  const { threadId, cwd, prompt, model, effort, signal, onStarted, onDelta } = options;
  if (signal?.aborted) return Promise.reject(codexAbortError());

  return new Promise((resolve, reject) => {
    const byItem = new Map<string, string>();
    const earlyEvents: [string, TurnEvent][] = [];
    let turnId: string | undefined;
    let settled = false;
    let unsubscribe: () => void;
    let timer: NodeJS.Timeout | undefined;
    let interrupting = false;
    const turnTools = bindTurnTools(rpc, threadId, options);
    const approvalAbort = new AbortController();
    let resolveTurn: (id?: string) => void = () => {};
    const turnReady = new Promise<string | undefined>((resolve) => { resolveTurn = resolve; });
    const unsubscribeApprovals = options.approve && rpc.subscribeApprovals(
      bindApproval(threadId, cwd, turnReady, approvalAbort.signal, options.approve),
    );

    const finish = (result: string | Error) => {
      if (settled) return;
      settled = true;
      approvalAbort.abort();
      resolveTurn();
      unsubscribeApprovals?.();
      unsubscribe?.();
      clearTimeout(timer);
      signal?.removeEventListener("abort", interrupt);
      void Promise.resolve(turnTools?.dispose()).then(() => {
        if (result instanceof Error) reject(result);
        else resolve(result);
      });
    };
    const interrupt = () => {
      turnTools?.abort();
      approvalAbort.abort();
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

    if (!options.fullAccess) {
      timer = setTimeout(() => {
        const error = new Error("Codex took too long to finish this reply.");
        finish(signal?.aborted ? codexAbortError() : error);
        rpc.close(error);
      }, TURN_TIMEOUT_MS);
      timer.unref();
    }
    signal?.addEventListener("abort", interrupt, { once: true });

    void rpc
      .request<{ turn?: Turn }>("turn/start", {
        threadId,
        cwd,
        input: [
          { type: "text", text: prompt, text_elements: [] },
          ...(options.localImages ?? []).map((path) => ({ type: "localImage", path })),
        ],
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
      })
      .then((response) => {
        if (settled) return;
        turnId = response?.turn?.id;
        if (!turnId) {
          const error = new Error("Codex App Server returned no turn ID.");
          rpc.close(error);
          return;
        }
        resolveTurn(turnId);
        onStarted();
        if (signal?.aborted) interrupt();
        turnTools?.start(turnId);
        for (const [method, event] of earlyEvents) applyEvent(method, event);
        earlyEvents.length = 0;
      })
      .catch((error: Error) => finish(signal?.aborted ? codexAbortError() : error));
  });
}
