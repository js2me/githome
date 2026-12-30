import { useViewModel } from 'mobx-view-model-solid';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { GitDiffVM } from '../../../model/vm';
import { DiffThreadRow } from '../diff-rows/discussions/diff-thread-row';
export const FileThread = (props: {
  thread: InlineDiffThread;
  change: ReviewFileChange;
  onReply: (id: string, body: string) => Promise<boolean>;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) => {
  const parent = useViewModel(GitDiffVM);
  return (
    <DiffThreadRow
      noteEdits={parent.noteEdits}
      draftReview={parent.payload.draftReview}
      replyDraft={parent.payload.replyDraft?.(props.thread.discussionId)}
      thread={props.thread}
      versionHint={parent.payload.getThreadVersionHint?.(
        props.thread.discussionId,
        props.change,
      )}
      onResolveThread={parent.payload.onResolveThread}
      resolvingDiscussionId={parent.payload.resolvingDiscussionId}
      onReplyThread={parent.payload.onReplyThread ? props.onReply : undefined}
      replyingDiscussionId={parent.payload.replyingDiscussionId}
      replyErrorDiscussionId={parent.payload.replyErrorDiscussionId}
      replyError={parent.payload.replyError}
      onClearReplyError={parent.payload.onClearReplyError}
      placement="file"
      expanded={props.expanded}
      onToggleExpand={props.onToggleExpand}
      currentUserId={parent.payload.currentUserId}
      onUpdateNote={parent.payload.onUpdateDiscussionNote}
      onDeleteNote={parent.payload.onDeleteDiscussionNote}
      updatingNoteKey={parent.payload.updatingNoteKey}
      deletingNoteKey={parent.payload.deletingNoteKey}
      updateNoteError={parent.payload.updateNoteError}
      deleteNoteErrorKey={parent.payload.deleteNoteErrorKey}
      deleteNoteError={parent.payload.deleteNoteError}
      onClearUpdateNoteError={parent.payload.onClearUpdateNoteError}
      onClearDeleteNoteError={parent.payload.onClearDeleteNoteError}
      markdownScope={parent.payload.markdownScope}
    />
  );
};
