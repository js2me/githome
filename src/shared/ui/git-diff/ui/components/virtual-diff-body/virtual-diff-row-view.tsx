import { For } from 'solid-js';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import { derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffCommentFormRow } from '../diff-rows/discussions/diff-comment-form-row';
import { DiffThreadRow } from '../diff-rows/discussions/diff-thread-row';
import { DiffExpandRow } from '../diff-rows/lines/diff-expand-row';
import { DiffHunkRow } from '../diff-rows/lines/diff-hunk-row';
import { DiffLineRow } from '../diff-rows/lines/diff-line-row';
export const VirtualDiffRowView = (_props: {
  row: VirtualDiffRow;
  file: FileGitDiff;
  splitSide?: 'old' | 'new';
}) => {
  const payload = derived(() => _props.file.parent.payload);
  return (
    <>
      {(() => {
        const row = _props.row;
        if (row.type === 'expand') {
          return (
            <DiffExpandRow
              gap={row.gap}
              expandState={row.expandState}
              isLoading={row.isLoading}
              hunkHeader={row.hunkHeader}
              onExpand={(gap, mode) =>
                _props.file.meta.canExpand &&
                _props.file.expand.expandGap(gap.id, mode)
              }
            />
          );
        }
        if (row.type === 'hunk') {
          return <DiffHunkRow header={row.header} />;
        }
        if (row.type === 'line') {
          return renderLine(_props, row);
        }
        if (row.type === 'thread') {
          const expanded = _props.file.rows.isThreadExpanded(row.thread);
          return (
            <DiffThreadRow
              markdownScope={payload.value.markdownScope}
              thread={row.thread}
              versionHint={
                expanded
                  ? payload.value.getThreadVersionHint?.(
                      row.thread.discussionId,
                      _props.file.change,
                    )
                  : undefined
              }
              onEditing={(editor, active) =>
                _props.file.rows.setEditor(row.id, editor, active)
              }
              onResolveThread={payload.value.onResolveThread}
              resolvingDiscussionId={payload.value.resolvingDiscussionId}
              onReplyThread={
                payload.value.onReplyThread
                  ? _props.file.comments.replyToThread
                  : undefined
              }
              replyingDiscussionId={payload.value.replyingDiscussionId}
              replyErrorDiscussionId={payload.value.replyErrorDiscussionId}
              replyError={payload.value.replyError}
              onClearReplyError={payload.value.onClearReplyError}
              expanded={expanded}
              onToggleExpand={() => _props.file.rows.toggleThread(row.thread)}
              currentUserId={payload.value.currentUserId}
              onUpdateNote={payload.value.onUpdateDiscussionNote}
              onDeleteNote={payload.value.onDeleteDiscussionNote}
              updatingNoteKey={payload.value.updatingNoteKey}
              deletingNoteKey={payload.value.deletingNoteKey}
              updateNoteError={payload.value.updateNoteError}
              deleteNoteErrorKey={payload.value.deleteNoteErrorKey}
              deleteNoteError={payload.value.deleteNoteError}
              onClearUpdateNoteError={payload.value.onClearUpdateNoteError}
              onClearDeleteNoteError={payload.value.onClearDeleteNoteError}
            />
          );
        }
        if (row.type === 'comment-form') {
          const selection = _props.file.selection.lineSelection;
          if (!selection) return null;
          return (
            <For each={[_props.file.selection.formKey]}>
              {() => (
                <DiffCommentFormRow
                  markdownScope={payload.value.markdownScope}
                  errorMessage={payload.value.submitCommentError}
                  isSubmitting={payload.value.isSubmittingComment}
                  rangeLabel={_props.file.rows.selectionRangeLabel}
                  draft={_props.file.draft.lineComment}
                  setBody={_props.file.selection.setBody}
                  onCancel={_props.file.selection.clearSelection}
                  onSubmit={_props.file.selection.submitLineComment}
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

function lineHandlers(file: FileGitDiff, key: string | undefined | null) {
  return {
    onCommentClick: (shiftKey: boolean) => {
      if (key) file.selection.handleLineClick(key, shiftKey);
    },
    onLineMouseDown: () => {
      if (key) file.selection.handleLineMouseDown(key);
    },
    onLineMouseEnter: () => {
      if (key) file.selection.handleLineMouseEnter(key);
    },
  };
}

function renderLine(
  _props: Parameters<typeof VirtualDiffRowView>[0],
  row: Extract<VirtualDiffRow, { type: 'line' }>,
) {
  const handlers = lineHandlers(_props.file, row.lineKey);
  const selected = () => _props.file.selection.lineSelection;
  const ai = row.lineKey ? _props.file.ai : undefined;
  const lineKey = row.lineKey;
  const lineAiThread = lineKey ? ai?.getLineThread(lineKey) : undefined;
  return (
    <DiffLineRow
      line={row.line}
      prefix={row.prefix}
      lineKey={row.lineKey}
      rowId={row.id}
      canComment={_props.file.parent.payload.canComment}
      hasThreads={row.threadsCount > 0}
      threads={row.threads}
      isThreadExpanded={_props.file.rows.isThreadExpanded}
      onToggleThreadExpand={_props.file.rows.toggleThread}
      isSelected={Boolean(
        row.lineKey && _props.file.selection.selectedKeys.has(row.lineKey),
      )}
      isSelectionStart={Boolean(
        row.lineKey && selected()?.startKey === row.lineKey,
      )}
      isSelectionEnd={Boolean(
        row.lineKey && selected()?.endKey === row.lineKey,
      )}
      pairedLine={row.pairedLine}
      splitSide={_props.splitSide}
      onDiscussClick={ai && lineKey ? () => ai.toggleLine(lineKey) : undefined}
      hasAiThread={Boolean(lineAiThread)}
      aiBusy={Boolean(
        (lineKey && ai?.lineAnchor?.endKey === lineKey
          ? ai.lineThread
          : lineAiThread
        )?.pending,
      )}
      isDiscussionOpen={Boolean(lineKey && ai?.lineAnchor?.endKey === lineKey)}
      {...handlers}
    />
  );
}
