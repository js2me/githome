import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { parseMergeRequestLocation } from '../links/merge-request';

export interface DiscussionChangeEvent {
  noteId: number;
  author?: GitLabNoteDC['author'];
  authorName?: string;
  changedAt: string;
  target: 'line' | 'file';
  versionNumber: number;
  versionId?: number;
  versionPath?: string;
}

// GitLab's SystemNotes::MergeRequestsService emits this note as a thread reply,
// with a Markdown link only when the changed diff still has a valid version.
const changeEvent =
  /^changed this (line|file) in (?:\[version ([1-9]\d*) of the diff\]\(([^\s)]+)\)|version ([1-9]\d*) of the diff)$/;

const toPositiveInt = (value: string | undefined) => {
  if (!value || !/^[1-9]\d*$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : undefined;
};

const getVersionLocation = (
  link: string | undefined,
  mergeRequestUrl?: string,
) => {
  if (!link || !/^(?:\/(?!\/)|https?:\/\/)/i.test(link)) return undefined;
  const expected = mergeRequestUrl
    ? parseMergeRequestLocation(mergeRequestUrl)
    : undefined;
  if (mergeRequestUrl && !expected) return undefined;

  let url: URL;
  try {
    url = new URL(link, expected?.origin ?? 'https://gitlab.invalid');
  } catch {
    return undefined;
  }
  if (!/\/(?:-\/)?merge_requests\/[1-9]\d*\/diffs\/?$/.test(url.pathname)) {
    return undefined;
  }
  const location = parseMergeRequestLocation(url.href);
  if (!location) return undefined;
  if (
    expected &&
    (expected.origin !== location.origin ||
      expected.path !== location.path ||
      expected.iid !== location.iid)
  ) {
    return undefined;
  }

  const ids = url.searchParams.getAll('diff_id');
  const versionId = ids.length === 1 ? toPositiveInt(ids[0]) : undefined;
  if (!versionId) return undefined;
  return {
    versionId,
    versionPath: url.pathname + url.search + url.hash,
  };
};

export const parseDiscussionChangeEvent = (
  note: GitLabNoteDC,
  mergeRequestUrl?: string,
): DiscussionChangeEvent | null => {
  if (!note.system) return null;
  const match = changeEvent.exec(note.body.trim());
  const versionNumber = toPositiveInt(match?.[2] ?? match?.[4]);
  if (!match || !versionNumber) return null;

  return {
    noteId: note.id,
    author: note.author,
    authorName: note.author?.name || note.author?.username,
    changedAt: note.created_at,
    target: match[1] === 'line' ? 'line' : 'file',
    versionNumber,
    ...getVersionLocation(match[3], mergeRequestUrl),
  };
};

export const getDiscussionChangeEvents = (
  notes: readonly GitLabNoteDC[],
  mergeRequestUrl?: string,
): DiscussionChangeEvent[] =>
  notes.flatMap((note) => {
    const event = parseDiscussionChangeEvent(note, mergeRequestUrl);
    return event ? [event] : [];
  });
