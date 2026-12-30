export const REVIEWED_FILES_EMOJI = '👀';
const MARKER = 'githome-reviewed-files:v1';
const MARKER_START = `<!-- ${MARKER}\n`;
const SUFFIX = '\n-->';

export interface ReviewedFile {
  path: string;
  commit: string;
  fingerprint: string;
}

export type DiscussionCursor = readonly [time: number, noteId: number];

export interface ReviewActivity {
  openedAt?: string;
  seen?: DiscussionCursor;
}

export const compareDiscussionCursors = (
  left: DiscussionCursor,
  right?: DiscussionCursor,
) => (right ? left[0] - right[0] || left[1] - right[1] : 1);

export const mergeReviewActivity = (
  current: ReviewActivity = {},
  added: ReviewActivity = {},
): ReviewActivity => ({
  openedAt:
    added.openedAt && (!current.openedAt || added.openedAt > current.openedAt)
      ? added.openedAt
      : current.openedAt,
  seen:
    added.seen && compareDiscussionCursors(added.seen, current.seen) > 0
      ? added.seen
      : current.seen,
});

export const readReviewNote = (body: string) => {
  const value = body.trim();
  const markerIndex = value.lastIndexOf(MARKER_START);
  const beforeMarker = value.slice(0, markerIndex);
  if (
    markerIndex < 0 ||
    (markerIndex > 0 && !beforeMarker.endsWith('\n\n')) ||
    !value.endsWith(SUFFIX)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      value.slice(markerIndex + MARKER_START.length, -SUFFIX.length),
    );
    const progress = parseReviewProgress(payload);
    return progress ? { ...progress, message: beforeMarker.trimEnd() } : null;
  } catch {
    return null;
  }
};

export function parseReviewProgress(raw: unknown) {
  const payload = raw as { f?: unknown; o?: unknown; s?: unknown } | null;
  const files = Array.isArray(payload) ? payload : payload?.f;
  if (
    !Array.isArray(files) ||
    !files.every(
      (file) =>
        file &&
        typeof file.path === 'string' &&
        file.path.length > 0 &&
        typeof file.commit === 'string' &&
        file.commit.length > 0 &&
        typeof file.fingerprint === 'string' &&
        /^[0-9a-f]{64}$/.test(file.fingerprint),
    )
  ) {
    return null;
  }

  const openedAt = payload?.o;
  const seen = payload?.s;
  const activity: ReviewActivity = {
    openedAt:
      typeof openedAt === 'string' &&
      Number.isFinite(Date.parse(openedAt)) &&
      new Date(openedAt).toISOString() === openedAt
        ? openedAt
        : undefined,
    seen:
      Array.isArray(seen) &&
      seen.length === 2 &&
      seen.every((value) => Number.isSafeInteger(value) && value > 0)
        ? [seen[0], seen[1]]
        : undefined,
  };
  return {
    files: files as ReviewedFile[],
    activity,
  };
}

export const readReviewedFiles = (body: string) =>
  readReviewNote(body)?.files ?? null;

export const formatReviewedFiles = (
  files: Iterable<ReviewedFile>,
  activity?: ReviewActivity,
  message = REVIEWED_FILES_EMOJI,
) => {
  const list = [...files];
  const json = JSON.stringify(
    activity?.openedAt || activity?.seen
      ? { f: list, o: activity.openedAt, s: activity.seen }
      : list,
  )
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e');
  return `${message}\n\n${MARKER_START}${json}${SUFFIX}`;
};
