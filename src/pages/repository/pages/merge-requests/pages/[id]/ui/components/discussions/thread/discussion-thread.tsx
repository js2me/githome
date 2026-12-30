import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, Show, splitProps } from 'solid-js';
import { canToggleDiscussionResolution } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { DiscussionActionsMenu } from '@/shared/ui/discussion-actions/ui';
import { DiffThreadVersionHint } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-version-hint';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import {
  canStartThread,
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
  (props) => {
    const model = props.model;
    const id = props.discussion.id;
    const [, noteProps] = splitProps(props, [
      'model',
      'discussion',
      'draftReview',
      'replyDraft',
      'scrollTarget',
      'mergeRequestUrl',
      'getNoteVersionHint',
      'getDiffContext',
      'onOpenFile',
      'onResolveDiscussion',
      'resolvingDiscussionId',
      'onReplyDiscussion',
      'replyingDiscussionId',
      'replyErrorDiscussionId',
      'replyError',
      'onClearReplyError',
    ]);

    const position = createMemo(() => getDiscussionPosition(props.discussion));
    const threaded = () =>
      Boolean(position()) ||
      (!props.discussion.individual_note && !props.discussion.notes[0]?.system);
    const compact = () => threaded() && model.resolved && !model.expanded;
    const canResolve = createMemo(() =>
      canToggleDiscussionResolution(props.discussion),
    );
    const singleReply = createMemo(() =>
      Boolean(props.onReplyDiscussion && canStartThread(props.discussion)),
    );
    const canReply = () =>
      (singleReply()
        ? model.startingThread
        : threaded() && !props.discussion.individual_note) &&
      props.onReplyDiscussion;
    const expandAction = () =>
      compact() ? (
        <button
          ref={(element) => bindElement(element, () => model.setToggleRef)}
          class="mr-discussion-preview-toggle mr-discussion-toggle"
          type="button"
          aria-expanded={false}
          onClick={model.toggle}
        >
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
          {t('review.expandDescription')}
        </button>
      ) : null;
    const resolveAction = () =>
      canResolve() && (
        <ThreadResolutionButton
          className="ms-auto mr-discussion-footer-action"
          resolved={model.resolved}
          pending={props.resolvingDiscussionId === id}
          disabled={
            props.replyingDiscussionId === id || props.draftReview?.saving
          }
          onClick={() => props.onResolveDiscussion(id, !model.resolved)}
        />
      );
    const singleEvent = () =>
      props.discussion.notes.length === 1 && props.discussion.notes[0].system;
    return (
      <Show when={props.discussion.notes[0]}>
        {(note) => (
          <>
            <div
              class="mr-discussion-rail-avatar"
              aria-hidden={singleEvent() || undefined}
            >
              <AuthorAvatar note={note()} />
            </div>
            <Show
              when={!singleEvent()}
              fallback={
                <DiscussionSystemEvent
                  note={note()}
                  markdownScope={props.markdownScope}
                />
              }
            >
              <article
                class="mr-discussion-thread"
                data-system={note().system || undefined}
              >
                {threaded() && (
                  <header class="mr-discussion-thread-heading">
                    <div class="mr-discussion-thread-summary">
                      <GitlabUserPopover
                        className="font-semibold text-fg-default [&:is(button)]:text-fg-link"
                        user={note().author}
                      >
                        {note().author?.name ||
                          note().author?.username ||
                          t('review.unknown')}
                      </GitlabUserPopover>
                      <span>
                        {t(
                          position()
                            ? 'discussion.startedOnFile'
                            : 'discussion.startedThread',
                        )}
                      </span>
                      <time dateTime={note().created_at}>
                        {formatDiscussionDate(note().created_at)}
                      </time>
                      {!model.expanded && internalNote(note()) && (
                        <InternalNoteLabel />
                      )}
                    </div>
                    {model.resolved && (
                      <span class="mr-discussion-resolved">
                        {t('review.threadResolved')}
                      </span>
                    )}
                    {!compact() && (
                      <button
                        ref={(element) =>
                          bindElement(element, () => model.setToggleRef)
                        }
                        class="mr-discussion-toggle"
                        type="button"
                        aria-expanded={model.expanded}
                        onClick={model.toggle}
                      >
                        <ChevronDown
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        {t(
                          model.expanded
                            ? 'diff.collapseThread'
                            : 'diff.expandThread',
                        )}
                      </button>
                    )}
                    <DiscussionActionsMenu
                      discussionId={id}
                      rootId={note().id}
                    />
                  </header>
                )}

                <Show when={position()}>
                  {(anchor) => (
                    <DiscussionDiffCard
                      position={anchor()}
                      avatar={{
                        thread: {
                          notes: props.discussion.notes,
                          resolved: model.resolved,
                        },
                        expanded: model.expanded,
                        onClick: model.toggleFromLine,
                      }}
                      threadUrl={
                        props.mergeRequestUrl
                          ? `${props.mergeRequestUrl.split('#')[0]}#note_${note().id}`
                          : undefined
                      }
                      getDiffContext={props.getDiffContext}
                      onOpenFile={props.onOpenFile}
                      expandAction={expandAction()}
                    />
                  )}
                </Show>
                {!position() && compact() && (
                  <div class="mr-discussion-preview">{expandAction()}</div>
                )}

                {(!threaded() || model.expanded) && (
                  <>
                    {note().system ? (
                      <DiscussionSystemEvent
                        note={note()}
                        markdownScope={noteProps.markdownScope}
                      />
                    ) : (
                      <DiscussionNote
                        {...noteProps}
                        note={note()}
                        discussionId={id}
                        showAvatar={false}
                        onStartReply={
                          singleReply() && !model.startingThread
                            ? model.startThread
                            : undefined
                        }
                      />
                    )}
                    {props.discussion.notes.length > 1 && (
                      <div class="mr-discussion-replies">
                        {props.discussion.notes.slice(1).map((note) => {
                          const anchor = position();
                          const hint =
                            anchor && props.getNoteVersionHint(note, anchor);
                          return hint ? (
                            <div
                              class="mr-discussion-version-note"
                              data-mr-note-id={note.id}
                            >
                              <DiffThreadVersionHint {...hint} />
                            </div>
                          ) : note.system ? (
                            <DiscussionSystemEvent
                              note={note}
                              markdownScope={noteProps.markdownScope}
                            />
                          ) : (
                            <DiscussionNote
                              {...noteProps}
                              note={note}
                              discussionId={id}
                              showAvatar
                            />
                          );
                        })}
                      </div>
                    )}
                    {(canReply() || canResolve()) && (
                      <footer class="mr-discussion-footer">
                        <Show
                          when={canReply()}
                          keyed
                          fallback={resolveAction()}
                        >
                          {(reply) => (
                            <DiscussionReply
                              internal={internalNote(note())}
                              discussionId={id}
                              draft={model.draft}
                              draftReview={props.draftReview}
                              projectId={noteProps.markdownScope.projectId}
                              isSubmitting={props.replyingDiscussionId === id}
                              submitBlocked={
                                Boolean(props.replyingDiscussionId) ||
                                props.resolvingDiscussionId === id
                              }
                              error={
                                props.replyErrorDiscussionId === id
                                  ? props.replyError
                                  : null
                              }
                              onSubmit={(body) => reply(id, body)}
                              onClose={
                                singleReply() ? model.closeReply : undefined
                              }
                              onClearError={() => {
                                if (props.replyErrorDiscussionId === id)
                                  props.onClearReplyError();
                              }}
                              secondaryAction={resolveAction()}
                            />
                          )}
                        </Show>
                      </footer>
                    )}
                  </>
                )}
              </article>
            </Show>
          </>
        )}
      </Show>
    );
  },
);
