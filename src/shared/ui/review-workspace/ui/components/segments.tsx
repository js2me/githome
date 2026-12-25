import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';

const panels = [
  ['description', 'review.description'],
  ['discussion', 'workbench.discussion'],
  ['commits', 'workbench.commits'],
  ['chat', 'ai.chat'],
] as const;

export type ReviewPanel = (typeof panels)[number][0];

export function ReviewSegments(props: {
  current: ReviewPanel;
  onSelect: (id: ReviewPanel) => void;
  discussionCount?: number | null;
  hasUnreadDiscussion?: boolean;
  commitCount: number | null;
  hasChat: boolean;
  chatBusy?: boolean;
}) {
  return (
    <div
      class="mr-overview-segments mr-segments"
      role="group"
      aria-label={t('review.mergeRequestSections')}
    >
      <For each={panels}>
        {([id, label]) => (
          <Show when={id !== 'chat' || props.hasChat}>
            <button
              type="button"
              aria-pressed={props.current === id}
              onClick={() => props.onSelect(id)}
            >
              {id === 'chat' && (
                <AiAgentIcon
                  className="size-3.5 shrink-0 text-accent-blue"
                  active={props.chatBusy}
                />
              )}
              {t(label)}
              {id === 'discussion' && props.discussionCount != null && (
                <span class="text-fg-muted">{props.discussionCount}</span>
              )}
              {id === 'commits' && props.commitCount != null && (
                <span class="text-fg-muted">{props.commitCount}</span>
              )}
              {id === 'discussion' && props.hasUnreadDiscussion && (
                <span class="mr-segment-unread">
                  <span class="sr-only">{t('review.unreadDiscussion')}</span>
                </span>
              )}
            </button>
          </Show>
        )}
      </For>
    </div>
  );
}
