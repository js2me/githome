import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CodeFork, Tag } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { ProjectResourcePageVM } from '../../../model/vm';

export function CommitRefs() {
  const info = useViewModel(ProjectResourcePageVM).commitInfo;
  const { refs } = info;
  return (
    <section
      aria-label={t('commits.refs')}
      class="flex flex-wrap items-center gap-2 text-xs"
      data-commit-ref-list
    >
      <For each={info.references}>
        {(ref) => (
          <Link
            href={info.refHref(ref)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-border-default px-2 py-1 font-mono hover:bg-canvas-muted"
            aria-label={`${t(ref.type === 'branch' ? 'files.branch' : 'versions.tag')} · ${ref.name}`}
          >
            {ref.type === 'branch' ? (
              <CodeFork aria-hidden="true" />
            ) : (
              <Tag aria-hidden="true" />
            )}
            <span class="wrap-anywhere">{ref.name}</span>
          </Link>
        )}
      </For>
      <Show when={refs.isLoading}>
        <span role="status">{t('common.loading')}</span>
      </Show>
      <Show when={refs.error}>
        <span role="alert">{t('commits.refError')}</span>
        <button
          type="button"
          onClick={() => void refs.refetch()}
          class="text-fg-link hover:underline"
        >
          {t('common.retry')}
        </button>
      </Show>
      <Show
        when={
          refs.data &&
          !refs.error &&
          !info.references.length &&
          !refs.hasNextPage
        }
      >
        <span role="status">{t('commits.noRefs')}</span>
      </Show>
      <Show when={refs.hasNextPage && !refs.error}>
        <button
          type="button"
          class="gh-btn gh-btn-sm"
          disabled={refs.isFetching}
          onClick={() => void refs.fetchNextPage()}
        >
          {t('environments.loadMore')}
        </button>
      </Show>
    </section>
  );
}
