import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show, splitProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DiscussionActionsMenu } from '@/shared/ui/discussion-actions/ui';
import { ThreadResolutionButton } from '@/shared/ui/thread-resolution-button/ui';
import { DiffThreadVM } from '../../../../model/discussion-rows';
import { CollapsedThreadAvatar } from './collapsed-thread-avatar';
import { DiffThreadVersionHint } from './diff-thread-version-hint';
import { InlineThreadNote } from './inline-thread-note';
import { DiffThreadReply } from './reply/diff-thread-reply';
export const DiffThreadRow = withPropsViewModel(DiffThreadVM, (props) => {
  const model = props.model;
  const [, noteProps] = splitProps(props, [
    'model',
    'thread',
    'draftReview',
    'replyDraft',
    'versionHint',
    'onResolveThread',
    'resolvingDiscussionId',
    'onReplyThread',
    'replyingDiscussionId',
    'replyErrorDiscussionId',
    'replyError',
    'onClearReplyError',
    'expanded',
    'onToggleExpand',
    'placement',
  ]);
  return (
    <Show when={props.thread.notes[0]}>
      {(firstNote) => (
        <Show
          when={model.expanded}
          fallback={
            props.placement === 'file' && (
              <div class="border-slate-200 border-b px-3.5 py-2 dark:border-[var(--color-border-default)]">
                <CollapsedThreadAvatar
                  thread={props.thread}
                  onClick={model.toggleExpanded}
                />
              </div>
            )
          }
        >
          <div class="git-diff-discussion w-full min-w-0">
            <div class="bg-brand-tint px-3.5 py-3">
              <div class="overflow-hidden rounded-lg border border-info-border border-s-4 border-s-brand bg-canvas-overlay">
                <div class="p-3.5">
                  <InlineThreadNote
                    {...noteProps}
                    note={firstNote()}
                    discussionId={props.thread.discussionId}
                    resolvedBy={
                      props.thread.resolved
                        ? (firstNote().author?.name ?? t('review.unknown'))
                        : null
                    }
                  />
                  {props.thread.notes.length > 1 && (
                    <div class="mt-3 space-y-3 border-slate-200 border-t pt-3 dark:border-slate-700">
                      <For each={props.thread.notes.slice(1)}>
                        {(note) => (
                          <InlineThreadNote
                            {...noteProps}
                            note={note}
                            discussionId={props.thread.discussionId}
                            isReply
                          />
                        )}
                      </For>
                    </div>
                  )}
                  {props.versionHint && (
                    <DiffThreadVersionHint {...props.versionHint} />
                  )}

                  <DiffThreadReply />
                </div>

                <Show when={props.placement !== 'conversation'}>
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
                          disabled={model.review.saving}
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
                    <DiscussionActionsMenu
                      discussionId={props.thread.discussionId}
                      rootId={firstNote().id}
                    />
                  </div>
                </Show>
              </div>
            </div>
          </div>
        </Show>
      )}
    </Show>
  );
});
