import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import { DiffThreadVM } from '../../../../model/discussion-rows';
import { CollapsedThreadAvatar } from './collapsed-thread-avatar';
import { DiffThreadVersionHint } from './diff-thread-version-hint';
import { InlineThreadNote } from './inline-thread-note';
import { DiffThreadReply } from './reply/diff-thread-reply';
export const DiffThreadRow = withPropsViewModel(DiffThreadVM, ({ model }) => {
  const _values = mergeProps(
    {
      placement: 'inline',
    },
    () => model.payload,
  );
  return (
    <>
      {(() => {
        if (!model.expanded) {
          if (_values.placement === 'inline') {
            return null;
          }
          const firstNote = _values.thread.notes[0];
          if (!firstNote) {
            return null;
          }
          return (
            <div class="border-slate-200 border-b px-3.5 py-2 dark:border-[var(--color-border-default)]">
              <CollapsedThreadAvatar
                thread={_values.thread}
                onClick={model.toggleExpanded}
              />
            </div>
          );
        }
        const [firstNote, ...replies] = _values.thread.notes;
        if (!firstNote) {
          return null;
        }
        const resolvedBy = _values.thread.resolved
          ? (firstNote.author?.name ?? t('review.unknown'))
          : null;
        return (
          <div class="git-diff-discussion w-full min-w-0">
            <div class="bg-brand-tint px-3.5 py-3">
              <div class="overflow-hidden rounded-lg border border-info-border border-s-4 border-s-brand bg-canvas-overlay">
                <div class="p-3.5">
                  <InlineThreadNote
                    markdownScope={_values.markdownScope}
                    note={firstNote}
                    discussionId={_values.thread.discussionId}
                    resolvedBy={resolvedBy}
                    currentUserId={_values.currentUserId}
                    onUpdateNote={_values.onUpdateNote}
                    onDeleteNote={_values.onDeleteNote}
                    updatingNoteKey={_values.updatingNoteKey}
                    deletingNoteKey={_values.deletingNoteKey}
                    updateNoteError={_values.updateNoteError}
                    deleteNoteErrorKey={_values.deleteNoteErrorKey}
                    deleteNoteError={_values.deleteNoteError}
                    onClearUpdateNoteError={_values.onClearUpdateNoteError}
                    onClearDeleteNoteError={_values.onClearDeleteNoteError}
                    onEditing={_values.onEditing}
                  />

                  {replies.length > 0 && (
                    <div class="mt-3 space-y-3 border-slate-200 border-t pt-3 dark:border-slate-700">
                      {replies.map((note) => (
                        <InlineThreadNote
                          markdownScope={_values.markdownScope}
                          note={note}
                          discussionId={_values.thread.discussionId}
                          isReply
                          currentUserId={_values.currentUserId}
                          onUpdateNote={_values.onUpdateNote}
                          onDeleteNote={_values.onDeleteNote}
                          updatingNoteKey={_values.updatingNoteKey}
                          deletingNoteKey={_values.deletingNoteKey}
                          updateNoteError={_values.updateNoteError}
                          deleteNoteErrorKey={_values.deleteNoteErrorKey}
                          deleteNoteError={_values.deleteNoteError}
                          onClearUpdateNoteError={
                            _values.onClearUpdateNoteError
                          }
                          onClearDeleteNoteError={
                            _values.onClearDeleteNoteError
                          }
                          onEditing={_values.onEditing}
                        />
                      ))}
                    </div>
                  )}

                  {_values.versionHint && (
                    <DiffThreadVersionHint {..._values.versionHint} />
                  )}

                  <DiffThreadReply model={model} />
                </div>

                <div class="flex flex-wrap justify-end gap-2 border-slate-200 border-t px-3.5 py-2.5 dark:border-slate-700">
                  <button
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 text-xs transition hover:bg-slate-50 dark:border-slate-600 dark:bg-canvas-default dark:text-slate-300 dark:hover:bg-slate-800"
                    type="button"
                    aria-expanded={true}
                    onClick={model.toggleExpanded}
                  >
                    {t('diff.collapseThread')}
                  </button>
                  {_values.thread.resolvable &&
                    _values.thread.canToggleResolution !== false &&
                    _values.onResolveThread && (
                      <ThreadResolutionButton
                        resolved={_values.thread.resolved}
                        pending={
                          _values.resolvingDiscussionId ===
                          _values.thread.discussionId
                        }
                        onClick={() =>
                          _values.onResolveThread?.(
                            _values.thread.discussionId,
                            !_values.thread.resolved,
                          )
                        }
                      />
                    )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
});
