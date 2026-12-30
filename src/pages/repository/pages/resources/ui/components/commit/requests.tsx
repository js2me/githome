import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  getMergeRequestState,
  getMergeRequestStateLabel,
} from '@/entities/gitlab-merge-requests/model/state';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest } from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { ProjectResourcePageVM } from '../../../model/vm';

export function CommitRequests() {
  const info = useViewModel(ProjectResourcePageVM).commitInfo;
  const { requests } = info;
  return (
    <Show when={info.requestLinks && (requests.error || info.related.length)}>
      <section class="commit-related" aria-label={t('commits.related')}>
        <h3 class="font-semibold text-fg-muted text-xs">
          {t('commits.related')}
        </h3>
        <For each={info.related}>
          {(item) => (
            <Link href={info.requestHref(item)} className="commit-request">
              <CodePullRequest aria-hidden="true" />
              <span class="text-fg-link">!{item.iid}</span>
              <span class="wrap-anywhere min-w-0 hover:underline">
                {item.title}
              </span>
              <span class="text-fg-muted text-xs">
                {getMergeRequestStateLabel(getMergeRequestState(item))}
              </span>
            </Link>
          )}
        </For>
        <Show when={requests.error}>
          <div class="flex flex-wrap items-center gap-2 text-xs" role="alert">
            {t('review.couldNotLoadMergeRequests')}
            <button
              type="button"
              class="text-fg-link hover:underline"
              onClick={() => void requests.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        </Show>
        <Show when={requests.hasNextPage && !requests.error}>
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            disabled={requests.isFetching}
            onClick={() => void requests.fetchNextPage()}
          >
            {t('environments.loadMore')}
          </button>
        </Show>
      </section>
    </Show>
  );
}
