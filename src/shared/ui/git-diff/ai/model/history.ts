export interface AiMessage {
  id: string;
  question: string;
  answer: string;
}

export interface AiHistory {
  threadId?: string;
  messages: AiMessage[];
}

const historyKey = (key: string) => `githome.ai.discussion.v1:${key}`;

export function readAiHistory(
  key: string,
  storage?: Pick<Storage, 'getItem'>,
): AiHistory {
  try {
    const history = JSON.parse(
      (storage ?? globalThis.localStorage)?.getItem(historyKey(key)) ?? 'null',
    ) as Partial<AiHistory> | null;
    if (history && Array.isArray(history.messages)) {
      return {
        threadId:
          typeof history.threadId === 'string' ? history.threadId : undefined,
        messages: history.messages.filter(
          (message) =>
            typeof message?.id === 'string' &&
            typeof message.question === 'string' &&
            typeof message.answer === 'string',
        ),
      };
    }
  } catch {
    // An unavailable or invalid store should not prevent discussing a diff.
  }
  return { messages: [] };
}

export function writeAiHistory(
  key: string,
  history: AiHistory,
  storage?: Pick<Storage, 'setItem'>,
) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(
      historyKey(key),
      JSON.stringify(history),
    );
  } catch {
    // History remains available in memory when storage is unavailable.
  }
}
