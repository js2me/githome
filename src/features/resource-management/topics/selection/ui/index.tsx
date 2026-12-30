import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
import { topicUrl } from '../../model/explore';

export function TopicSelection(props: {
  server: string;
  topics: string[];
  apply: (values: string[]) => void;
}) {
  return (
    <Show when={props.topics.length}>
      <div
        class="col-span-full flex max-h-28 min-w-0 flex-wrap items-center gap-1 overflow-y-auto px-2 py-1.5"
        data-topic-selection
      >
        <For each={props.topics}>
          {(name) => (
            <button
              type="button"
              class="gh-btn gh-btn-sm max-w-full"
              data-active-topic={name}
              onClick={() =>
                props.apply(props.topics.filter((item) => item !== name))
              }
              title={t('projectTopics.remove', { name })}
              aria-label={t('projectTopics.remove', { name })}
            >
              <bdi class="truncate">{name}</bdi>
              <Xmark className="size-3 shrink-0" aria-hidden="true" />
            </button>
          )}
        </For>
        <Show
          when={
            props.topics.length === 1 && topicUrl(props.server, props.topics[0])
          }
          keyed
        >
          {(url) => (
            <a
              href={url}
              rel="noopener noreferrer"
              target="_blank"
              class="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
              data-topic-explore
              title={t('projectTopics.explore')}
              aria-label={t('projectTopics.explore')}
            >
              <ArrowUpRightFromSquare className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </Show>
        {props.topics.length > 1 && (
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-sm"
            data-reset-topics
            onClick={() => props.apply([])}
          >
            {t('projectTopics.clear')}
          </button>
        )}
      </div>
    </Show>
  );
}
