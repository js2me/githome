import type {
  ReviewDiscussion,
  ReviewNote,
  ReviewNoteLinePoint,
  ReviewNotePosition,
  ReviewSuggestion,
} from '@/shared/api/forge/review-contracts';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

export interface SuggestedChange extends ReviewSuggestion {
  discussionId: string;
  noteId: number;
  author: NonNullable<ReviewNote['author']>;
  path: string;
  position: ReviewNotePosition;
  updatedAt: string;
  body: string;
  resolved?: boolean;
}

const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const sha = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
const segment = (value: string) =>
  !!value && value !== '.' && value !== '..' && !value.includes('\0');

function validSuggestion(item: ReviewSuggestion) {
  return (
    positive(item?.id) &&
    positive(item.from_line) &&
    positive(item.to_line) &&
    item.from_line <= item.to_line &&
    typeof item.applied === 'boolean' &&
    typeof item.appliable === 'boolean' &&
    typeof item.from_content === 'string' &&
    typeof item.to_content === 'string'
  );
}

function copyPosition(position: ReviewNotePosition): ReviewNotePosition {
  const range = position.line_range;
  return {
    ...position,
    line_range: range && {
      start: range.start && { ...range.start },
      end: range.end && { ...range.end },
    },
  };
}

export function snapshotSuggestion(item: SuggestedChange): SuggestedChange {
  return {
    ...item,
    author: { ...item.author },
    position: copyPosition(item.position),
  };
}

// Only GitLab's structured suggestion records are actionable. A Markdown
// fence can be quoted, edited or refer to an entirely different diff.
export function collectSuggestions(
  discussions: readonly ReviewDiscussion[] | null | undefined,
): SuggestedChange[] {
  const changes = new Map<number, SuggestedChange>();
  const duplicates = new Set<number>();
  for (const thread of discussions ?? []) {
    if (
      typeof thread?.id !== 'string' ||
      !segment(thread.id) ||
      thread.individual_note !== false ||
      !Array.isArray(thread.notes)
    )
      continue;
    for (const note of thread.notes) {
      if (
        note?.type !== 'DiffNote' ||
        note.system ||
        !positive(note.id) ||
        !Array.isArray(note.suggestions) ||
        !note.position
      )
        continue;
      const path = note.position.new_path || note.position.old_path;
      if (!path || typeof path !== 'string' || typeof note.body !== 'string')
        continue;
      for (const item of note.suggestions) {
        if (!validSuggestion(item)) continue;
        if (changes.has(item.id)) duplicates.add(item.id);
        changes.set(item.id, {
          ...item,
          path,
          discussionId: thread.id,
          noteId: note.id,
          author: { ...note.author },
          updatedAt: note.updated_at,
          body: note.body,
          position: copyPosition(note.position),
          resolved: note.resolved,
        });
      }
    }
  }
  // An ambiguous ID must not silently take the last matching note.
  for (const id of duplicates) changes.delete(id);
  return [...changes.values()];
}

function validAnchor(item: SuggestedChange) {
  const position = item?.position;
  return (
    positive(item.author?.id) &&
    positive(item.noteId) &&
    typeof item.discussionId === 'string' &&
    segment(item.discussionId) &&
    typeof item.updatedAt === 'string' &&
    !!item.updatedAt &&
    typeof item.path === 'string' &&
    item.path.split('/').every(segment) &&
    position?.position_type === 'text' &&
    position.new_path === item.path &&
    positive(position.new_line) &&
    position.new_line >= item.from_line &&
    position.new_line <= item.to_line
  );
}

function currentDiff(position: ReviewNotePosition, mr: GitLabMergeRequestDC) {
  const refs = mr?.diff_refs;
  return (
    mr?.state === 'opened' &&
    !mr.rebase_in_progress &&
    positive(mr.id) &&
    positive(mr.iid) &&
    positive(mr.project_id) &&
    positive(mr.source_project_id) &&
    typeof mr.source_branch === 'string' &&
    mr.source_branch.split('/').every(segment) &&
    typeof mr.target_branch === 'string' &&
    mr.target_branch.split('/').every(segment) &&
    sha(refs?.head_sha) &&
    mr.sha === refs.head_sha &&
    sha(refs.start_sha) &&
    sha(refs.base_sha) &&
    position.head_sha === refs.head_sha &&
    position.start_sha === refs.start_sha &&
    position.base_sha === refs.base_sha
  );
}

export function canApplySuggestion(
  item: SuggestedChange,
  mr: GitLabMergeRequestDC,
) {
  return (
    validSuggestion(item) &&
    item.appliable &&
    !item.applied &&
    item.from_content !== item.to_content &&
    validAnchor(item) &&
    currentDiff(item.position, mr)
  );
}

export function hasSuggestionOverlap(items: readonly SuggestedChange[]) {
  const ids = new Set<number>();
  const ends = new Map<string, number>();
  for (const item of [...items].sort((a, b) => a.from_line - b.from_line)) {
    if (ids.has(item.id) || (ends.get(item.path) ?? 0) >= item.from_line)
      return true;
    ids.add(item.id);
    ends.set(item.path, item.to_line);
  }
  return false;
}

function samePoint(
  a?: ReviewNoteLinePoint | null,
  b?: ReviewNoteLinePoint | null,
) {
  return (
    !!a === !!b &&
    a?.type === b?.type &&
    a?.line_code === b?.line_code &&
    a?.old_line === b?.old_line &&
    a?.new_line === b?.new_line
  );
}

export function sameContent(a: ReviewSuggestion, b: ReviewSuggestion) {
  return (
    a.id === b?.id &&
    a.from_line === b.from_line &&
    a.to_line === b.to_line &&
    a.from_content === b.from_content &&
    a.to_content === b.to_content
  );
}

export function sameSuggestion(a: SuggestedChange, b: SuggestedChange) {
  const left = a.position;
  const right = b.position;
  return (
    sameContent(a, b) &&
    a.applied === b.applied &&
    a.appliable === b.appliable &&
    a.discussionId === b.discussionId &&
    a.noteId === b.noteId &&
    a.path === b.path &&
    a.author.id === b.author.id &&
    a.author.username === b.author.username &&
    a.author.name === b.author.name &&
    a.body === b.body &&
    a.updatedAt === b.updatedAt &&
    a.resolved === b.resolved &&
    left.position_type === right.position_type &&
    left.base_sha === right.base_sha &&
    left.head_sha === right.head_sha &&
    left.start_sha === right.start_sha &&
    left.new_path === right.new_path &&
    left.old_path === right.old_path &&
    left.new_line === right.new_line &&
    left.old_line === right.old_line &&
    !!left.line_range === !!right.line_range &&
    samePoint(left.line_range?.start, right.line_range?.start) &&
    samePoint(left.line_range?.end, right.line_range?.end)
  );
}
