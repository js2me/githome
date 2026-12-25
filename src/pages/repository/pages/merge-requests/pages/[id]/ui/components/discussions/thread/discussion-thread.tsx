import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show, splitProps } from 'solid-js';
import { canToggleDiscussionResolution } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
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
  (props) => {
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
                {renderThread(props)}
              </article>
            </Show>
          </>
        )}
      </Show>
    );
  },
);
function renderThread(
  props: DiscussionThreadVM['payload'] & { model: DiscussionThreadVM },
) {
  const { model, discussion, onReplyDiscussion: reply } = props;
  const [, noteProps] = splitProps(props, [
    'model',
    'discussion',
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
  const [firstNote, ...replies] = discussion.notes;
  if (!firstNote) return null;
  const resolved = model.resolved;
  const position = getDiscussionPosition(discussion);
  const threaded =
    Boolean(position) || (!discussion.individual_note && !firstNote.system);
  const compact = () => threaded && resolved && !model.expanded;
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
  const canResolve = canToggleDiscussionResolution(discussion);
  const canReply = threaded && !discussion.individual_note && reply;
  const resolveAction = canResolve ? (
    <ThreadResolutionButton
      className="ms-auto mr-discussion-footer-action"
      resolved={resolved}
      pending={props.resolvingDiscussionId === discussion.id}
      disabled={props.replyingDiscussionId === discussion.id}
      onClick={() => props.onResolveDiscussion(discussion.id, !resolved)}
    />
  ) : null;
  return (
    <>
      {threaded && (
        <header class="mr-discussion-thread-heading">
          <div class="mr-discussion-thread-summary">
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
            <span class="mr-discussion-resolved">
              {t('review.threadResolved')}
            </span>
          )}
          {!compact() && (
            <button
              ref={(element) => bindElement(element, () => model.setToggleRef)}
              class="mr-discussion-toggle"
              type="button"
              aria-expanded={model.expanded}
              onClick={model.toggle}
            >
              <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
              {t(model.expanded ? 'diff.collapseThread' : 'diff.expandThread')}
            </button>
          )}
        </header>
      )}

      {position && (
        <DiscussionDiffCard
          position={position}
          avatar={{
            thread: {
              notes: discussion.notes,
              resolved,
            },
            expanded: model.expanded,
            onClick: model.toggleFromLine,
          }}
          threadUrl={
            props.mergeRequestUrl
              ? `${props.mergeRequestUrl.split('#')[0]}#note_${firstNote.id}`
              : undefined
          }
          getDiffContext={props.getDiffContext}
          onOpenFile={props.onOpenFile}
          expandAction={expandAction()}
        />
      )}
      {!position && compact() && (
        <div class="mr-discussion-preview">{expandAction()}</div>
      )}

      {(!threaded || model.expanded) && (
        <>
          {firstNote.system ? (
            <DiscussionSystemEvent
              note={firstNote}
              markdownScope={noteProps.markdownScope}
            />
          ) : (
            <For each={[firstNote.id]}>
              {() => (
                <DiscussionNote
                  {...noteProps}
                  note={firstNote}
                  discussionId={discussion.id}
                  showAvatar={false}
                />
              )}
            </For>
          )}
          {replies.length > 0 && (
            <div class="mr-discussion-replies">
              {replies.map((note) => {
                const hint =
                  position && props.getNoteVersionHint(note, position);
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
                    discussionId={discussion.id}
                    showAvatar
                  />
                );
              })}
            </div>
          )}
          {(canReply || canResolve) && (
            <footer class="mr-discussion-footer">
              {canReply ? (
                <DiscussionReply
                  projectId={noteProps.markdownScope.projectId}
                  isSubmitting={props.replyingDiscussionId === discussion.id}
                  submitBlocked={
                    Boolean(props.replyingDiscussionId) ||
                    props.resolvingDiscussionId === discussion.id
                  }
                  error={
                    props.replyErrorDiscussionId === discussion.id
                      ? props.replyError
                      : null
                  }
                  onSubmit={(body) => canReply(discussion.id, body)}
                  onClearError={() => {
                    if (props.replyErrorDiscussionId === discussion.id)
                      props.onClearReplyError();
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
    </>
  );
}
