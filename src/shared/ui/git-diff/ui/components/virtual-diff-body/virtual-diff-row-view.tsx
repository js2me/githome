import { observer } from 'mobx-react-lite';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { FileGitDiff } from '../../../model/file-git-diff';
import {
  DiffCommentFormRow,
  DiffExpandRow,
  DiffHunkRow,
  DiffLineRow,
  DiffThreadRow,
} from '../diff-rows';

export const VirtualDiffRowView = observer(
  ({
    row,
    file,
    splitSide,
  }: {
    row: VirtualDiffRow;
    file: FileGitDiff;
    splitSide?: 'old' | 'new';
  }) => {
    const payload = file.parent.payload;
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

    if (row.type === 'line') {
      const selected = file.selection.lineSelection;
      const ai = row.lineKey ? file.ai : undefined;
      const lineKey = row.lineKey;
      const lineAiThread = lineKey ? ai?.getLineThread(lineKey) : undefined;
      return (
        <DiffLineRow
          line={row.line}
          prefix={row.prefix}
          lineKey={row.lineKey}
          rowId={row.id}
          canComment={payload.canComment}
          hasThreads={row.threadsCount > 0}
          threads={row.threads}
          isThreadExpanded={file.rows.isThreadExpanded}
          onToggleThreadExpand={file.rows.toggleThread}
          isSelected={Boolean(
            row.lineKey && file.selection.selectedKeys.has(row.lineKey),
          )}
          isSelectionStart={Boolean(
            row.lineKey && selected?.startKey === row.lineKey,
          )}
          isSelectionEnd={Boolean(
            row.lineKey && selected?.endKey === row.lineKey,
          )}
          pairedLine={row.pairedLine}
          splitSide={splitSide}
          onDiscussClick={
            ai && lineKey ? () => ai.toggleLine(lineKey) : undefined
          }
          hasAiThread={Boolean(lineAiThread)}
          aiBusy={Boolean(
            (lineKey && ai?.lineAnchor?.endKey === lineKey
              ? ai.lineThread
              : lineAiThread
            )?.pending,
          )}
          isDiscussionOpen={Boolean(
            lineKey && ai?.lineAnchor?.endKey === lineKey,
          )}
          onCommentClick={(shiftKey) => {
            if (row.lineKey) {
              file.selection.handleLineClick(row.lineKey, shiftKey);
            }
          }}
          onLineMouseDown={() => {
            if (row.lineKey) {
              file.selection.handleLineMouseDown(row.lineKey);
            }
          }}
          onLineMouseEnter={() => {
            if (row.lineKey) {
              file.selection.handleLineMouseEnter(row.lineKey);
            }
          }}
        />
      );
    }

    if (row.type === 'thread') {
      const expanded = file.rows.isThreadExpanded(row.thread);
      return (
        <DiffThreadRow
          markdownScope={payload.markdownScope}
          thread={row.thread}
          versionHint={
            expanded
              ? payload.getThreadVersionHint?.(
                  row.thread.discussionId,
                  file.change,
                )
              : undefined
          }
          onEditing={(editor, active) =>
            file.rows.setEditor(row.id, editor, active)
          }
          onResolveThread={payload.onResolveThread}
          resolvingDiscussionId={payload.resolvingDiscussionId}
          onReplyThread={
            payload.onReplyThread ? file.comments.replyToThread : undefined
          }
          replyingDiscussionId={payload.replyingDiscussionId}
          replyErrorDiscussionId={payload.replyErrorDiscussionId}
          replyError={payload.replyError}
          onClearReplyError={payload.onClearReplyError}
          expanded={expanded}
          onToggleExpand={() => file.rows.toggleThread(row.thread)}
          currentUserId={payload.currentUserId}
          onUpdateNote={payload.onUpdateDiscussionNote}
          onDeleteNote={payload.onDeleteDiscussionNote}
          updatingNoteKey={payload.updatingNoteKey}
          deletingNoteKey={payload.deletingNoteKey}
          updateNoteError={payload.updateNoteError}
          deleteNoteErrorKey={payload.deleteNoteErrorKey}
          deleteNoteError={payload.deleteNoteError}
          onClearUpdateNoteError={payload.onClearUpdateNoteError}
          onClearDeleteNoteError={payload.onClearDeleteNoteError}
        />
      );
    }

    if (row.type === 'comment-form') {
      const selection = file.selection.lineSelection;
      if (!selection) return null;
      return (
        <DiffCommentFormRow
          key={file.selection.formKey}
          markdownScope={payload.markdownScope}
          errorMessage={payload.submitCommentError}
          isSubmitting={payload.isSubmittingComment}
          rangeLabel={file.rows.selectionRangeLabel}
          draft={file.draft.lineComment}
          setBody={file.selection.setBody}
          onCancel={file.selection.clearSelection}
          onSubmit={file.selection.submitLineComment}
        />
      );
    }

    return null;
  },
);
