import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, For, Show } from 'solid-js';
import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  knownTopics,
  topicNames,
} from '@/shared/api/gitlab/endpoints/projects/topics/names';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { Link } from '@/shared/ui/route-link/ui';

export function TopicSummary(props: { topics?: string[] }) {
  const { globals } = useViewModel<WorkspaceVM>();
  const connection = () => globals.stores.settings.activeConnection;
  const [expanded, setExpanded] = createSignal(false);
  const names = createMemo(() =>
    knownTopics(props.topics) ? topicNames(...props.topics) : [],
  );
  const visible = () => (expanded() ? names() : names().slice(0, 5));
  return (
    <Show
      when={
        names().length &&
        connection() &&
        (!connection()?.provider || connection()?.provider === 'gitlab')
      }
    >
      <div
        data-project-topics
        class="mt-2 flex min-w-0 flex-wrap items-center gap-1.5"
        aria-label={t('management.topics')}
      >
        <For each={visible()}>
          {(name) => (
            <Link
              className="max-w-full truncate rounded-md bg-[var(--glass-selected)] px-2 py-1 font-medium text-brand-ink text-xs hover:underline"
              href={globals.routes.home.createUrl(
                undefined,
                {
                  ...accountQuery(connection()!.id),
                  explorer: 'projects',
                  projectTab: 'accessible',
                  projectTopic: name,
                },
                false,
              )}
              title={t('projectTopics.projects', { name })}
              aria-label={t('projectTopics.projects', { name })}
              data-project-topic={name}
            >
              <bdi>{name}</bdi>
            </Link>
          )}
        </For>
        {names().length > 5 && (
          <button
            type="button"
            class="cursor-pointer px-1.5 text-brand-ink text-xs hover:underline"
            data-topic-expand
            aria-expanded={expanded()}
            onClick={() => setExpanded(!expanded())}
          >
            {expanded()
              ? t('projectTopics.collapse')
              : t('projectTopics.showAll', { count: names().length })}
          </button>
        )}
      </div>
    </Show>
  );
}
