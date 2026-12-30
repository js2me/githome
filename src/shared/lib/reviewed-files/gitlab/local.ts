import { createStorageData } from 'mobx-web-api';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  mergeReviewActivity,
  parseReviewProgress,
  type ReviewActivity,
  type ReviewedFile,
} from '../note';

export interface ReviewProgress {
  files: ReviewedFile[];
  activity: ReviewActivity;
}
const prefix = 'githome:gitlab-review-local:';
const storage = createStorageData({ prefix });
const maxReviews = 128;
const maxCharacters = 1024 * 1024;
const unavailable = () => new LocalizedError('reviewPrivacy.notSaved');

function parse(raw: string | null) {
  if (!raw) return;
  try {
    const value = JSON.parse(raw);
    const progress = parseReviewProgress(value);
    return progress && Number.isFinite(value.savedAt)
      ? { progress, savedAt: value.savedAt as number }
      : undefined;
  } catch {
    return;
  }
}

export function readLocalReview(scope: string) {
  try {
    return scope ? parse(storage.local[scope])?.progress : undefined;
  } catch {
    return;
  }
}

function reviewKeys() {
  const keys: string[] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) keys.push(key.slice(prefix.length));
  }
  return keys;
}

export function clearLocalReviews(id: string) {
  try {
    const start = `[${JSON.stringify(id)},`;
    for (const scope of reviewKeys()) {
      if (scope.startsWith(start)) storage.local[scope] = null;
    }
  } catch {
    // In private mode Web Storage may have been disabled.
  }
}

// Bound this cache independently of other GitHome settings. Evict only old
// review records and never discard the record being updated on a failed save.
function store(scope: string, raw: string) {
  const size = scope.length + raw.length;
  if (!scope || size > maxCharacters) throw unavailable();
  const older = reviewKeys()
    .filter((key) => key !== scope)
    .map((key) => {
      const entry = localStorage.getItem(prefix + key);
      return {
        key,
        size: key.length + (entry?.length ?? 0),
        savedAt: Number(entry?.match(/^\{"savedAt":(\d+),/)?.[1] ?? 0),
      };
    })
    .sort((left, right) => left.savedAt - right.savedAt);
  let total = older.reduce((sum, item) => sum + item.size, size);
  while (older.length >= maxReviews || total > maxCharacters) {
    const item = older.shift();
    if (!item) throw unavailable();
    total -= item.size;
    storage.local[item.key] = null;
  }
  storage.local[scope] = raw;
  if (storage.local[scope] !== raw) throw unavailable();
}

export function writeLocalReview(
  scope: string,
  fallback: ReviewProgress | undefined,
  update:
    | { activity: ReviewActivity }
    | { path: string; file: ReviewedFile | null },
) {
  try {
    const saved = readLocalReview(scope) ?? fallback;
    const progress = mergeReviewActivity(
      saved?.activity,
      'activity' in update ? update.activity : undefined,
    );
    const files = new Map(saved?.files.map((file) => [file.path, file]));
    if ('path' in update) {
      if (update.file) files.set(update.path, update.file);
      else files.delete(update.path);
    }
    store(
      scope,
      JSON.stringify({
        savedAt: Date.now(),
        f: [...files.values()],
        o: progress.openedAt,
        s: progress.seen,
      }),
    );
  } catch {
    throw unavailable();
  }
}
