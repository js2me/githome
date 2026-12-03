import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import { DiffThreadVM } from '../../../../model/discussion-rows';
import { CollapsedThreadAvatar } from './collapsed-thread-avatar';
import { DiffThreadVersionHint } from './diff-thread-version-hint';
import { InlineThreadNote } from './inline-thread-note';
import { DiffThreadReply } from './reply/diff-thread-reply';

export const DiffThreadRow = withPropsViewModel(DiffThreadVM, ({ model }) => {
  const {
    markdownScope,
    thread,
    versionHint,
    onResolveThread,
    resolvingDiscussionId,
    placement = 'inline',
    currentUserId,
    onUpdateNote,
    onDeleteNote,
    updatingNoteKey,
    deletingNoteKey,
    updateNoteError,
    deleteNoteErrorKey,
    deleteNoteError,
    onClearUpdateNoteError,
    onClearDeleteNoteError,
    onEditing,
  } = model.payload;

  const { expanded, toggleExpanded } = model;

  if (!expanded) {
    if (placement === 'inline') {
      return null;
    }

    const firstNote = thread.notes[0];
    if (!firstNote) {
      return null;
    }

    return (
      <div className="border-slate-200 border-b px-3.5 py-2 dark:border-[var(--color-border-default)]">
        <CollapsedThreadAvatar thread={thread} onClick={toggleExpanded} />
      </div>
    );
  }

  const [firstNote, ...replies] = thread.notes;
  if (!firstNote) {
    return null;
  }

  const resolvedBy = thread.resolved
    ? (firstNote.author?.name ?? t('review.unknown'))
    : null;

  return (
    <div className="git-diff-discussion w-full min-w-0">
      <div className="bg-brand-tint px-3.5 py-3">
        <div className="overflow-hidden rounded-lg border border-info-border border-s-4 border-s-brand bg-canvas-overlay">
          <div className="p-3.5">
            <InlineThreadNote
              markdownScope={markdownScope}
              note={firstNote}
              discussionId={thread.discussionId}
              resolvedBy={resolvedBy}
              currentUserId={currentUserId}
              onUpdateNote={onUpdateNote}
              onDeleteNote={onDeleteNote}
              updatingNoteKey={updatingNoteKey}
              deletingNoteKey={deletingNoteKey}
              updateNoteError={updateNoteError}
              deleteNoteErrorKey={deleteNoteErrorKey}
              deleteNoteError={deleteNoteError}
              onClearUpdateNoteError={onClearUpdateNoteError}
              onClearDeleteNoteError={onClearDeleteNoteError}
              onEditing={onEditing}
            />

            {replies.length > 0 && (
              <div className="mt-3 space-y-3 border-slate-200 border-t pt-3 dark:border-slate-700">
                {replies.map((note) => (
                  <InlineThreadNote
                    key={note.id}
                    markdownScope={markdownScope}
                    note={note}
                    discussionId={thread.discussionId}
                    isReply
                    currentUserId={currentUserId}
                    onUpdateNote={onUpdateNote}
                    onDeleteNote={onDeleteNote}
                    updatingNoteKey={updatingNoteKey}
                    deletingNoteKey={deletingNoteKey}
                    updateNoteError={updateNoteError}
                    deleteNoteErrorKey={deleteNoteErrorKey}
                    deleteNoteError={deleteNoteError}
                    onClearUpdateNoteError={onClearUpdateNoteError}
                    onClearDeleteNoteError={onClearDeleteNoteError}
                    onEditing={onEditing}
                  />
                ))}
              </div>
            )}

            {versionHint && <DiffThreadVersionHint {...versionHint} />}

            <DiffThreadReply model={model} />
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-slate-200 border-t px-3.5 py-2.5 dark:border-slate-700">
            <button
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 text-xs transition hover:bg-slate-50 dark:border-slate-600 dark:bg-canvas-default dark:text-slate-300 dark:hover:bg-slate-800"
              type="button"
              aria-expanded={true}
              onClick={toggleExpanded}
            >
              {t('diff.collapseThread')}
            </button>
            {thread.resolvable &&
              thread.canToggleResolution !== false &&
              onResolveThread && (
                <ThreadResolutionButton
                  resolved={thread.resolved}
                  pending={resolvingDiscussionId === thread.discussionId}
                  onClick={() =>
                    onResolveThread(thread.discussionId, !thread.resolved)
                  }
                />
              )}
          </div>
        </div>
      </div>
    </div>
  );
});
