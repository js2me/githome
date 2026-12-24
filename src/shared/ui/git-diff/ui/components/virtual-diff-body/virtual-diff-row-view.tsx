import { For } from 'solid-js';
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
  return (
    <>
      {(() => {
        const row = props.row;
        if (row.type === 'expand') {
          return (
            <DiffExpandRow
              gap={row.gap}
              expandState={row.expandState}
              isLoading={row.isLoading}
              hunkHeader={row.hunkHeader}
              onExpand={(gap, mode) =>
                props.file.meta.canExpand &&
                props.file.expand.expandGap(gap.id, mode)
              }
            />
          );
        }
        if (row.type === 'hunk') {
          return <DiffHunkRow header={row.header} />;
        }
        if (row.type === 'line') {
          return (
            <DiffLineRow
              row={row}
              file={props.file}
              splitSide={props.splitSide}
            />
          );
        }

        if (row.type === 'thread') {
          const expanded = props.file.rows.isThreadExpanded(row.thread);
          return (
            <DiffThreadRow
              markdownScope={props.file.parent.payload.markdownScope}
              thread={row.thread}
              versionHint={
                expanded
                  ? props.file.parent.payload.getThreadVersionHint?.(
                      row.thread.discussionId,
                      props.file.change,
                    )
                  : undefined
              }
              onEditing={(editor, active) =>
                props.file.rows.setEditor(row.id, editor, active)
              }
              onResolveThread={props.file.parent.payload.onResolveThread}
              resolvingDiscussionId={
                props.file.parent.payload.resolvingDiscussionId
              }
              onReplyThread={
                props.file.parent.payload.onReplyThread
                  ? props.file.comments.replyToThread
                  : undefined
              }
              replyingDiscussionId={
                props.file.parent.payload.replyingDiscussionId
              }
              replyErrorDiscussionId={
                props.file.parent.payload.replyErrorDiscussionId
              }
              replyError={props.file.parent.payload.replyError}
              onClearReplyError={props.file.parent.payload.onClearReplyError}
              expanded={expanded}
              onToggleExpand={() => props.file.rows.toggleThread(row.thread)}
              currentUserId={props.file.parent.payload.currentUserId}
              onUpdateNote={props.file.parent.payload.onUpdateDiscussionNote}
              onDeleteNote={props.file.parent.payload.onDeleteDiscussionNote}
              updatingNoteKey={props.file.parent.payload.updatingNoteKey}
              deletingNoteKey={props.file.parent.payload.deletingNoteKey}
              updateNoteError={props.file.parent.payload.updateNoteError}
              deleteNoteErrorKey={props.file.parent.payload.deleteNoteErrorKey}
              deleteNoteError={props.file.parent.payload.deleteNoteError}
              onClearUpdateNoteError={
                props.file.parent.payload.onClearUpdateNoteError
              }
              onClearDeleteNoteError={
                props.file.parent.payload.onClearDeleteNoteError
              }
            />
          );
        }
        if (row.type === 'comment-form') {
          const selection = props.file.selection.lineSelection;
          if (!selection) return null;
          return (
            <For each={[props.file.selection.formKey]}>
              {() => (
                <DiffCommentFormRow
                  markdownScope={props.file.parent.payload.markdownScope}
                  errorMessage={props.file.parent.payload.submitCommentError}
                  isSubmitting={props.file.parent.payload.isSubmittingComment}
                  rangeLabel={props.file.rows.selectionRangeLabel}
                  draft={props.file.draft.lineComment}
                  setBody={props.file.selection.setBody}
                  onCancel={props.file.selection.clearSelection}
                  onSubmit={props.file.selection.submitLineComment}
                />
              )}
            </For>
          );
        }
        return null;
      })()}
    </>
  );
};
