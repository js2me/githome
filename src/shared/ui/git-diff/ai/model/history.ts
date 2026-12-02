import { AI_MEDIA_COUNT, AI_MEDIA_NAME_LIMIT } from '@/shared/lib/ai/media';
import type { AiThreadSnapshot, AiThreadStatus } from './context';

export interface AiMessage {
  id: string;
  question: string;
  answer: string;
  attachments?: string[];
}

export interface AiHistory {
  threadId?: string;
  instructionsKey?: string;
  messages: AiMessage[];
}

export interface AiThreadRecord {
  id: string;
  original: AiThreadSnapshot;
  latest: AiThreadSnapshot;
  lastAttached?: AiThreadSnapshot;
  lastStatus?: AiThreadStatus;
  history: AiHistory;
  updatedAt: number;
}

const historyPrefix = 'githome.ai.discussion.v1:';
export const legacyAiHistoryPrefix = historyPrefix;
const historyKey = (key: string) => `${historyPrefix}${key}`;

export function parseAiHistory(value: unknown): AiHistory {
  const history = value as Partial<AiHistory> | null;
  if (history && Array.isArray(history.messages)) {
    return {
      threadId:
        typeof history.threadId === 'string' ? history.threadId : undefined,
      ...(typeof history.instructionsKey === 'string' &&
        /^[a-f0-9]{64}$/.test(history.instructionsKey) && {
          instructionsKey: history.instructionsKey,
        }),
      messages: history.messages.flatMap((message) =>
        typeof message?.id === 'string' &&
        typeof message.question === 'string' &&
        typeof message.answer === 'string'
          ? [
              {
                id: message.id,
                question: message.question,
                answer: message.answer,
                ...(Array.isArray(message.attachments) && {
                  attachments: message.attachments
                    .filter((name) => typeof name === 'string')
                    .slice(0, AI_MEDIA_COUNT)
                    .map((name) => name.slice(0, AI_MEDIA_NAME_LIMIT)),
                }),
              },
            ]
          : [],
      ),
    };
  }
  return { messages: [] };
}

export function readAiHistory(
  key: string,
  storage?: Pick<Storage, 'getItem'>,
): AiHistory {
  try {
    return parseAiHistory(
      JSON.parse(
        (storage ?? globalThis.localStorage)?.getItem(historyKey(key)) ??
          'null',
      ),
    );
  } catch {
    return { messages: [] };
  }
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
