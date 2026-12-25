import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import { DiffThreadVM } from '../../../../model/discussion-rows';
import { CollapsedThreadAvatar } from './collapsed-thread-avatar';
import { DiffThreadVersionHint } from './diff-thread-version-hint';
import { InlineThreadNote } from './inline-thread-note';
import { DiffThreadReply } from './reply/diff-thread-reply';
export const DiffThreadRow = withPropsViewModel(DiffThreadVM, (props) => {
  const model = props.model;
  return (
    <>
      {(() => {
        if (!props.thread.notes.length) return null;
        if (!model.expanded) {
          if (props.placement !== 'file') return null;
          return (
            <div class="border-slate-200 border-b px-3.5 py-2 dark:border-[var(--color-border-default)]">
              <CollapsedThreadAvatar
                thread={props.thread}
                onClick={model.toggleExpanded}
              />
            </div>
          );
        }
        const [firstNote, ...replies] = props.thread.notes;
        const resolvedBy = props.thread.resolved
          ? (firstNote.author?.name ?? t('review.unknown'))
          : null;
        return (
          <div class="git-diff-discussion w-full min-w-0">
            <div class="bg-brand-tint px-3.5 py-3">
              <div class="overflow-hidden rounded-lg border border-info-border border-s-4 border-s-brand bg-canvas-overlay">
                <div class="p-3.5">
                  <InlineThreadNote
                    markdownScope={props.markdownScope}
                    note={firstNote}
                    discussionId={props.thread.discussionId}
                    resolvedBy={resolvedBy}
                    currentUserId={props.currentUserId}
                    onUpdateNote={props.onUpdateNote}
                    onDeleteNote={props.onDeleteNote}
                    updatingNoteKey={props.updatingNoteKey}
                    deletingNoteKey={props.deletingNoteKey}
                    updateNoteError={props.updateNoteError}
                    deleteNoteErrorKey={props.deleteNoteErrorKey}
                    deleteNoteError={props.deleteNoteError}
                    onClearUpdateNoteError={props.onClearUpdateNoteError}
                    onClearDeleteNoteError={props.onClearDeleteNoteError}
                    onEditing={props.onEditing}
                  />

                  {replies.length > 0 && (
                    <div class="mt-3 space-y-3 border-slate-200 border-t pt-3 dark:border-slate-700">
                      {replies.map((note) => (
                        <InlineThreadNote
                          markdownScope={props.markdownScope}
                          note={note}
                          discussionId={props.thread.discussionId}
                          isReply
                          currentUserId={props.currentUserId}
                          onUpdateNote={props.onUpdateNote}
                          onDeleteNote={props.onDeleteNote}
                          updatingNoteKey={props.updatingNoteKey}
                          deletingNoteKey={props.deletingNoteKey}
                          updateNoteError={props.updateNoteError}
                          deleteNoteErrorKey={props.deleteNoteErrorKey}
                          deleteNoteError={props.deleteNoteError}
                          onClearUpdateNoteError={props.onClearUpdateNoteError}
                          onClearDeleteNoteError={props.onClearDeleteNoteError}
                          onEditing={props.onEditing}
                        />
                      ))}
                    </div>
                  )}

                  {props.versionHint && (
                    <DiffThreadVersionHint {...props.versionHint} />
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
                  {props.thread.resolvable &&
                    props.thread.canToggleResolution !== false &&
                    props.onResolveThread && (
                      <ThreadResolutionButton
                        resolved={props.thread.resolved}
                        pending={
                          props.resolvingDiscussionId ===
                          props.thread.discussionId
                        }
                        onClick={() =>
                          props.onResolveThread?.(
                            props.thread.discussionId,
                            !props.thread.resolved,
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
