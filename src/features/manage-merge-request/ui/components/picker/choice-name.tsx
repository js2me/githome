import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CodeFork } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import type { Choice } from '../../../model/picker';

export function ChoiceName(props: { item: Choice; compact?: boolean }) {
  const item = props.item;
  return (
    <>
      <Show when={item.user}>
        <GitlabAvatar
          avatarUrl={item.user?.avatar_url}
          name={item.name}
          className="size-5 shrink-0 rounded-full object-cover"
        />
      </Show>
      <Show when={item.color}>
        <span
          class="size-2.5 shrink-0 rounded-full"
          style={{ 'background-color': item.color }}
        />
      </Show>
      {item.branch && (
        <CodeFork
          aria-hidden="true"
          className="size-4 shrink-0 text-fg-muted"
        />
      )}
      <span
        class="min-w-0"
        classList={{ truncate: props.compact, 'break-all': !props.compact }}
      >
        {item.name}
        {!props.compact && item.user?.username && (
          <span class="ms-1 text-fg-muted text-xs">@{item.user.username}</span>
        )}
        {item.primary && (
          <span class="ms-1 text-fg-muted text-xs">
            {t('analytics.defaultBranch')}
          </span>
        )}
      </span>
    </>
  );
}
