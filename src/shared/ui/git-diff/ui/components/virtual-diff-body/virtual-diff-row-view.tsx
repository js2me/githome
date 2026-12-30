import { Show } from 'solid-js';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffCommentFormRow } from '../diff-rows/discussions/diff-comment-form-row';
import { DiffThreadRow } from '../diff-rows/discussions/diff-thread-row';
import { DiffExpandRow } from '../diff-rows/lines/diff-expand-row';
import { DiffHunkRow } from '../diff-rows/lines/diff-hunk-row';
import { DiffLineRow } from '../diff-rows/lines/diff-line-row';
export const VirtualDiffRowView = (props: {
  row: VirtualDiffRow;
  file: FileGitDiff;
  splitSide?: 'old' | 'new';
}) => {
  // Only plain code lines can be reused. Other row types keep their identity.
  const { row, file } = props;
  if (row.type === 'expand') {
    return (
      <DiffExpandRow
        gap={row.gap}
        expandState={row.expandState}
        isLoading={row.isLoading}
        hunkHeader={row.hunkHeader}
        onExpand={(gap, mode) =>
          file.meta.canExpand && file.expand.expandGap(gap.id, mode)
        }
      />
    );
  }
  if (row.type === 'hunk') {
    return <DiffHunkRow header={row.header} />;
  }
  if (props.row.type === 'line') {
    return (
      <DiffLineRow row={props.row} file={file} splitSide={props.splitSide} />
    );
  }

  if (row.type === 'thread') {
    const expanded = () => file.rows.isThreadExpanded(row.thread);
    return (
      <DiffThreadRow
        noteEdits={file.parent.noteEdits}
        draftReview={file.parent.payload.draftReview}
        replyDraft={file.parent.payload.replyDraft?.(row.thread.discussionId)}
        markdownScope={file.parent.payload.markdownScope}
        thread={row.thread}
        versionHint={
          expanded()
            ? file.parent.payload.getThreadVersionHint?.(
                row.thread.discussionId,
                file.change,
              )
            : undefined
        }
        onEditing={(editor, active) =>
          file.rows.setEditor(row.id, editor, active)
        }
        onResolveThread={file.parent.payload.onResolveThread}
        resolvingDiscussionId={file.parent.payload.resolvingDiscussionId}
        onReplyThread={
          file.parent.payload.onReplyThread
            ? file.comments.replyToThread
            : undefined
        }
        replyingDiscussionId={file.parent.payload.replyingDiscussionId}
        replyErrorDiscussionId={file.parent.payload.replyErrorDiscussionId}
        replyError={file.parent.payload.replyError}
        onClearReplyError={file.parent.payload.onClearReplyError}
        expanded={expanded()}
        onToggleExpand={() => file.rows.toggleThread(row.thread)}
        currentUserId={file.parent.payload.currentUserId}
        onUpdateNote={file.parent.payload.onUpdateDiscussionNote}
        onDeleteNote={file.parent.payload.onDeleteDiscussionNote}
        updatingNoteKey={file.parent.payload.updatingNoteKey}
        deletingNoteKey={file.parent.payload.deletingNoteKey}
        updateNoteError={file.parent.payload.updateNoteError}
        deleteNoteErrorKey={file.parent.payload.deleteNoteErrorKey}
        deleteNoteError={file.parent.payload.deleteNoteError}
        onClearUpdateNoteError={file.parent.payload.onClearUpdateNoteError}
        onClearDeleteNoteError={file.parent.payload.onClearDeleteNoteError}
      />
    );
  }
  if (row.type === 'comment-form') {
    return (
      <Show when={file.selection.formKey} keyed>
        <DiffCommentFormRow
          draftReview={file.parent.payload.draftReview}
          markdownScope={file.parent.payload.markdownScope}
          errorMessage={file.parent.payload.submitCommentError}
          isSubmitting={file.parent.payload.isSubmittingComment}
          rangeLabel={file.rows.selectionRangeLabel}
          suggestionLines={file.selection.suggestionLines}
          draft={file.draft.lineComment}
          setBody={file.selection.setBody}
          onCancel={file.selection.clearSelection}
          onSubmit={file.selection.submitLineComment}
        />
      </Show>
    );
  }
  return null;
};
