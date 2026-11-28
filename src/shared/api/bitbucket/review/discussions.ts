import type {
  CreateDiffCommentInput,
  ReviewDiscussion,
  ReviewNote,
  ReviewNotePosition,
} from '@/shared/api/forge/review-contracts';
import type { Comment } from '../comment';

const mapNote = (comment: Comment): ReviewNote => ({
  id: comment.id,
  body: comment.content?.raw ?? '',
  author: comment.user && {
    name: comment.user.display_name,
    username: comment.user.nickname,
    avatar_url: comment.user.links?.avatar?.href,
  },
  created_at: comment.created_on,
  updated_at: comment.updated_on ?? comment.created_on,
});

const point = (
  old: number | null | undefined,
  next: number | null | undefined,
) => ({
  type: next != null ? 'new' : 'old',
  old_line: old,
  new_line: next,
});

function rootFor(comment: Comment, byId: ReadonlyMap<number, Comment>) {
  const seen = new Set<number>();
  let node: Comment | undefined = comment;
  while (node?.parent) {
    if (seen.has(node.id)) return undefined;
    seen.add(node.id);
    node = byId.get(node.parent.id);
  }
  return node;
}

function positionFor(
  inline: NonNullable<Comment['inline']>,
): ReviewNotePosition {
  const { path, from, to, start_from, start_to } = inline;
  const hasRange = start_from != null || start_to != null;
  return {
    old_path: path,
    new_path: path,
    old_line: hasRange ? start_from : from,
    new_line: hasRange ? start_to : to,
    ...(hasRange && {
      line_range: { start: point(start_from, start_to), end: point(from, to) },
    }),
  };
}

export const bitbucketDiscussions = (
  comments: Comment[],
): ReviewDiscussion[] => {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const threads = new Map<number, ReviewDiscussion>();
  for (const root of comments) {
    const inline = root.inline;
    if (root.parent || !inline) continue;
    const note = { ...mapNote(root), position: positionFor(inline) };
    threads.set(root.id, {
      id: String(root.id),
      individual_note: false,
      notes: root.deleted ? [] : [note],
    });
  }
  for (const comment of comments) {
    if (!comment.parent || comment.deleted) continue;
    const root = rootFor(comment, byId);
    if (!root?.inline) continue;
    const thread = threads.get(root.id);
    if (!thread) continue;
    const note = mapNote(comment);
    if (!thread.notes.length) note.position = positionFor(root.inline);
    thread.notes.push(note);
  }
  return [...threads.values()].filter(({ notes }) => notes.length > 0);
};

export const bitbucketInlinePayload = (input: CreateDiffCommentInput) => {
  const start = input.lineRange?.start;
  const end = input.lineRange?.end ?? input;
  return {
    content: { raw: input.body.trim() },
    inline: {
      path: input.newPath,
      ...(end.newLine != null
        ? { to: end.newLine }
        : end.oldLine != null
          ? { from: end.oldLine }
          : {}),
      ...(start &&
        (start.type === 'new'
          ? { start_to: start.newLine }
          : { start_from: start.oldLine })),
    },
  };
};
