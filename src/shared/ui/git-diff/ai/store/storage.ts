import type {
  AiAnchor,
  AiThreadSnapshot,
  AiThreadStatus,
} from '../model/context';
import {
  type AiThreadRecord,
  legacyAiHistoryPrefix,
  parseAiHistory,
} from '../model/history';

const reviewKey = (scope: string) =>
  `githome.ai.review-discussions.v2:${scope}`;
const chatKey = (scope: string) => `githome.ai.merge-request-chat.v1:${scope}`;

const revisionId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
const isText = (value: unknown): value is string => typeof value === 'string';
const isStatus = (value: unknown): value is AiThreadStatus =>
  value === 'same' ||
  value === 'moved' ||
  value === 'changed' ||
  value === 'missing' ||
  value === 'outsideDiff' ||
  value === 'inFile' ||
  value === 'removed' ||
  value === 'unknown';

const parseAnchor = (input: unknown): AiAnchor | undefined => {
  const value = input as Partial<AiAnchor> | null | undefined;
  if (
    !value ||
    !isText(value.startKey) ||
    !isText(value.endKey) ||
    !isText(value.start) ||
    !isText(value.end) ||
    !isText(value.snippet)
  )
    return undefined;
  return {
    startKey: value.startKey,
    endKey: value.endKey,
    start: value.start,
    end: value.end,
    snippet: value.snippet,
  };
};

const parseSnapshot = (input: unknown): AiThreadSnapshot | undefined => {
  const value = input as Partial<AiThreadSnapshot> | null | undefined;
  if (
    !value ||
    !isText(value.revision) ||
    !revisionId.test(value.revision) ||
    !isText(value.oldPath) ||
    !isText(value.newPath) ||
    !isText(value.diff)
  )
    return undefined;
  const anchor = parseAnchor(value.anchor);
  if (value.anchor !== undefined && !anchor) return undefined;
  return {
    revision: value.revision,
    baseRevision: isText(value.baseRevision) ? value.baseRevision : undefined,
    repositoryUrl:
      isText(value.repositoryUrl) &&
      /^https:\/\/[^@]+$/i.test(value.repositoryUrl)
        ? value.repositoryUrl
        : undefined,
    oldPath: value.oldPath,
    newPath: value.newPath,
    anchor,
    diff: value.diff,
    diffTruncated: value.diffTruncated === true,
    legacy: value.legacy === true,
  };
};

const parseRecord = (input: unknown): AiThreadRecord | undefined => {
  const value = input as Partial<AiThreadRecord> | null | undefined;
  if (!value || !isText(value.id) || !value.id) return;
  const original = parseSnapshot(value.original);
  const latest = parseSnapshot(value.latest);
  const history = parseAiHistory(value.history);
  if (!original || !latest || !history.messages.length) return;
  return {
    id: value.id,
    original,
    latest,
    lastAttached: parseSnapshot(value.lastAttached),
    lastStatus: isStatus(value.lastStatus) ? value.lastStatus : undefined,
    history,
    updatedAt:
      typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt)
        ? value.updatedAt
        : 0,
  };
};

export function loadAiMergeRequestChat(scope: string, storage?: Storage) {
  try {
    const store = storage ?? globalThis.localStorage;
    return parseRecord(JSON.parse(store?.getItem(chatKey(scope)) ?? 'null'));
  } catch {
    return undefined;
  }
}

export function saveAiMergeRequestChat(
  scope: string,
  record: AiThreadRecord,
  storage?: Storage,
) {
  try {
    const store = storage ?? globalThis.localStorage;
    const parsed = parseRecord(record);
    if (parsed) store?.setItem(chatKey(scope), JSON.stringify(parsed));
  } catch {
    // Keep the current conversation usable when storage is unavailable.
  }
}

function legacyLineLabel(key: string) {
  const side = /:(old|new):(\d+)$/.exec(key);
  return side ? `${side[1] === 'old' ? '−' : '+'}${side[2]}` : '';
}

function legacyThread(scope: string, key: string, storage: Storage) {
  try {
    const payload = key.slice(legacyAiHistoryPrefix.length);
    const outer = JSON.parse(payload) as unknown[];
    if (!Array.isArray(outer) || !isText(outer[0])) return;
    const review = JSON.parse(outer[0]) as unknown[];
    if (
      !Array.isArray(review) ||
      JSON.stringify([review[0], review[4]]) !== scope
    )
      return;
    const [, oldPath, newPath, startKey, endKey] = outer;
    const [, repositoryUrl, revision, baseRevision] = review;
    const anchor =
      isText(startKey) && isText(endKey)
        ? {
            startKey,
            endKey,
            start: legacyLineLabel(startKey),
            end: legacyLineLabel(endKey),
            snippet: '',
          }
        : undefined;
    const snapshot = parseSnapshot({
      revision,
      baseRevision,
      repositoryUrl,
      oldPath,
      newPath,
      anchor,
      diff: '',
      legacy: true,
    });
    const history = parseAiHistory(JSON.parse(storage.getItem(key) ?? 'null'));
    if (!snapshot || !history.messages.length) return;
    return {
      id: payload,
      original: snapshot,
      latest: snapshot,
      lastAttached: snapshot,
      history,
      updatedAt: 0,
    } satisfies AiThreadRecord;
  } catch {
    return undefined;
  }
}

export function loadAiReviewThreads(scope: string, storage?: Storage) {
  const records = new Map<string, AiThreadRecord>();
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(store.getItem(reviewKey(scope)) ?? 'null');
    } catch {
      // An invalid new store should not prevent recovering legacy history.
    }
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const record = parseRecord(item);
        if (record) records.set(record.id, record);
      }
    }
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key?.startsWith(legacyAiHistoryPrefix)) continue;
      const legacy = legacyThread(scope, key, store);
      if (legacy && !records.has(legacy.id)) records.set(legacy.id, legacy);
    }
  } catch {
    // The thread stays usable even when the renderer cannot access storage.
  }
  return [...records.values()];
}

export function saveAiReviewThreads(
  scope: string,
  records: AiThreadRecord[],
  storage?: Storage,
) {
  try {
    const store = storage ?? globalThis.localStorage;
    store?.setItem(
      reviewKey(scope),
      JSON.stringify(
        records.flatMap((input) => {
          const record = parseRecord(input);
          return record ? [record] : [];
        }),
      ),
    );
  } catch {
    // Keep storage failures local to persistence so answers still arrive.
  }
}
