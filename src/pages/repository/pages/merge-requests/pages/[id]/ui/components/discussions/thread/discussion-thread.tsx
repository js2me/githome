import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show, splitProps, untrack } from 'solid-js';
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
  ({ model }) => {
    const discussion = createMemo(() => model.payload.discussion);
    const reply = createMemo(() => model.payload.onReplyDiscussion);
    const note = () => model.payload.discussion.notes[0];
    const singleEvent = () =>
      note()?.system && model.payload.discussion.notes.length === 1;
    return (
      <Show when={note()}>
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
              markdownScope={model.payload.markdownScope}
            />
          }
        >
          <article
            class="mr-discussion-thread"
            data-system={note().system || undefined}
          >
            {renderThread(model, discussion(), reply())}
          </article>
        </Show>
      </Show>
    );
  },
);
function renderThread(
  model: DiscussionThreadVM,
  discussion: DiscussionThreadVM['payload']['discussion'],
  reply: DiscussionThreadVM['payload']['onReplyDiscussion'],
) {
  const [, noteProps] = splitProps(
    untrack(() => model.payload),
    [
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
    ],
  );
  const [firstNote, ...replies] = discussion.notes;
  if (!firstNote) return null;
  const { markdownScope } = noteProps;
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
      pending={
        model.payload.resolvingDiscussionId === model.payload.discussion.id
      }
      disabled={
        model.payload.replyingDiscussionId === model.payload.discussion.id
      }
      onClick={() =>
        model.payload.onResolveDiscussion(
          model.payload.discussion.id,
          !resolved,
        )
      }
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
              notes: model.payload.discussion.notes,
              resolved,
            },
            expanded: model.expanded,
            onClick: model.toggleFromLine,
          }}
          threadUrl={
            model.payload.mergeRequestUrl
              ? `${model.payload.mergeRequestUrl.split('#')[0]}#note_${firstNote.id}`
              : undefined
          }
          getDiffContext={model.payload.getDiffContext}
          onOpenFile={model.payload.onOpenFile}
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
              markdownScope={markdownScope}
            />
          ) : (
            <For each={[firstNote.id]}>
              {() => (
                <DiscussionNote
                  {...noteProps}
                  note={firstNote}
                  discussionId={model.payload.discussion.id}
                  showAvatar={false}
                />
              )}
            </For>
          )}
          {replies.length > 0 && (
            <div class="mr-discussion-replies">
              {replies.map((note) => {
                const hint =
                  position && model.payload.getNoteVersionHint(note, position);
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
                    markdownScope={markdownScope}
                  />
                ) : (
                  <DiscussionNote
                    {...noteProps}
                    note={note}
                    discussionId={model.payload.discussion.id}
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
                  isSubmitting={
                    model.payload.replyingDiscussionId ===
                    model.payload.discussion.id
                  }
                  submitBlocked={
                    Boolean(model.payload.replyingDiscussionId) ||
                    model.payload.resolvingDiscussionId ===
                      model.payload.discussion.id
                  }
                  error={
                    model.payload.replyErrorDiscussionId ===
                    model.payload.discussion.id
                      ? model.payload.replyError
                      : null
                  }
                  onSubmit={(body) =>
                    canReply(model.payload.discussion.id, body)
                  }
                  onClearError={() => {
                    if (
                      model.payload.replyErrorDiscussionId ===
                      model.payload.discussion.id
                    )
                      model.payload.onClearReplyError();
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
