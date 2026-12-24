import { createMemo, For, Show, splitProps } from 'solid-js';
import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { collapseRoutineDiscussionEventsKey } from '@/shared/lib/storage';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { DiscussionScrollTarget } from '../../../model/changes/reviewed-files/discussion-cursor';
import { groupDiscussionEvents } from '../../../model/discussions/timeline/group-events';
import type { DiscussionsProps } from '../../../model/merge-request-discussions';
import { DiscussionSystemEventStack } from './thread/discussion-system-event-stack';
import { DiscussionThread } from './thread/discussion-thread';
import './discussion.css';
export const MergeRequestDiscussions = (
  _props: DiscussionsProps & {
    discussions: GitLabDiscussionDC[];
    scrollTarget?: DiscussionScrollTarget;
  },
) => {
  const [, threadProps] = splitProps(_props, ['discussions', 'scrollTarget']);
  const timeline = createMemo(
    () =>
      new Map(
        groupDiscussionEvents(
          _props.discussions,
          collapseRoutineDiscussionEventsKey.value,
        ).map((entry) => [entry.id, entry]),
      ),
  );
  return (
    <Show
      when={timeline().size}
      fallback={<StatusMessage>{t('review.noCommentsYet')}</StatusMessage>}
    >
      <ol class="mr-discussion-timeline">
        <For each={Array.from(timeline().keys())}>
          {(id) => {
            const entry = createMemo(() => timeline().get(id)!);
            const discussion = () => {
              const value = entry();
              return value.kind === 'discussion' ? value.discussion : null;
            };
            const stack = () => {
              const value = entry();
              return value.kind === 'system-stack' ? value : null;
            };
            return (
              <Show
                when={discussion()}
                fallback={
                  <DiscussionSystemEventStack
                    notes={stack()!.notes}
                    markdownScope={threadProps.markdownScope}
                    routine={stack()!.routine}
                  />
                }
              >
                <li class="mr-discussion-entry" data-mr-discussion-id={id}>
                  <DiscussionThread
                    {...threadProps}
                    discussion={discussion()!}
                    scrollTarget={
                      _props.scrollTarget?.discussionId === id
                        ? _props.scrollTarget
                        : undefined
                    }
                  />
                </li>
              </Show>
            );
          }}
        </For>
      </ol>
    </Show>
  );
};
