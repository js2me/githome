import { ChevronDown } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { canToggleDiscussionResolution } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { DiffThreadVersionHint } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-version-hint';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import {
  DiscussionThreadVM,
  formatDiscussionDate,
  getDiscussionPosition,
} from '../../../../model/merge-request-discussions';
import { DiscussionDiffCard } from '../diff/discussion-diff-card';
import { AuthorAvatar } from './author-avatar';
import { DiscussionNote } from './discussion-note';
import { DiscussionReply } from './discussion-reply';
import { DiscussionSystemEvent } from './discussion-system-event';

export const DiscussionThread = withPropsViewModel(
  DiscussionThreadVM,
  ({ model }) => {
    const {
      discussion,
      scrollTarget: _scrollTarget,
      mergeRequestUrl,
      getNoteVersionHint,
      getDiffContext,
      onOpenFile,
      onResolveDiscussion,
      resolvingDiscussionId,
      onReplyDiscussion,
      replyingDiscussionId,
      replyErrorDiscussionId,
      replyError,
      onClearReplyError,
      ...noteProps
    } = model.payload;
    const [firstNote, ...replies] = discussion.notes;
    if (!firstNote) return null;
    const { markdownScope } = noteProps;
    if (firstNote.system && !replies.length) {
      return (
        <>
          <div className="mr-discussion-rail-avatar" aria-hidden>
            <AuthorAvatar note={firstNote} />
          </div>
          <DiscussionSystemEvent
            note={firstNote}
            markdownScope={markdownScope}
          />
        </>
      );
    }

    const { resolved, expanded } = model;
    const position = getDiscussionPosition(discussion);
    const threaded =
      Boolean(position) || (!discussion.individual_note && !firstNote.system);
    const compact = threaded && resolved && !expanded;
    const expandAction = compact ? (
      <button
        ref={model.setToggleRef}
        className="mr-discussion-preview-toggle mr-discussion-toggle"
        type="button"
        aria-expanded={false}
        onClick={model.toggle}
      >
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        {t('review.expandDescription')}
      </button>
    ) : null;
    const canResolve = canToggleDiscussionResolution(discussion);
    const canReply =
      threaded && !discussion.individual_note && onReplyDiscussion;
    const resolveAction = canResolve ? (
      <ThreadResolutionButton
        className="ms-auto mr-discussion-footer-action"
        resolved={resolved}
        pending={resolvingDiscussionId === discussion.id}
        disabled={replyingDiscussionId === discussion.id}
        onClick={() => onResolveDiscussion(discussion.id, !resolved)}
      />
    ) : null;

    return (
      <>
        <div className="mr-discussion-rail-avatar">
          <AuthorAvatar note={firstNote} />
        </div>
        <article
          className="mr-discussion-thread"
          data-system={firstNote.system || undefined}
        >
          {threaded && (
            <header className="mr-discussion-thread-heading">
              <div className="mr-discussion-thread-summary">
                <GitlabUserPopover
                  className="font-semibold text-fg-default [&:is(button)]:text-fg-link"
                  user={firstNote.author}
                >
                  {firstNote.author?.name ||
                    firstNote.author?.username ||
                    t('review.unknown')}
                </GitlabUserPopover>
                <span>
                  {t(
                    position
                      ? 'discussion.startedOnFile'
                      : 'discussion.startedThread',
                  )}
                </span>
                <time dateTime={firstNote.created_at}>
                  {formatDiscussionDate(firstNote.created_at)}
                </time>
              </div>
              {resolved && (
                <span className="mr-discussion-resolved">
                  {t('review.threadResolved')}
                </span>
              )}
              {!compact && (
                <button
                  ref={model.setToggleRef}
                  className="mr-discussion-toggle"
                  type="button"
                  aria-expanded={expanded}
                  onClick={model.toggle}
                >
                  <ChevronDown className="size-3.5 shrink-0" aria-hidden />
                  {t(expanded ? 'diff.collapseThread' : 'diff.expandThread')}
                </button>
              )}
            </header>
          )}

          {position && (
            <DiscussionDiffCard
              position={position}
              avatar={{
                thread: { notes: discussion.notes, resolved },
                expanded,
                onClick: model.toggleFromLine,
              }}
              threadUrl={
                mergeRequestUrl
                  ? `${mergeRequestUrl.split('#')[0]}#note_${firstNote.id}`
                  : undefined
              }
              getDiffContext={getDiffContext}
              onOpenFile={onOpenFile}
              expandAction={expandAction}
            />
          )}
          {!position && expandAction && (
            <div className="mr-discussion-preview">{expandAction}</div>
          )}

          {(!threaded || expanded) && (
            <>
              {firstNote.system ? (
                <DiscussionSystemEvent
                  note={firstNote}
                  markdownScope={markdownScope}
                />
              ) : (
                <DiscussionNote
                  key={firstNote.id}
                  {...noteProps}
                  note={firstNote}
                  discussionId={discussion.id}
                  showAvatar={false}
                />
              )}
              {replies.length > 0 && (
                <div className="mr-discussion-replies">
                  {replies.map((note) => {
                    const hint = position && getNoteVersionHint(note, position);
                    return hint ? (
                      <div
                        className="mr-discussion-version-note"
                        data-mr-note-id={note.id}
                        key={note.id}
                      >
                        <DiffThreadVersionHint {...hint} />
                      </div>
                    ) : note.system ? (
                      <DiscussionSystemEvent
                        key={note.id}
                        note={note}
                        markdownScope={markdownScope}
                      />
                    ) : (
                      <DiscussionNote
                        key={note.id}
                        {...noteProps}
                        note={note}
                        discussionId={discussion.id}
                        showAvatar
                      />
                    );
                  })}
                </div>
              )}
              {(canReply || canResolve) && (
                <footer className="mr-discussion-footer">
                  {canReply ? (
                    <DiscussionReply
                      projectId={noteProps.markdownScope.projectId}
                      isSubmitting={replyingDiscussionId === discussion.id}
                      submitBlocked={
                        Boolean(replyingDiscussionId) ||
                        resolvingDiscussionId === discussion.id
                      }
                      error={
                        replyErrorDiscussionId === discussion.id
                          ? replyError
                          : null
                      }
                      onSubmit={(body) => canReply(discussion.id, body)}
                      onClearError={() => {
                        if (replyErrorDiscussionId === discussion.id)
                          onClearReplyError();
                      }}
                      secondaryAction={resolveAction}
                    />
                  ) : (
                    resolveAction
                  )}
                </footer>
              )}
            </>
          )}
        </article>
      </>
    );
  },
);
