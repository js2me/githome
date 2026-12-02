import type {
  GitLabDiscussionDC,
  GitLabNotePositionDC,
} from '@/shared/api/gitlab';
import {
  buildInlineThread,
  type InlineDiffThread,
} from '@/shared/lib/gitlab/discussions/diff-discussions';

type SourceSide = 'old' | 'new';

const lineForSide = (position: GitLabNotePositionDC, side: SourceSide) => {
  const key = side === 'new' ? 'new_line' : 'old_line';
  return (
    position[key] ??
    position.line_range?.end?.[key] ??
    position.line_range?.start?.[key]
  );
};

export const placeSourceThreads = (
  discussions: readonly GitLabDiscussionDC[],
  {
    side,
    ref,
    path,
    content,
  }: {
    side: SourceSide;
    ref: string;
    path: string;
    content: string | null;
  },
) => {
  const byLine = new Map<number, InlineDiffThread[]>();
  const atFile: InlineDiffThread[] = [];
  const lineCount = content
    ? content.split('\n').length - Number(content.endsWith('\n'))
    : 0;
  const seen = new Set<string>();

  for (const discussion of discussions) {
    if (seen.has(discussion.id)) continue;
    const position = discussion.notes.find((note) => note.position)?.position;
    if (!position) continue;

    const sameSidePath =
      (side === 'new' ? position.new_path : position.old_path) === path;
    // Keep file-level, opposite-side and older threads visible without
    // assigning their line numbers to a different version of the source.
    const thread = buildInlineThread(discussion);
    if (!thread) continue;
    seen.add(discussion.id);
    const positionRef = side === 'new' ? position.head_sha : position.base_sha;
    const line =
      sameSidePath &&
      positionRef === ref &&
      (!position.position_type || position.position_type === 'text')
        ? Number(lineForSide(position, side))
        : 0;
    if (Number.isInteger(line) && line > 0 && line <= lineCount) {
      const threads = byLine.get(line);
      if (threads) threads.push(thread);
      else byLine.set(line, [thread]);
    } else {
      atFile.push(thread);
    }
  }

  return { byLine, atFile };
};
